"use client";

import { useId, useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Atom, Cpu, GitCompareArrows, Info, KeyRound, Lock, Pin, RotateCcw, ShieldAlert, ShieldCheck, SlidersHorizontal, Waves, X } from "lucide-react";
import { Panel, SectionLabel } from "@/components/ui/Panel";
import { AttackTimeline } from "@/components/simulator/AttackTimeline";
import {
  CONFIDENCE_LABEL,
  DEFAULT_ASSUMPTIONS,
  SHOR_ESTIMATES,
  TARGETS,
  evaluate,
  logPosition,
  superscript,
  verdictStyle,
  type Assumptions,
  type AttackerMode,
  type TargetId,
} from "@/lib/threats";

const MODES: { id: AttackerMode; title: string; subtitle: string; Icon: typeof Cpu }[] = [
  { id: "classical", title: "Today's Supercomputer", subtitle: "The fastest classical machines", Icon: Cpu },
  { id: "quantum", title: "Future Quantum Computer", subtitle: "A hypothetical CRQC running Shor's & Grover's algorithms", Icon: Atom },
];

const TARGET_ICONS: Record<TargetId, typeof Lock> = {
  rsa2048: KeyRound,
  ecc256: Waves,
  aes256: Lock,
  mlkem768: ShieldCheck,
};

/** Plain-language names for attacker speeds on the slider. */
const SPEED_NAMES: Record<number, string> = {
  15: "petascale: a large cluster",
  16: "a national supercomputer",
  17: "a top-10 supercomputer",
  18: "exascale: the fastest machines today",
  19: "10× beyond today's fastest",
  20: "100× beyond today's fastest",
  21: "zettascale: hypothetical",
};

interface Scenario {
  mode: AttackerMode;
  targetId: TargetId;
  assumptions: Assumptions;
}

const DEFAULT_SCENARIO: Scenario = { mode: "classical", targetId: "rsa2048", assumptions: DEFAULT_ASSUMPTIONS };

const targetOf = (id: TargetId) => TARGETS.find((t) => t.id === id) ?? TARGETS[0]!;

