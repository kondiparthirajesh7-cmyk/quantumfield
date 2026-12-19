"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { AlertTriangle, ArrowRight, FileJson, FileSpreadsheet, FileText, Link2, Printer, Radar, RefreshCw, ScanSearch, Share2 } from "lucide-react";
import { Panel, SectionLabel } from "@/components/ui/Panel";
import { CbomDropzone } from "@/components/dashboard/CbomDropzone";
import { MetricsHeader } from "@/components/dashboard/MetricsHeader";
import { InventoryTable } from "@/components/dashboard/InventoryTable";
import { ActionDrawer } from "@/components/dashboard/ActionDrawer";
import { ReadinessReport } from "@/components/dashboard/ReadinessReport";
import { ApiError, assessEntries, fetchSampleCsv, parseCbom, type CBOMEntry, type ParseResult, type RiskReport, type RowError } from "@/lib/api";
import { assetIds } from "@/lib/riskUi";
import { columnGaps, remapCsv, validateFile, type CbomField, type ClientValidation, type CsvPreview } from "@/lib/csvPreview";
import { ColumnMapper } from "@/components/dashboard/ColumnMapper";
import { actionPlanCsv, actionPlanMarkdown, download } from "@/lib/actionPlan";
import { setScoredInventory } from "@/lib/handoff";
import { communityEnabled, fetchSharedReport } from "@/lib/community";
import { ShareReportPanel } from "@/components/community/ShareReportPanel";

const DEFAULT_CRQC_YEARS = 7;
const RESCORE_DEBOUNCE_MS = 250;

type Phase = "idle" | "validating" | "scoring" | "ready";

/** The dataset behind the report on screen. Replaced only when a new upload scores successfully. */
interface ScoredDataset {
  fileName: string;
  entries: CBOMEntry[];
  rejected: RowError[];
  warnings: string[];
}

interface PendingMapping {
  file: File;
  preview: CsvPreview;
  missing: CbomField[];
  unknown: string[];
}

