"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { ApiError, assessEntries, type AssetRisk, type CBOMEntry, type RiskReport, type Sensitivity } from "@/lib/api";
import { REVEAL_PROFILES } from "@/lib/revealProfiles";
import { getScoredInventory } from "@/lib/handoff";
import { actionPlanCsv, actionPlanMarkdown, download, prioritisedAssets } from "@/lib/actionPlan";
import { SEVERITY_STYLE, threatBadge, PRIORITY_STYLE } from "@/lib/riskUi";

type Source = { id: string; name: string; entries: CBOMEntry[]; fictional: boolean };

const VULNERABLE = new Set(["Shor-Broken", "Classically-Broken", "Unknown", "Grover-Weakened"]);

interface StageDef {
  title: string;
  question: string;
  highlight: (a: AssetRisk, top: Set<AssetRisk>) => boolean;
}

const STAGES: StageDef[] = [
  { title: "What it protects", question: "Which systems hold what kind of data?", highlight: () => true },
  {
    title: "Vulnerable algorithms",
    question: "Which algorithms could a sufficiently capable quantum computer break or weaken?",
    highlight: (a) => VULNERABLE.has(a.algorithm_profile.threat),
  },
  {
    title: "Long-lived data",
    question: "Which data must stay secret, or signatures stay trusted, beyond the assumed quantum date?",
    highlight: (a) => a.mosca.sndl_exposed || a.mosca.forgery_exposed,
  },
  { title: "Investigate first", question: "Where should the team start?", highlight: (a, top) => top.has(a) },
  { title: "Action plan", question: "What should happen next, and by when?", highlight: (a) => a.remediation.length > 0 },
];

const SENS_ROWS: Sensitivity[] = ["Restricted", "Confidential", "Internal", "Public"];
const X_MIN = -10;
const X_MAX = 30;
const SIZE: Record<string, number> = { "Mission-Critical": 20, High: 16, Medium: 13, Low: 11 };

