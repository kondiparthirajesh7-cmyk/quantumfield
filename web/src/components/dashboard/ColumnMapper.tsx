"use client";

import { useId, useState } from "react";
import { ArrowRight, CheckCircle2, CircleDashed, Columns3, X } from "lucide-react";
import { CBOM_FIELDS, FIELD_HELP, type CbomField, type CsvPreview } from "@/lib/csvPreview";

interface ColumnMapperProps {
  fileName: string;
  preview: CsvPreview;
  missing: CbomField[];
  unknown: string[];
  busy: boolean;
  onApply: (mapping: Record<string, CbomField>) => void;
  onCancel: () => void;
}

/**
 * Shown when an uploaded CSV is missing required columns but has columns we don't recognise.
 * The user maps their own column names onto the expected fields; the CSV is then rewritten in the
 * browser and validated by the same server parser as any other upload.
 */
export function ColumnMapper({ fileName, preview, missing, unknown, busy, onApply, onCancel }: ColumnMapperProps) {
  const [mapping, setMapping] = useState<Partial<Record<CbomField, string>>>({});
  const base = useId();
  const used = new Set(Object.values(mapping).filter(Boolean));
  const stillMissing = missing.filter((f) => !mapping[f]);

  const apply = () => {
    const out: Record<string, CbomField> = {};
    for (const [field, column] of Object.entries(mapping)) if (column) out[column] = field as CbomField;
    onApply(out);
  };

  return (
    <section aria-labelledby={`${base}-title`} className="rounded-xl border border-amber-400/40 bg-amber-400/5 p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <Columns3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 id={`${base}-title`} className="font-semibold text-qs-ink">
            Map your columns
          </h3>
          <p className="mt-1 text-sm text-qs-muted-strong">
            <span className="font-mono text-qs-ink">{fileName}</span> is missing {missing.length} required column
            {missing.length === 1 ? "" : "s"}. Tell us which of your columns holds each one. Nothing is uploaded until you apply the
            mapping.
          </p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-md p-1 text-qs-muted hover:text-qs-ink" aria-label="Cancel column mapping">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4">
        <p className="hud-label mb-2">Detected columns ({preview.header.length})</p>
        <ul className="flex flex-wrap gap-1.5">
          {preview.header.map((h, i) => {
            const recognised = (CBOM_FIELDS as readonly string[]).includes(preview.normalisedHeader[i] ?? "");
            const mapped = used.has(h);
            return (
              <li
                key={`${h}-${i}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                  recognised || mapped ? "border-qs-teal/40 text-qs-teal-ink" : "border-qs-line-strong text-qs-muted-strong"
                }`}
              >
                {recognised || mapped ? <CheckCircle2 className="h-3 w-3" aria-hidden /> : <CircleDashed className="h-3 w-3" aria-hidden />}
                {h}
                <span className="sr-only">{recognised ? "(recognised)" : mapped ? "(mapped)" : "(not recognised)"}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {missing.map((field) => {
          const id = `${base}-${field}`;
          return (
            <div key={field} className="rounded-lg border border-qs-line bg-qs-surface p-3">
              <label htmlFor={id} className="flex items-center gap-2 text-sm">
                <span className="font-mono text-qs-ink">{field}</span>
                <span className="text-xs text-qs-muted">required</span>
              </label>
              <p className="mt-0.5 text-xs text-qs-muted-strong">{FIELD_HELP[field]}</p>
              <select
                id={id}
                value={mapping[field] ?? ""}
                onChange={(e) => setMapping((m) => ({ ...m, [field]: e.target.value || undefined }))}
                className="mt-2 w-full rounded-lg border border-qs-line bg-qs-surface-2 px-2 py-1.5 text-sm text-qs-ink"
              >
                <option value="">Choose your column…</option>
                {unknown.map((col) => (
                  <option key={col} value={col} disabled={used.has(col) && mapping[field] !== col}>
                    {col}
                    {preview.rows[0] ? ` (e.g. "${(preview.rows[0].cells[preview.header.indexOf(col)] ?? "").slice(0, 24)}")` : ""}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={apply}
          disabled={stillMissing.length > 0 || busy}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-qs-primary px-4 text-sm font-semibold text-qs-on-primary shadow-btn-primary transition-colors hover:bg-qs-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          Apply mapping and validate <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        <p className="text-xs text-qs-muted" role="status">
          {stillMissing.length ? `${stillMissing.length} field${stillMissing.length === 1 ? "" : "s"} left to map.` : "All required fields mapped."}
        </p>
      </div>
    </section>
  );
}
