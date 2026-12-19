/**
 * Client-side checks that run the instant a file is dropped, before any upload.
 * Schema validation stays on the server (single source of truth); this only
 * catches file-level mistakes and builds a preview grid for highlighting.
 */

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
const PREVIEW_ROWS = 200;

export interface FileCheck {
  id: "type" | "size" | "binary" | "header" | "rows";
  label: string;
  ok: boolean;
  detail: string;
}

export interface CsvPreview {
  header: string[];
  /** Normalised like the backend parser so server errors can be mapped to columns. */
  normalisedHeader: string[];
  rows: { line: number; cells: string[] }[];
  dataRowCount: number;
  truncated: boolean;
}

export interface ClientValidation {
  checks: FileCheck[];
  ok: boolean;
  preview: CsvPreview | null;
}

// Mirrors _HEADER_ALIASES in quantumshield/cbom/parser.py so server errors (which name the canonical
// column) can be mapped back onto the user's own header for highlighting.
const HEADER_ALIASES: Record<string, string> = {
  application: "app_name",
  application_name: "app_name",
  app: "app_name",
  system: "app_name",
  algo: "algorithm",
  cipher: "algorithm",
  usecase: "use_case",
  usage: "use_case",
  sensitivity: "data_sensitivity",
  data_classification: "data_sensitivity",
  classification: "data_sensitivity",
  retention: "retention_years",
  retention_period_years: "retention_years",
  migration_years: "migration_estimate_years",
  migration_estimate: "migration_estimate_years",
  migration_time_years: "migration_estimate_years",
  criticality: "business_criticality",
  owner: "owner_team",
  team: "owner_team",
  status: "migration_status",
};

export function normaliseHeader(raw: string): string {
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/[\s\-./]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return HEADER_ALIASES[key] ?? key;
}

/**
 * RFC 4180-style parser matching Python's csv.reader semantics:
 * - a quote only opens a quoted field at the start of the field (`5" disk` is literal);
 * - `\n`, `\r\n` and a lone `\r` all end a line, inside quotes too;
 * - `line` is the physical line on which the record ENDS, like `reader.line_num`.
 */
export function parseCsv(text: string, delimiter: string): { line: number; cells: string[] }[] {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;

  const endRecord = () => {
    cells.push(field);
    if (cells.some((c) => c.trim() !== "")) records.push({ line, cells });
    cells = [];
    field = "";
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isNewline = ch === "\n" || ch === "\r";
    const crlf = ch === "\r" && text[i + 1] === "\n";

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else if (isNewline) {
        field += crlf ? "\r\n" : ch;
        if (crlf) i++;
        line++;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field === "") inQuotes = true;
    else if (ch === delimiter) {
      cells.push(field);
      field = "";
    } else if (isNewline) {
      if (crlf) i++;
      endRecord();
      line++;
    } else field += ch;
  }
  if (field !== "" || cells.length > 0) endRecord();
  return records;
}

function detectDelimiter(headerLine: string): string {
  const candidates = [",", ";", "\t", "|"];
  return candidates.reduce((best, d) => (headerLine.split(d).length > headerLine.split(best).length ? d : best), ",");
}