/** The signature experience: an organisation's quantum exposure revealed stage by stage, from the real risk engine. */
export function ReadinessReveal() {
  const [source, setSource] = useState<Source | null>(null);
  const [handoff, setHandoff] = useState<Source | null>(null);
  const [crqc, setCrqc] = useState(7);
  const [report, setReport] = useState<RiskReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [generatedAt, setGeneratedAt] = useState(() => new Date());
  const evidenceRef = useRef<HTMLDivElement>(null);

  // An inventory scored on the dashboard in this tab (memory only) can be revealed too.
  useEffect(() => {
    const inv = getScoredInventory();
    if (!inv) return;
    const s: Source = { id: "dashboard", name: inv.fileName, entries: inv.entries, fictional: false };
    setHandoff(s);
    if (new URLSearchParams(window.location.search).get("source") === "dashboard") setSource(s);
  }, []);

  // Score with the real engine whenever the organisation or the quantum-date assumption changes.
  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const timer = window.setTimeout(async () => {
      try {
        const next = await assessEntries(source.entries, crqc, controller.signal);
        if (controller.signal.aborted) return;
        setReport(next);
        setGeneratedAt(new Date());
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof ApiError || err instanceof Error ? err.message : "Assessment failed.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [source, crqc]);

  // Auto-advance while playing.
  useEffect(() => {
    if (!playing) return;
    if (stage >= STAGES.length - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStage((s) => Math.min(STAGES.length - 1, s + 1)), 3800);
    return () => window.clearTimeout(t);
  }, [playing, stage]);

  const choose = useCallback((s: Source) => {
    setSource(s);
    setReport(null);
    setStage(0);
    setSelected(null);
    setPlaying(true);
  }, []);

  const top = useMemo(() => new Set(report ? prioritisedAssets(report).slice(0, 3) : []), [report]);
  const asset = report && selected !== null ? report.assets[selected] ?? null : null;

  const select = (i: number) => {
    setSelected(i);
    setPlaying(false);
    window.requestAnimationFrame(() => evidenceRef.current?.focus());
  };

  if (!source) {
    return <ProfilePicker handoff={handoff} onChoose={choose} />;
  }

  return (
    <div className="space-y-6">
      <Panel
        title={source.name}
        path={`~/quantumshield/reveal --org ${source.id}`}
        actions={
          <button
            type="button"
            onClick={() => {
              setSource(null);
              setReport(null);
              setPlaying(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-qs-line px-2 py-1 font-mono text-[11px] text-qs-ink hover:border-qs-primary/50 hover:text-qs-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Choose another organisation
          </button>
        }
      >
        <p className="text-sm text-qs-muted-strong">
          {source.fictional ? "Fictional organisation with an illustrative inventory. " : "Your inventory, held only in this tab's memory. "}
          Scored live by the same risk engine as the CBOM Dashboard: {source.entries.length} systems.
        </p>

        {/* Stage stepper */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStage((s) => Math.max(0, s - 1))}
            disabled={stage === 0}
            aria-label="Previous stage"
            className="grid h-9 w-9 place-items-center rounded-md border border-qs-line text-qs-ink hover:border-qs-primary/50 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!playing && stage === STAGES.length - 1) setStage(0);
              setPlaying((p) => !p);
            }}
            aria-label={playing ? "Pause the reveal" : "Play the reveal"}
            className="grid h-9 w-9 place-items-center rounded-md border border-qs-primary/50 bg-qs-primary-soft text-qs-primary"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setStage((s) => Math.min(STAGES.length - 1, s + 1))}
            disabled={stage === STAGES.length - 1}
            aria-label="Next stage"
            className="grid h-9 w-9 place-items-center rounded-md border border-qs-line text-qs-ink hover:border-qs-primary/50 disabled:opacity-40"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <ol className="flex flex-1 flex-wrap gap-1.5" aria-label="Reveal stages">
            {STAGES.map((s, i) => (
              <li key={s.title}>
                <button
                  type="button"
                  aria-current={i === stage ? "step" : undefined}
                  onClick={() => {
                    setStage(i);
                    setPlaying(false);
                  }}
                  className={`rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                    i === stage
                      ? "border-qs-primary/60 bg-qs-primary-soft font-semibold text-qs-ink"
                      : i < stage
                        ? "border-qs-line text-qs-muted-strong hover:border-qs-line-strong"
                        : "border-qs-line text-qs-muted hover:border-qs-line-strong"
                  }`}
                >
                  <span className="font-mono text-qs-primary">{i + 1}</span> {s.title}
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-qs-line bg-qs-surface-2/60 px-3 py-2">
          <label htmlFor="reveal-crqc" className="text-xs text-qs-muted-strong">
            Assumed years until a quantum computer can break RSA/ECC (Z)
          </label>
          <input
            id="reveal-crqc"
            type="range"
            className="qs-range max-w-[220px]"
            min={3}
            max={20}
            value={crqc}
            onChange={(e) => setCrqc(Number(e.target.value))}
          />
          <span className="font-mono text-sm text-qs-lavender-ink">{crqc} yrs (hypothetical)</span>
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-qs-primary" aria-label="Scoring" /> : null}
        </div>

        {error ? (
          <p role="alert" className="mt-4 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-300 ring-1 ring-rose-400/30">
            {error} The reveal needs the live risk engine.
          </p>
        ) : null}

        {report ? (
          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <RiskMap report={report} stage={stage} top={top} selected={selected} onSelect={select} />
            <StageNarrative report={report} stage={stage} top={top} onSelect={select} sourceName={source.name} generatedAt={generatedAt} />
          </div>
        ) : !error ? (
          <p className="mt-6 flex items-center gap-2 text-sm text-qs-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Scoring {source.entries.length} systems with the risk engine…
          </p>
        ) : null}
      </Panel>

      <AnimatePresence>
        {asset ? (
          <motion.div key={selected} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <Evidence focusRef={evidenceRef} asset={asset} onClose={() => setSelected(null)} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------- picker

function ProfilePicker({ handoff, onChoose }: { handoff: Source | null; onChoose: (s: Source) => void }) {
  return (
    <Panel title="Choose an organisation" path="~/quantumshield/reveal --select">
      <p className="text-sm text-qs-muted-strong">
        Each organisation below is fictional, with an illustrative cryptographic inventory. Pick one and its quantum exposure is
        revealed stage by stage, scored live by the real risk engine.
      </p>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {REVEAL_PROFILES.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onChoose({ id: p.id, name: p.name, entries: p.entries, fictional: true })}
              className="surface surface-interactive flex h-full w-full items-start gap-3 rounded-xl p-4 text-left"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-qs-primary-soft text-qs-primary">
                <p.Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="hud-label block">{p.sector} · fictional</span>
                <span className="mt-1 block font-semibold text-qs-ink">{p.name}</span>
                <span className="mt-1 block text-sm text-qs-muted">{p.blurb}</span>
                <span className="mt-2 block font-mono text-[11px] text-qs-muted-strong">{p.entries.length} systems</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {handoff ? (
        <button
          type="button"
          onClick={() => onChoose(handoff)}
          className="mt-4 flex w-full items-center gap-3 rounded-xl border border-qs-teal/40 bg-qs-teal-soft p-4 text-left transition-colors hover:border-qs-teal"
        >
          <Upload className="h-5 w-5 text-qs-teal" aria-hidden />
          <span>
            <span className="block font-semibold text-qs-ink">Use the inventory you scored on the dashboard</span>
            <span className="block text-sm text-qs-muted-strong">
              {handoff.name} · {handoff.entries.length} systems · held in this tab only
            </span>
          </span>
        </button>
      ) : (
        <p className="mt-4 text-xs text-qs-muted">
          Have your own inventory? Score it on the CBOM Dashboard first, then come back to reveal it here.
        </p>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- risk map

function RiskMap({
  report,
  stage,
  top,
  selected,
  onSelect,
}: {
  report: RiskReport;
  stage: number;
  top: Set<AssetRisk>;
  selected: number | null;
  onSelect: (i: number) => void;
}) {
  const def = STAGES[stage]!;
  const xPct = (v: number) => ((Math.min(Math.max(v, X_MIN), X_MAX) - X_MIN) / (X_MAX - X_MIN)) * 100;
  // Spread points that share a row and land close together.
  const offsets = useMemo(() => {
    const seen = new Map<string, number>();
    return report.assets.map((a) => {
      const key = `${a.entry.data_sensitivity}:${Math.round(-a.mosca.margin_years / 4)}`;
      const n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      return n;
    });
  }, [report]);

  return (
    <figure className="rounded-xl border border-qs-line bg-qs-bg/60 p-3 sm:p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="hud-label">Risk map · select a system for its evidence</span>
        <span className="font-mono text-[10.5px] text-qs-muted">dot size = business criticality · colour = severity</span>
      </figcaption>
      <div className="relative ml-24 h-[300px] sm:h-[340px]">
        <div
          className="absolute inset-y-0 right-0 rounded-r-md bg-rose-500/[0.06]"
          style={{ left: `${xPct(0)}%` }}
          aria-hidden
        />
        <div className="absolute inset-y-0 border-l border-dashed border-rose-400/60" style={{ left: `${xPct(0)}%` }} aria-hidden>
          <span className="absolute -top-0.5 left-1 whitespace-nowrap font-mono text-[10px] text-rose-300">Mosca line</span>
        </div>
        {SENS_ROWS.map((row, r) => (
          <div key={row} className="absolute inset-x-0 border-t border-qs-line/70" style={{ top: `${(r + 0.5) * 25}%` }} aria-hidden>
            <span className="absolute -left-24 -translate-y-1/2 font-mono text-[10.5px] text-qs-muted-strong">{row}</span>
          </div>
        ))}
        {report.assets.map((a, i) => {
          const r = SENS_ROWS.indexOf(a.entry.data_sensitivity);
          const lit = def.highlight(a, top);
          const size = SIZE[a.entry.business_criticality] ?? 12;
          const style = SEVERITY_STYLE[a.severity];
          return (
            <motion.button
              key={`${a.entry.app_name}-${i}`}
              type="button"
              onClick={() => onSelect(i)}
              aria-pressed={selected === i}
              aria-label={`${a.entry.app_name}, ${a.entry.algorithm}: ${a.severity}, risk score ${Math.round(a.risk_score)}${lit ? "" : " (not in this stage)"}`}
              className={`absolute rounded-full ring-offset-2 ring-offset-qs-bg transition-[opacity,box-shadow] duration-500 ${style.bar} ${
                selected === i ? "ring-2 ring-qs-ink" : ""
              } ${lit ? "opacity-100 shadow-[0_0_14px_rgba(255,255,255,0.25)]" : "opacity-20"}`}
              style={{
                left: `${xPct(-a.mosca.margin_years)}%`,
                top: `calc(${(r + 0.5) * 25}% + ${((offsets[i] ?? 0) % 3 - 1) * 16}px)`,
                width: size,
                height: size,
                translate: "-50% -50%",
              }}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.04 * i, type: "spring", stiffness: 300, damping: 20 }}
            />
          );
        })}
      </div>
      <div className="relative ml-24 mt-2 h-4 font-mono text-[10px] text-qs-muted" aria-hidden>
        {[-10, 0, 10, 20, 30].map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: `${xPct(t)}%` }}>
            {t > 0 ? `+${t}` : t}
          </span>
        ))}
      </div>
      <p className="ml-24 mt-1 text-[11px] text-qs-muted">
        Years past the Mosca line: X + Y − Z. Right of the line, data outlives the assumed quantum date.
      </p>
    </figure>
  );
}

// ---------------------------------------------------------------- narrative

function StageNarrative({
  report,
  stage,
  top,
  onSelect,
  sourceName,
  generatedAt,
}: {
  report: RiskReport;
  stage: number;
  top: Set<AssetRisk>;
  onSelect: (i: number) => void;
  sourceName: string;
  generatedAt: Date;
}) {
  const def = STAGES[stage]!;
  const items = report.assets.map((a, i) => ({ a, i })).filter(({ a }) => def.highlight(a, top));
  const indexOf = (a: AssetRisk) => report.assets.indexOf(a);
  const bySens = SENS_ROWS.map((s) => ({ s, n: report.assets.filter((a) => a.entry.data_sensitivity === s).length })).filter((x) => x.n);

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={stage}
        initial={{ opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -12 }}
        transition={{ duration: 0.25 }}
        className="rounded-xl border border-qs-line bg-qs-surface-2 p-4"
        aria-live="polite"
      >
        <p className="hud-label">
          Stage {stage + 1} of {STAGES.length} · <span className="text-qs-primary">{def.title}</span>
        </p>
        <p className="mt-1 font-semibold text-qs-ink">{def.question}</p>

        {stage === 0 ? (
          <p className="mt-3 text-sm text-qs-muted-strong">
            {report.total_assets} systems:{" "}
            {bySens.map((x, i) => (
              <span key={x.s}>
                {i ? ", " : ""}
                <b className="text-qs-ink">{x.n}</b> {x.s.toLowerCase()}
              </span>
            ))}
            . Rows on the map are data sensitivity; the further right a dot sits, the longer its data outlives the assumed quantum date.
          </p>
        ) : null}
        {stage === 1 ? (
          <p className="mt-3 text-sm text-qs-muted-strong">
            <b className="text-qs-ink">{items.length}</b> of {report.total_assets} systems use algorithms a sufficiently capable
            quantum computer could break (Shor) or weaken (Grover), or that are already broken today.
          </p>
        ) : null}
        {stage === 2 ? (
          <p className="mt-3 text-sm text-qs-muted-strong">
            For <b className="text-qs-ink">{items.length}</b> systems, confidentiality lifetime plus migration time exceeds the assumed{" "}
            {report.crqc_years} years (X + Y &gt; Z): their data could be harvested now and read later, or their signatures forged
            while still trusted.
          </p>
        ) : null}
        {stage === 3 ? (
          <p className="mt-3 text-sm text-qs-muted-strong">
            Ranked by remediation priority, then risk score. The score weighs algorithm vulnerability, data sensitivity,
            confidentiality lifetime, business criticality and migration status, not the algorithm alone.
          </p>
        ) : null}
        {stage === 4 ? (
          <p className="mt-3 text-sm text-qs-muted-strong">
            Exposure index <b className="text-qs-ink">{report.quantum_exposure_index}/100</b> ({report.exposure_band}). Urgency:{" "}
            <b className="text-qs-ink">{report.migration_urgency.label}</b>{" "}
            ({report.migration_urgency.horizon}).
          </p>
        ) : null}

        <ul className="mt-4 max-h-[260px] space-y-1.5 overflow-y-auto pr-1" tabIndex={0} aria-label={`${def.title}: systems`}>
          {(stage === 3 ? [...top].map((a) => ({ a, i: indexOf(a) })) : stage === 4 ? prioritisedAssets(report).filter((a) => a.remediation.length).map((a) => ({ a, i: indexOf(a) })) : items).map(
            ({ a, i }, n) => {
              const act = a.remediation[0];
              const badge = threatBadge(a.algorithm_profile.threat);
              return (
                <li key={`${a.entry.app_name}-${i}`}>
                  <button
                    type="button"
                    onClick={() => onSelect(i)}
                    className="flex w-full items-start gap-2 rounded-lg border border-qs-line bg-qs-surface px-3 py-2 text-left text-sm transition-colors hover:border-qs-primary/50"
                  >
                    {stage >= 3 ? <span className="font-mono text-xs text-qs-primary">{n + 1}</span> : <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${badge.dot}`} aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-qs-ink">
                        {a.entry.app_name} <span className="font-mono text-xs text-qs-muted">{a.entry.algorithm}</span>
                      </span>
                      <span className="block text-xs text-qs-muted-strong">
                        {stage === 1
                          ? badge.label
                          : stage === 2
                            ? `X ${a.mosca.shelf_life_years} + Y ${a.mosca.migration_years} = ${a.mosca.shelf_life_years + a.mosca.migration_years} > Z ${a.mosca.crqc_years}`
                            : stage >= 3 && act
                              ? act.action
                              : `${a.entry.data_sensitivity} · ${a.entry.use_case}`}
                      </span>
                    </span>
                    {stage === 4 && act ? (
                      <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${PRIORITY_STYLE[act.priority]}`}>{act.priority}</span>
                    ) : (
                      <span className={`shrink-0 font-mono text-xs ${SEVERITY_STYLE[a.severity].text}`}>{Math.round(a.risk_score)}</span>
                    )}
                  </button>
                </li>
              );
            },
          )}
        </ul>

        {stage === 4 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => download(actionPlanMarkdown(report, sourceName, generatedAt), `quantum-action-plan-${generatedAt.toISOString().slice(0, 10)}.md`, "text/markdown")}
              className="inline-flex items-center gap-2 rounded-lg bg-qs-primary px-3.5 py-2 text-sm font-semibold text-qs-on-primary shadow-btn-primary hover:bg-qs-primary-hover"
            >
              <FileText className="h-4 w-4" aria-hidden /> Download action plan
            </button>
            <button
              type="button"
              onClick={() => download(actionPlanCsv(report), `quantum-action-plan-${generatedAt.toISOString().slice(0, 10)}.csv`, "text/csv")}
              className="inline-flex items-center gap-2 rounded-lg border border-qs-line-strong px-3.5 py-2 text-sm font-semibold text-qs-ink hover:border-qs-primary/60"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> CSV
            </button>
          </div>
        ) : null}
      </motion.div>
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------- evidence

function Evidence({ asset, onClose, focusRef }: { asset: AssetRisk; onClose: () => void; focusRef: React.Ref<HTMLDivElement> }) {
  const m = asset.mosca;
  const act = asset.remediation[0];
  const badge = threatBadge(asset.algorithm_profile.threat);
  return (
    <Panel
      title={`Evidence · ${asset.entry.app_name}`}
      path="~/quantumshield/reveal --evidence"
      actions={
        <button type="button" onClick={onClose} className="rounded-md p-1 text-qs-muted hover:text-qs-ink" aria-label="Close evidence">
          <X className="h-4 w-4" />
        </button>
      }
    >
      <div ref={focusRef} tabIndex={-1} className="grid gap-4 outline-none lg:grid-cols-3">
        <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
          <p className="hud-label">Inventory row</p>
          <dl className="mt-2 space-y-1 text-sm">
            {(
              [
                ["Algorithm", asset.entry.algorithm],
                ["Use case", asset.entry.use_case],
                ["Data sensitivity", asset.entry.data_sensitivity],
                ["Criticality", asset.entry.business_criticality],
                ["Owner", asset.entry.owner_team],
                ["Migration status", asset.entry.migration_status],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-qs-muted">{k}</dt>
                <dd className="text-right text-qs-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className={`mt-3 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs ring-1 ${badge.className}`}>{badge.label}</p>
          <p className="mt-2 text-xs text-qs-muted-strong">{asset.algorithm_profile.note}</p>
        </div>
        <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
          <p className="hud-label">Mosca test (assumptions)</p>
          <p className="mt-2 font-mono text-sm text-qs-ink">
            X {m.shelf_life_years} + Y {m.migration_years} = {m.shelf_life_years + m.migration_years} {m.inequality_holds ? ">" : "≤"} Z {m.crqc_years}
          </p>
          <p className={`mt-1 text-sm ${m.inequality_holds ? "text-rose-300" : "text-qs-teal-ink"}`}>
            {m.inequality_holds
              ? `Outlives the assumed quantum date by ${-m.margin_years} year${m.margin_years === -1 ? "" : "s"}.`
              : `${m.margin_years} year${m.margin_years === 1 ? "" : "s"} of headroom.`}
          </p>
          <p className="mt-2 text-xs text-qs-muted-strong">
            Harvest-now exposure: {m.sndl_exposed ? "yes" : "no"} · Forgery exposure: {m.forgery_exposed ? "yes" : "no"} · Latest safe start: {m.latest_safe_start_year}
          </p>
          <p className="mt-3 hud-label">Risk score</p>
          <p className={`font-mono text-2xl ${SEVERITY_STYLE[asset.severity].text}`}>
            {Math.round(asset.risk_score)} <span className="text-sm">{asset.severity}</span>
          </p>
        </div>
        <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
          <p className="hud-label">Why it ranks here</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-qs-ink">
            {asset.findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          {act ? (
            <>
              <p className="mt-3 hud-label flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> Next action · {act.priority}
                {act.due_by_year ? ` · by ${act.due_by_year}` : ""}
              </p>
              <p className="mt-1 text-sm font-medium text-qs-ink">{act.action}</p>
              <p className="mt-1 text-xs text-qs-muted-strong">{act.rationale}</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-qs-teal-ink">No action needed under these assumptions.</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