export function QuantumThreatSimulator() {
  const [scenario, setScenario] = useState<Scenario>(DEFAULT_SCENARIO);
  const [pinned, setPinned] = useState<Scenario | null>(null);
  const { mode, targetId, assumptions } = scenario;
  const target = targetOf(targetId);
  const attack = useMemo(() => evaluate(target, mode, assumptions), [target, mode, assumptions]);
  const style = verdictStyle(attack.verdict);
  const conf = CONFIDENCE_LABEL[attack.confidence];
  const isDefault = JSON.stringify(scenario) === JSON.stringify(DEFAULT_SCENARIO) && !pinned;

  const set = (patch: Partial<Scenario>) => setScenario((s) => ({ ...s, ...patch }));
  const setAssumption = (patch: Partial<Assumptions>) => setScenario((s) => ({ ...s, assumptions: { ...s.assumptions, ...patch } }));

  return (
    <div className="space-y-6">
      <Panel
        title="Threat simulator"
        path="~/quantumshield/simulate --target"
        actions={
          <>
            <ToolbarButton
              onClick={() => setPinned(scenario)}
              icon={<Pin className="h-3.5 w-3.5" />}
              label={pinned ? "Re-pin as scenario A" : "Pin as scenario A"}
            />
            <ToolbarButton
              onClick={() => {
                setScenario(DEFAULT_SCENARIO);
                setPinned(null);
              }}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              label="Reset"
              disabled={isDefault}
            />
          </>
        }
      >
        <LayoutGroup>
          <SectionLabel>Step 1 · Choose the attacker</SectionLabel>
          <div role="radiogroup" aria-label="Attacker" className="grid gap-2 rounded-xl bg-qs-surface-2 p-1.5 ring-1 ring-qs-line sm:grid-cols-2">
            {MODES.map(({ id, title, subtitle, Icon }) => {
              const active = id === mode;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => set({ mode: id })}
                  className="relative flex items-center gap-3 rounded-lg px-4 py-3 text-left"
                >
                  {active ? (
                    <motion.span
                      layoutId="mode-pill"
                      className={`absolute inset-0 rounded-lg ${
                        id === "quantum" ? "bg-qs-lavender-soft ring-1 ring-qs-lavender/40" : "bg-qs-primary-soft ring-1 ring-qs-primary/40"
                      }`}
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    />
                  ) : null}
                  <Icon
                    className={`relative h-5 w-5 ${active ? (id === "quantum" ? "text-qs-lavender-ink" : "text-qs-primary") : "text-qs-muted"}`}
                    aria-hidden
                  />
                  <span className="relative">
                    <span className={`block text-sm font-semibold ${active ? "text-qs-ink" : "text-qs-muted"}`}>{title}</span>
                    <span className={`block text-xs ${active ? "text-qs-muted-strong" : "text-qs-muted"}`}>{subtitle}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-6">
            <SectionLabel>Step 2 · Pick the lock to attack</SectionLabel>
            <div role="radiogroup" aria-label="Target algorithm" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {TARGETS.map((t) => {
                const Icon = TARGET_ICONS[t.id];
                const active = t.id === targetId;
                const v = verdictStyle(t.attacks[mode].verdict);
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set({ targetId: t.id })}
                    className={`group relative rounded-xl border p-3 text-left transition-colors ${
                      active ? "border-qs-primary/60 bg-qs-primary-soft shadow-glow-cyan" : "border-qs-line bg-qs-surface-2 hover:border-qs-line-strong"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`h-4 w-4 ${active ? "text-qs-primary" : "text-qs-muted"}`} aria-hidden />
                      <span className={`font-mono text-[10px] tracking-widest ${v.text}`}>{v.label}</span>
                    </div>
                    <p className="mt-2 font-mono text-sm font-semibold text-qs-ink">{t.name}</p>
                    <p className={`mt-0.5 line-clamp-1 text-[11px] ${active ? "text-qs-muted-strong" : "text-qs-muted"}`}>{t.family}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </LayoutGroup>

        <AssumptionsPanel assumptions={assumptions} onChange={setAssumption} />

        {/* Result */}
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${mode}-${target.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className={`relative overflow-hidden rounded-xl border border-qs-line bg-qs-surface-2 p-5 ring-1 ${style.ring}`}
              aria-live="polite"
            >
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="h-1/3 w-full animate-scan bg-gradient-to-b from-transparent via-white/[0.03] to-transparent" />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="hud-label">Estimated time to break</p>
                  <p className={`mt-2 font-mono text-3xl font-semibold sm:text-4xl ${style.text}`}>{attack.label}</p>
                </div>
                {attack.verdict === "broken" ? (
                  <ShieldAlert className="h-8 w-8 shrink-0 text-rose-300" aria-hidden />
                ) : (
                  <ShieldCheck className="h-8 w-8 shrink-0 text-qs-teal-ink" aria-hidden />
                )}
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-2">
                <span className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.12em] ${conf.className}`}>
                  {conf.text}
                </span>
                <span className="text-xs text-qs-muted">{conf.help}</span>
              </p>
              <div className="mt-5 space-y-3 text-sm">
                <Row term="Attack">{attack.algorithm}</Row>
                <Row term="Effective security">
                  <span className={`font-mono ${style.text}`}>
                    {attack.securityBits === 0 ? "0 bits (polynomial-time break)" : `≈ ${attack.securityBits} bits`}
                  </span>
                </Row>
                <Row term="How this number is calculated">{attack.basis}</Row>
                <Row term="Resources">{attack.resources}</Row>
              </div>
              <div className="mt-4 border-t border-qs-line pt-4 text-sm text-qs-ink">
                <p className="hud-label mb-1">Why</p>
                <p>{attack.detail}</p>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="space-y-4">
            <AttackTimeline target={target} mode={mode} assumptions={assumptions} />
            <div className="grid gap-3 rounded-xl border border-qs-line bg-qs-surface-2 p-4 text-sm sm:grid-cols-2">
              <Row term="Hard problem">{target.hardProblem}</Row>
              <Row term="Standard">{target.standard}</Row>
              <div className="sm:col-span-2">
                <Row term="Where it protects you">{target.usedFor}</Row>
              </div>
            </div>
            <p className="font-mono text-[11px] leading-relaxed text-qs-muted">
              Limitations: wall-clock times are illustrative conversions of published work factors. Real attacks also depend on
              memory, parallelism and engineering. Shor times describe hypothetical machines that do not exist today.
            </p>
          </div>
        </div>
      </Panel>

      <AnimatePresence>
        {pinned ? (
          <motion.div key="compare" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
            <ComparePanel a={pinned} b={scenario} onClear={() => setPinned(null)} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function AssumptionsPanel({ assumptions, onChange }: { assumptions: Assumptions; onChange: (p: Partial<Assumptions>) => void }) {
  const [open, setOpen] = useState(false);
  const sliderId = useId();
  const changed = JSON.stringify(assumptions) !== JSON.stringify(DEFAULT_ASSUMPTIONS);
  return (
    <div className="mt-6 rounded-xl border border-qs-line bg-qs-surface-2/60">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={`${sliderId}-body`}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-qs-ink"
      >
        <SlidersHorizontal className="h-4 w-4 text-qs-primary" aria-hidden />
        Step 3 · Change assumptions
        {changed ? <span className="rounded bg-qs-primary-soft px-1.5 font-mono text-[10px] text-qs-primary">modified</span> : null}
        <span className="ml-auto font-mono text-[11px] font-normal text-qs-muted">{open ? "hide" : "show"}</span>
      </button>
      {open ? (
        <div id={`${sliderId}-body`} className="grid gap-5 border-t border-qs-line px-4 py-4 md:grid-cols-2">
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={sliderId} className="text-sm text-qs-ink">
                Attacker speed
              </label>
              <span className="font-mono text-sm text-qs-primary">10{superscript(assumptions.log10OpsPerSecond)} ops/s</span>
            </div>
            <input
              id={sliderId}
              type="range"
              className="qs-range mt-3"
              min={15}
              max={21}
              step={1}
              value={assumptions.log10OpsPerSecond}
              aria-valuetext={`10 to the ${assumptions.log10OpsPerSecond} operations per second, ${SPEED_NAMES[assumptions.log10OpsPerSecond]}`}
              onChange={(e) => onChange({ log10OpsPerSecond: Number(e.target.value) })}
            />
            <p className="mt-2 text-xs text-qs-muted">
              {SPEED_NAMES[assumptions.log10OpsPerSecond]}. Applies to classical, Grover and lattice attacks. Each step is 10× faster.
            </p>
          </div>
          <fieldset>
            <legend className="text-sm text-qs-ink">Shor resource estimate (RSA-2048)</legend>
            <div className="mt-2 space-y-2">
              {(Object.keys(SHOR_ESTIMATES) as (keyof typeof SHOR_ESTIMATES)[]).map((key) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                    assumptions.shorEstimate === key ? "border-qs-primary/50 bg-qs-primary-soft" : "border-qs-line hover:border-qs-line-strong"
                  }`}
                >
                  <input
                    type="radio"
                    name="shor-estimate"
                    checked={assumptions.shorEstimate === key}
                    onChange={() => onChange({ shorEstimate: key })}
                    className="mt-1 accent-qs-primary"
                  />
                  <span>
                    <span className="block text-qs-ink">{SHOR_ESTIMATES[key].label}</span>
                    <span className="block text-xs text-qs-muted-strong">{SHOR_ESTIMATES[key].summary}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}
    </div>
  );
}

function scenarioName(s: Scenario) {
  return `${targetOf(s.targetId).name} vs ${s.mode === "quantum" ? "quantum" : "classical"} attacker`;
}

function ComparePanel({ a, b, onClear }: { a: Scenario; b: Scenario; onClear: () => void }) {
  const ra = evaluate(targetOf(a.targetId), a.mode, a.assumptions);
  const rb = evaluate(targetOf(b.targetId), b.mode, b.assumptions);
  const orders = Math.log10(ra.seconds) - Math.log10(rb.seconds);
  const same = JSON.stringify(a) === JSON.stringify(b);
  const verdict = same
    ? "Change any setting above to compare it with scenario A."
    : Math.abs(orders) < 0.5
      ? "Both scenarios take about the same time."
      : `Scenario B breaks about 10${superscript(Math.round(Math.abs(orders)))}× ${orders > 0 ? "faster" : "slower"} than scenario A.`;

  return (
    <Panel
      title="Compare scenarios"
      path="~/quantumshield/simulate --compare"
      actions={<ToolbarButton onClick={onClear} icon={<X className="h-3.5 w-3.5" />} label="Close comparison" />}
    >
      <p className="mb-4 flex items-center gap-2 text-sm text-qs-ink" role="status">
        <GitCompareArrows className="h-4 w-4 text-qs-primary" aria-hidden />
        {verdict}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { tag: "A · pinned", s: a, r: ra },
          { tag: "B · current", s: b, r: rb },
        ].map(({ tag, s, r }) => {
          const v = verdictStyle(r.verdict);
          return (
            <div key={tag} className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
              <p className="hud-label">{tag}</p>
              <p className="mt-1 font-semibold text-qs-ink">{scenarioName(s)}</p>
              <p className="mt-0.5 font-mono text-[11px] text-qs-muted">
                10{superscript(s.assumptions.log10OpsPerSecond)} ops/s · {SHOR_ESTIMATES[s.assumptions.shorEstimate].label}
              </p>
              <p className={`mt-3 font-mono text-2xl font-semibold ${v.text}`}>{r.label}</p>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-qs-bg ring-1 ring-qs-line" aria-hidden>
                <motion.div
                  className={`h-full rounded-full ${v.bg}`}
                  animate={{ width: `${Math.max(logPosition(r.seconds), 1.5)}%` }}
                  transition={{ duration: 0.6 }}
                />
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-qs-muted">
                <Info className="h-3.5 w-3.5" aria-hidden /> {CONFIDENCE_LABEL[r.confidence].text} · {v.label.toLowerCase()}
              </p>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function ToolbarButton({ onClick, icon, label, disabled }: { onClick: () => void; icon: React.ReactNode; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-md border border-qs-line px-2 py-1 font-mono text-[11px] text-qs-ink transition-colors hover:border-qs-primary/50 hover:text-qs-primary disabled:cursor-not-allowed disabled:opacity-50"
    >
      {icon}
      {label}
    </button>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="hud-label">{term}</p>
      <p className="mt-0.5 text-qs-ink">{children}</p>
    </div>
  );
}