export async function validateFile(file: File): Promise<ClientValidation> {
  const checks: FileCheck[] = [];
  const isCsvName = /\.csv$/i.test(file.name);
  const isCsvType = file.type === "" || /csv|text\/plain|excel/i.test(file.type);
  checks.push({
    id: "type",
    label: "CSV file",
    ok: isCsvName && isCsvType,
    detail: isCsvName ? file.name : `${file.name} is not a .csv file. Export your sheet as CSV (UTF-8).`,
  });
  checks.push({
    id: "size",
    label: "Under 5 MB",
    ok: file.size > 0 && file.size <= MAX_CSV_BYTES,
    detail: file.size === 0 ? "File is empty" : `${(file.size / 1024).toFixed(1)} KB`,
  });
  if (!checks.every((c) => c.ok)) return { checks, ok: false, preview: null };

  const buffer = new Uint8Array(await file.arrayBuffer());
  const binary = buffer.subarray(0, 8192).includes(0);
  checks.push({
    id: "binary",
    label: "Plain text",
    ok: !binary,
    detail: binary ? "Contains binary data. Is this an .xlsx renamed to .csv?" : "UTF-8 text",
  });
  if (binary) return { checks, ok: false, preview: null };

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^﻿/, "");
  } catch {
    checks[checks.length - 1] = { id: "binary", label: "Plain text", ok: false, detail: "Not valid UTF-8. Re-export as CSV UTF-8." };
    return { checks, ok: false, preview: null };
  }

  const firstLine = text.split(/\r\n|\n|\r/, 1)[0] ?? "";
  // Excel's "sep=;" hint line, honoured by the backend too.
  const sepHint = /^sep=(.)\s*$/.exec(firstLine);
  const parsed = parseCsv(text, sepHint?.[1] ?? detectDelimiter(firstLine));
  const records = sepHint ? parsed.slice(1) : parsed;
  const [headerRecord, ...dataRecords] = records;
  const header = headerRecord?.cells.map((h) => h.trim()) ?? [];
  checks.push({
    id: "header",
    label: "Header row",
    ok: header.length >= 2,
    detail: header.length >= 2 ? `${header.length} columns` : "No header row found",
  });
  checks.push({
    id: "rows",
    label: "Data rows",
    ok: dataRecords.length > 0,
    detail: dataRecords.length > 0 ? `${dataRecords.length} rows` : "Header only, no data",
  });

  const preview: CsvPreview = {
    header,
    normalisedHeader: header.map(normaliseHeader),
    rows: dataRecords.slice(0, PREVIEW_ROWS),
    dataRowCount: dataRecords.length,
    truncated: dataRecords.length > PREVIEW_ROWS,
  };
  return { checks, ok: checks.every((c) => c.ok), preview };
}

/** The nine columns the backend requires (mirrors CBOM_FIELDS in quantumshield/schemas/cbom.py). */
export const CBOM_FIELDS = [
  "app_name",
  "algorithm",
  "use_case",
  "data_sensitivity",
  "retention_years",
  "migration_estimate_years",
  "business_criticality",
  "owner_team",
  "migration_status",
] as const;
export type CbomField = (typeof CBOM_FIELDS)[number];

export const FIELD_HELP: Record<CbomField, string> = {
  app_name: "System or application name",
  algorithm: "e.g. RSA-2048, ECDHE-P256, AES-256-GCM, ML-KEM-768",
  use_case: "What it does: key exchange, signature, data at rest…",
  data_sensitivity: "Public, Internal, Confidential or Restricted",
  retention_years: "How many years the data must stay confidential",
  migration_estimate_years: "How many years migrating this system would take",
  business_criticality: "Low, Medium, High or Mission-Critical",
  owner_team: "Team responsible for the system",
  migration_status: "Not Started, In Review, PoC Stage or Migrated",
};

/** Which required fields a header is missing, and which of its columns the backend would ignore. */
export function columnGaps(preview: CsvPreview): { missing: CbomField[]; unknown: string[] } {
  const present = new Set(preview.normalisedHeader);
  const missing = CBOM_FIELDS.filter((f) => !present.has(f));
  const unknown = preview.header.filter((_, i) => !(CBOM_FIELDS as readonly string[]).includes(preview.normalisedHeader[i] ?? ""));
  return { missing, unknown };
}

const csvCell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * Rewrite a CSV with the user's column mapping applied to the header (rawColumn -> canonical field).
 * Runs entirely in the browser; the output is a standard comma-separated UTF-8 file.
 */
export async function remapCsv(file: File, mapping: Record<string, CbomField>): Promise<File> {
  const text = new TextDecoder("utf-8").decode(new Uint8Array(await file.arrayBuffer())).replace(/^﻿/, "");
  const firstLine = text.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const sepHint = /^sep=(.)\s*$/.exec(firstLine);
  const parsed = parseCsv(text, sepHint?.[1] ?? detectDelimiter(firstLine));
  const records = sepHint ? parsed.slice(1) : parsed;
  const [header, ...rows] = records;
  if (!header) return file;
  const renamed = header.cells.map((h) => mapping[h.trim()] ?? h);
  const out = [renamed, ...rows.map((r) => r.cells)].map((cells) => cells.map(csvCell).join(",")).join("\r\n");
  return new File([out], file.name.replace(/\.csv$/i, "") + "-mapped.csv", { type: "text/csv" });
}