export function EnterpriseDashboard() {
  const [phase, setPhase] = useState<Phase>("idle");
  // The latest upload attempt (drives the dropzone feedback), which may have failed.
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [validation, setValidation] = useState<ClientValidation | null>(null);
  const [uploadParse, setUploadParse] = useState<ParseResult | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  // What the dashboard is currently showing.
  const [dataset, setDataset] = useState<ScoredDataset | null>(null);
  const [report, setReport] = useState<RiskReport | null>(null);
  const [crqcYears, setCrqcYears] = useState(DEFAULT_CRQC_YEARS);
  const [rescoring, setRescoring] = useState(false);
  const [rescoreError, setRescoreError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<Date>(() => new Date());
  const [sharing, setSharing] = useState(false);
  const [sharedFrom, setSharedFrom] = useState<{ createdAt: string } | null>(null);
  const [pendingMap, setPendingMap] = useState<PendingMapping | null>(null);
  // Bumped whenever a new inventory replaces the old one, so table filters never hide the new rows.
  const [datasetVersion, setDatasetVersion] = useState(0);

  // Uploads and re-scores have separate controllers so one never silently cancels the other's UI state.
  const uploadCtrl = useRef<AbortController | null>(null);
  const crqcRef = useRef(crqcYears);
  crqcRef.current = crqcYears;
  const reportRef = useRef(report);
  reportRef.current = report;

  const handleFile = useCallback(async (file: File) => {
    uploadCtrl.current?.abort();
    const controller = new AbortController();
    uploadCtrl.current = controller;
    const settle = (error: string) => {
      setFileError(error);
      setPhase((prev) => (prev === "validating" || prev === "scoring" ? (reportRef.current ? "ready" : "idle") : prev));
    };

    setUploadName(file.name);
    setFileError(null);
    setUploadParse(null);
    setPendingMap(null);
    setPhase("validating");

    const check = await validateFile(file);
    if (controller.signal.aborted) return;
    setValidation(check);
    if (!check.ok) {
      const failed = check.checks.find((c) => !c.ok);
      settle(failed ? `${failed.label}: ${failed.detail}` : "File failed validation.");
      return;
    }

    // Required columns missing, but the file has columns we don't recognise: let the user map them.
    if (check.preview) {
      const gaps = columnGaps(check.preview);
      if (gaps.missing.length && gaps.unknown.length) {
        setPendingMap({ file, preview: check.preview, ...gaps });
        setPhase((prev) => (prev === "validating" ? (reportRef.current ? "ready" : "idle") : prev));
        return;
      }
    }

    try {
      setPhase("scoring");
      const result = await parseCbom(file, controller.signal);
      setUploadParse(result);
      if (result.valid_rows === 0) {
        settle(
          `All ${result.total_rows} rows failed validation. See the highlighted cells below.` +
            (reportRef.current ? " The previous report is still shown." : ""),
        );
        return;
      }
      const next = await assessEntries(result.entries, crqcRef.current, controller.signal);
      if (controller.signal.aborted) return;
      setDataset({ fileName: file.name, entries: result.entries, rejected: result.errors, warnings: result.warnings });
      setScoredInventory(file.name, result.entries);
      setDatasetVersion((v) => v + 1);
      setSharedFrom(null);
      setSharing(false);
      setReport(next);
      setSelectedId(null);
      setRescoreError(null);
      setGeneratedAt(new Date());
      setPhase("ready");
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.rowErrors.length) {
        setUploadParse({ entries: [], errors: err.rowErrors, warnings: [], total_rows: 0, valid_rows: 0, invalid_rows: err.rowErrors.length });
      }
      settle(err instanceof Error ? err.message : "Unexpected error while scoring the inventory.");
    }
  }, []);

  const loadSample = useCallback(async () => {
    try {
      await handleFile(await fetchSampleCsv());
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Could not load the sample dataset.");
    }
  }, [handleFile]);

  // Re-score the dataset on screen when the Q-Day horizon changes (never during an upload).
  const entries = dataset?.entries;
  const reportYears = report?.crqc_years;
  useEffect(() => {
    if (phase !== "ready" || !entries?.length || reportYears === undefined || reportYears === crqcYears) return;
    const controller = new AbortController();
    setRescoring(true);
    const timer = window.setTimeout(async () => {
      try {
        const next = await assessEntries(entries, crqcYears, controller.signal);
        if (controller.signal.aborted) return;
        setReport(next);
        setRescoreError(null);
        setGeneratedAt(new Date());
      } catch (err) {
        if (!controller.signal.aborted) setRescoreError(err instanceof Error ? err.message : "Re-scoring failed.");
      } finally {
        if (!controller.signal.aborted) setRescoring(false);
      }
    }, RESCORE_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      setRescoring(false);
    };
  }, [phase, entries, reportYears, crqcYears]);

  const ids = useMemo(() => (report ? assetIds(report.assets) : []), [report]);
  const selectedIndex = selectedId ? ids.indexOf(selectedId) : -1;
  const selected = report && selectedIndex >= 0 ? report.assets[selectedIndex] ?? null : null;

  const exportJson = () => {
    if (!report || !dataset) return;
    const payload = {
      generator: "QuantumShield India",
      generated_at: generatedAt.toISOString(),
      source_file: dataset.fileName,
      rejected_rows: dataset.rejected,
      report,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `quantum-readiness-${generatedAt.toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Open a shared report from a link: /dashboard?report=<uuid>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("report");
    if (!id || !communityEnabled()) return;
    let cancelled = false;
    setPhase("scoring");
    fetchSharedReport(id)
      .then((shared) => {
        if (cancelled) return;
        if (!shared) {
          setFileError("That shared report link is invalid or has been removed.");
          setPhase("idle");
          return;
        }
        // The snapshot carries every entry, so the Q-Day slider can re-score it like an upload.
        setDataset({ fileName: shared.source_name, entries: shared.report.assets.map((a) => a.entry), rejected: [], warnings: [] });
        setCrqcYears(shared.report.crqc_years);
        setReport(shared.report);
        setSharedFrom({ createdAt: shared.created_at });
        setGeneratedAt(new Date(shared.created_at));
        setPhase("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setFileError(err instanceof Error ? err.message : "Could not load the shared report.");
        setPhase("idle");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeDrawer = useCallback(() => setSelectedId(null), []);
  const busy = phase === "validating" || phase === "scoring";

  return (
    <>
      <div className="space-y-6 print:hidden">
        <Panel title="CBOM ingest" path="~/quantumshield/cbom --upload">
          <SectionLabel>Step 1 · Upload your cryptographic bill of materials</SectionLabel>
          <CbomDropzone
            onFile={handleFile}
            onLoadSample={loadSample}
            busy={busy}
            fileName={uploadName}
            validation={validation}
            rowErrors={uploadParse?.errors ?? []}
            warnings={uploadParse?.warnings ?? []}
            fileError={fileError}
          />
          {pendingMap ? (
            <div className="mt-4">
              <ColumnMapper
                fileName={pendingMap.file.name}
                preview={pendingMap.preview}
                missing={pendingMap.missing}
                unknown={pendingMap.unknown}
                busy={busy}
                onCancel={() => setPendingMap(null)}
                onApply={async (mapping) => {
                  const mapped = await remapCsv(pendingMap.file, mapping);
                  await handleFile(mapped);
                }}
              />
            </div>
          ) : null}
        </Panel>

        <AnimatePresence mode="wait">
          {report ? (
            <motion.div key="report" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <Panel
                title="Readiness overview"
                path="~/quantumshield/assess --mosca"
                actions={
                  <>
                    {communityEnabled() ? (
                      <ToolbarButton onClick={() => setSharing(true)} icon={<Share2 className="h-3.5 w-3.5" />} label="Share" />
                    ) : null}
                    <ToolbarButton
                      onClick={() => download(actionPlanCsv(report), `quantum-action-plan-${generatedAt.toISOString().slice(0, 10)}.csv`, "text/csv")}
                      icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                      label="Action plan CSV"
                    />
                    <ToolbarButton
                      onClick={() =>
                        download(
                          actionPlanMarkdown(report, dataset?.fileName ?? "uploaded CBOM", generatedAt),
                          `quantum-action-plan-${generatedAt.toISOString().slice(0, 10)}.md`,
                          "text/markdown",
                        )
                      }
                      icon={<FileText className="h-3.5 w-3.5" />}
                      label="Action plan report"
                    />
                    <ToolbarButton onClick={exportJson} icon={<FileJson className="h-3.5 w-3.5" />} label="JSON" />
                    <ToolbarButton onClick={() => window.print()} icon={<Printer className="h-3.5 w-3.5" />} label="Print report" />
                  </>
                }
              >
                {sharedFrom ? (
                  <p className="mb-4 flex items-center gap-2 rounded-lg bg-qs-primary-soft px-3 py-2 text-sm text-qs-ink ring-1 ring-qs-primary/30">
                    <Link2 className="h-4 w-4 shrink-0" aria-hidden />
                    You&apos;re viewing a shared report ({dataset?.fileName}), saved{" "}
                    {new Date(sharedFrom.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.
                  </p>
                ) : null}
                {sharing && report ? (
                  <ShareReportPanel report={report} sourceName={dataset?.fileName ?? "uploaded CBOM"} onClose={() => setSharing(false)} />
                ) : null}
                <SectionLabel>Step 2 · Review enterprise exposure</SectionLabel>
                <MetricsHeader report={report} crqcYears={crqcYears} onCrqcYearsChange={setCrqcYears} rescoring={rescoring} />
                <DataQuality report={report} rejected={dataset?.rejected.length ?? 0} warnings={dataset?.warnings ?? []} />
                <Link
                  href="/reveal?source=dashboard"
                  className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-qs-primary/40 bg-qs-primary-soft px-4 py-3 text-sm transition-colors hover:border-qs-primary"
                >
                  <span className="flex items-center gap-2">
                    <Radar className="h-4 w-4 text-qs-primary" aria-hidden />
                    <span>
                      <span className="block font-semibold text-qs-ink">Reveal this inventory step by step</span>
                      <span className="block text-xs text-qs-muted-strong">An animated risk map and a migration action plan, in the Readiness Reveal.</span>
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-qs-primary" aria-hidden />
                </Link>
              </Panel>

              <Panel
                title="Cryptographic inventory"
                path="~/quantumshield/inventory --interactive"
                actions={rescoring ? <RefreshCw className="h-3.5 w-3.5 animate-spin text-qs-primary" aria-label="Re-scoring" /> : null}
              >
                <SectionLabel>Step 3 · Open an asset to see how to fix it</SectionLabel>
                {rescoreError ? (
                  <p role="alert" className="mb-3 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-300 ring-1 ring-rose-400/30">
                    {rescoreError}
                  </p>
                ) : null}
                <InventoryTable key={datasetVersion} assets={report.assets} ids={ids} onOpen={setSelectedId} />
              </Panel>
            </motion.div>
          ) : (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <EmptyState />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ActionDrawer asset={selected} onClose={closeDrawer} />
      {report ? <ReadinessReport report={report} sourceName={dataset?.fileName ?? "uploaded CBOM"} generatedAt={generatedAt} /> : null}
    </>
  );
}

function ToolbarButton({ onClick, icon, label }: { onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-md border border-qs-line px-2 py-1 font-mono text-[11px] text-qs-ink hover:border-qs-primary/50 hover:text-qs-primary"
    >
      {icon}
      {label}
    </button>
  );
}

function EmptyState() {
  const steps = [
    { title: "Inventory", body: "Export one row per cryptographic asset: algorithm, use case, data sensitivity, retention and migration estimate." },
    { title: "Score", body: "Each asset is tested against Mosca's inequality and the quantum vulnerability matrix (Shor, Grover, FIPS 203/204/205)." },
    { title: "Act", body: "Get an exposure index, SNDL hot-spots, an urgency tier and step-by-step remediation for every system." },
  ];
  return (
    <div className="grid gap-4 rounded-2xl border border-dashed border-qs-line p-6 md:grid-cols-3">
      {steps.map((s, i) => (
        <div key={s.title}>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-qs-primary">
            <ScanSearch className="h-4 w-4" aria-hidden /> {i + 1}. {s.title}
          </p>
          <p className="mt-2 text-sm text-qs-muted">{s.body}</p>
        </div>
      ))}
    </div>
  );
}

/** Assessment assumptions and data-quality warnings, stated next to the results they qualify. */
function DataQuality({ report, rejected, warnings }: { report: RiskReport; rejected: number; warnings: string[] }) {
  const unknown = report.assets.filter((a) => a.algorithm_profile.threat === "Unknown").length;
  const notes = [
    `Assumes a cryptographically relevant quantum computer in ${report.crqc_years} years (adjustable above). This is a scenario, not a prediction.`,
    "Covers only the rows in your file. A CSV assessment does not scan or discover your infrastructure.",
    ...(rejected ? [`${rejected} row${rejected === 1 ? " was" : "s were"} rejected by validation and left out of the scores.`] : []),
    ...(unknown ? [`${unknown} algorithm${unknown === 1 ? " was" : "s were"} not recognised; those assets are flagged "Needs Review" and scored cautiously.`] : []),
    ...warnings,
  ];
  return (
    <details className="mt-4 rounded-xl border border-qs-line bg-qs-surface-2/60 px-4 py-3 text-sm">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-qs-ink">
        <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden /> Assumptions and data quality ({notes.length})
      </summary>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-qs-muted-strong">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <p className="mt-3 font-mono text-[11px] text-qs-muted">{report.index_components.formula}</p>
    </details>
  );
}
