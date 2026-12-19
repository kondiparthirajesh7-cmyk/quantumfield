"use client";

import { useCallback, useId, useState, type DragEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Database, FileSpreadsheet, Loader2, UploadCloud, XCircle } from "lucide-react";
import type { ClientValidation } from "@/lib/csvPreview";
import type { RowError } from "@/lib/api";

interface CbomDropzoneProps {
  onFile: (file: File) => void;
  onLoadSample: () => void;
  busy: boolean;
  fileName: string | null;
  validation: ClientValidation | null;
  rowErrors: RowError[];
  warnings: string[];
  fileError: string | null;
}

const EXPECTED_COLUMNS =
  "app_name, algorithm, use_case, data_sensitivity, retention_years, migration_estimate_years, business_criticality, owner_team, migration_status";

export function CbomDropzone({
  onFile,
  onLoadSample,
  busy,
  fileName,
  validation,
  rowErrors,
  warnings,
  fileError,
}: CbomDropzoneProps) {
  const inputId = useId();
  const [dragState, setDragState] = useState<"idle" | "over" | "reject">("idle");

  const handleDrop = useCallback(
    (e: DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      setDragState("idle");
      const file = e.dataTransfer.files?.[0];
      if (file) onFile(file);
    },
    [onFile],
  );

  const handleDragOver = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    const item = e.dataTransfer.items?.[0];
    // Browsers expose the MIME type (not the name) during drag; empty type is common for .csv on Windows.
    const plausible = !item || item.kind !== "file" || item.type === "" || /csv|text|excel/i.test(item.type);
    setDragState(plausible ? "over" : "reject");
  };

  const ring =
    dragState === "over"
      ? "border-qs-primary/30 bg-qs-primary-soft shadow-glass"
      : dragState === "reject"
        ? "border-rose-400/30 bg-rose-500/10"
        : "border-qs-line hover:border-qs-line";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <label
          htmlFor={inputId}
          onDragOver={handleDragOver}
          onDragEnter={handleDragOver}
          onDragLeave={() => setDragState("idle")}
          onDrop={handleDrop}
          className={`relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${ring}`}
        >
          <input
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
              e.target.value = ""; // allow re-selecting the same file after fixing it
            }}
          />
          {busy ? (
            <Loader2 className="h-8 w-8 animate-spin text-qs-primary" aria-hidden />
          ) : dragState === "reject" ? (
            <XCircle className="h-8 w-8 text-rose-300" aria-hidden />
          ) : (
            <UploadCloud className={`h-8 w-8 ${dragState === "over" ? "text-qs-primary" : "text-qs-muted"}`} aria-hidden />
          )}
          <p className="text-sm font-medium text-qs-ink">
            {dragState === "reject"
              ? "That doesn't look like a CSV file"
              : busy
                ? "Validating and scoring…"
                : "Drop your CBOM CSV here, or click to browse"}
          </p>
          <p className="max-w-xl font-mono text-[11px] leading-relaxed text-qs-muted">columns: {EXPECTED_COLUMNS}</p>
        </label>

        <button
          type="button"
          onClick={onLoadSample}
          disabled={busy}
          className="flex items-center justify-center gap-2 rounded-xl border border-qs-teal/30 bg-qs-teal-soft px-5 py-4 text-sm font-medium text-qs-teal-ink transition-colors hover:bg-qs-teal-soft disabled:opacity-50 md:flex-col md:px-6"
        >
          <Database className="h-5 w-5" aria-hidden />
          Load Sample Dataset
          <span className="font-mono text-[10px] text-qs-teal-ink">11-asset sample bank</span>
        </button>
      </div>

      <AnimatePresence>
        {validation || fileError ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-3 rounded-xl border border-qs-line bg-qs-surface-2 p-4">
              {fileName ? (
                <p className="flex items-center gap-2 font-mono text-xs text-qs-muted">
                  <FileSpreadsheet className="h-4 w-4 text-qs-primary" aria-hidden /> {fileName}
                </p>
              ) : null}

              {validation ? (
                <ul className="flex flex-wrap gap-2" aria-label="File checks">
                  {validation.checks.map((c) => (
                    <li
                      key={c.id}
                      className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs ring-1 ${
                        c.ok ? "bg-qs-teal-soft text-qs-teal-ink ring-qs-teal/30" : "bg-rose-500/10 text-rose-300 ring-rose-400/30"
                      }`}
                      title={c.detail}
                    >
                      {c.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {c.label}
                      <span className="text-qs-muted-strong">· {c.detail}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {fileError ? (
                <p role="alert" className="flex items-start gap-2 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-300 ring-1 ring-rose-400/30">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {fileError}
                </p>
              ) : null}

              {warnings.map((w) => (
                <p key={w} className="flex items-start gap-2 text-xs text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}
                </p>
              ))}

              {validation?.preview && rowErrors.length > 0 ? (
                <ErrorPreview validation={validation} rowErrors={rowErrors} />
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function ErrorPreview({ validation, rowErrors }: { validation: ClientValidation; rowErrors: RowError[] }) {
  const preview = validation.preview!;
  const byLine = new Map<number, RowError[]>();
  for (const err of rowErrors) byLine.set(err.line, [...(byLine.get(err.line) ?? []), err]);
  const badRows = preview.rows.filter((r) => byLine.has(r.line));

  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm text-rose-300">
        <AlertTriangle className="h-4 w-4" aria-hidden />
        {byLine.size} row{byLine.size === 1 ? "" : "s"} rejected. Valid rows were still scored. Fix the highlighted cells and re-upload.
      </p>
      <div className="max-h-72 overflow-auto rounded-lg ring-1 ring-qs-line">
        <table className="w-full min-w-[720px] border-collapse text-left font-mono text-[11px]">
          <thead className="sticky top-0 bg-qs-bg text-qs-muted">
            <tr>
              <th className="px-2 py-1.5">line</th>
              {preview.header.map((h, i) => (
                <th key={`${h}-${i}`} className="px-2 py-1.5 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {badRows.map((row) => {
              const errs = byLine.get(row.line) ?? [];
              const badCols = new Set(errs.map((e) => e.column).filter(Boolean));
              const wholeRow = errs.some((e) => !e.column);
              return (
                <tr key={row.line} className="border-t border-qs-line align-top">
                  <td className="px-2 py-1.5 text-qs-muted">{row.line}</td>
                  {preview.header.map((_, i) => {
                    const col = preview.normalisedHeader[i] ?? "";
                    const err = errs.find((e) => e.column === col);
                    const bad = wholeRow || badCols.has(col);
                    return (
                      <td
                        key={i}
                        className={`px-2 py-1.5 ${bad ? "bg-rose-500/10 text-rose-300" : "text-qs-ink"}`}
                        title={err?.message ?? (wholeRow ? errs[0]?.message : undefined)}
                      >
                        {row.cells[i] ?? <span className="text-rose-300">∅</span>}
                        {err ? <span className="mt-0.5 block font-sans text-[10px] text-rose-300">{err.message}</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rowErrors.some((e) => !e.column) ? (
        <ul className="mt-2 space-y-1 text-xs text-rose-300">
          {rowErrors
            .filter((e) => !e.column)
            .map((e) => (
              <li key={`${e.line}-${e.message}`}>
                line {e.line}: {e.message}
              </li>
            ))}
        </ul>
      ) : null}
    </div>
  );
}
