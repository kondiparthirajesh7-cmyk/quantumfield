"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play, RefreshCw, Shuffle, Sigma } from "lucide-react";
import {
  DEMO_MODULI,
  REGISTER_SIZE,
  coprimeBases,
  evaluateBase,
  findPeriod,
  modularSequence,
  periodFromPeak,
  qftDistribution,
  trialDivisionSteps,
  type DemoModulus,
} from "@/lib/shor";

const VISIBLE_CELLS = 32;
// Light pastels: each value gets a distinct hue, and navy numbers stay above 7:1 contrast on all of them.
const VALUE_COLORS = [
  "bg-blue-400/30", "bg-teal-400/30", "bg-violet-400/30", "bg-amber-400/30", "bg-sky-400/30", "bg-rose-400/30",
  "bg-lime-400/30", "bg-indigo-400/30", "bg-emerald-400/30", "bg-orange-400/30", "bg-fuchsia-400/30", "bg-cyan-400/30",
];

const STAGES = [
  {
    title: "Superposition",
    caption: (q: number) =>
      `Hadamard gates put the ${Math.log2(q)}-qubit input register into an equal superposition of all ${q} values of x at once.`,
  },
  {
    title: "Modular exponentiation",
    caption: () =>
      "One reversible circuit computes f(x) = aˣ mod N for every x simultaneously, entangling the two registers. The colours repeat with a hidden period r.",
  },
  {
    title: "Measure output",
    caption: () =>
      "Measuring f(x) picks one value. The input register collapses to the x's that produced it, which are spaced exactly r apart.",
  },
  {
    title: "Quantum Fourier transform",
    caption: () =>
      "The QFT turns that spacing into interference. Probability piles up at multiples of Q/r and cancels everywhere else.",
  },
  {
    title: "Classical post-processing",
    caption: () =>
      "A continued-fraction expansion of the measured peak k/Q reveals r. Then gcd(a^(r/2) ± 1, N) gives the prime factors.",
  },
] as const;

function samplePeak(dist: number[]): number {
  let roll = Math.random();
  for (let k = 0; k < dist.length; k++) {
    roll -= dist[k] ?? 0;
    if (roll <= 0) return k;
  }
  return dist.length - 1;
}

function strongestNonZeroPeak(dist: number[]): number {
  let best = 1;
  for (let k = 1; k < dist.length; k++) if ((dist[k] ?? 0) > (dist[best] ?? 0)) best = k;
  return best;
}

export function PeriodFindingExplainer() {
  const [n, setN] = useState<DemoModulus>(15);
  const [a, setA] = useState<number>(7);
  const [measured, setMeasured] = useState<number>(1); // f(0) = 1 is always a valid outcome
  const [sampled, setSampled] = useState<{ key: string; k: number } | null>(null);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);

  const bases = useMemo(() => coprimeBases(n), [n]);
  const sequence = useMemo(() => modularSequence(a, n), [a, n]);
  const period = useMemo(() => findPeriod(a, n), [a, n]);
  const distinctValues = useMemo(() => Array.from(new Set(sequence.slice(0, period))), [sequence, period]);
  const distribution = useMemo(() => qftDistribution(sequence, measured), [sequence, measured]);

  // A sampled peak only applies to the exact circuit it was sampled from.
  const circuitKey = `${a}-${n}-${measured}`;
  const peak = sampled?.key === circuitKey ? sampled.k : strongestNonZeroPeak(distribution);
  const recovered = periodFromPeak(peak, REGISTER_SIZE, a, n);
  const quality = evaluateBase(a, n, period);
  const classical = trialDivisionSteps(n);
  const maxProb = Math.max(...distribution, Number.EPSILON);

  // N, a and the measured value change together so no render ever sees an invalid combination.
  const selectModulus = (next: DemoModulus) => {
    const nextBases = coprimeBases(next);
    setN(next);
    setA(nextBases.includes(a) ? a : (nextBases[0] ?? 2));
    setMeasured(1);
    setStage(0);
  };
  const selectBase = (next: number) => {
    setA(next);
    setMeasured(1);
    setStage(0);
  };

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStage((s) => {
        if (s >= STAGES.length - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, 2600);
    return () => window.clearInterval(id);
  }, [playing]);

  const colorFor = (value: number) => VALUE_COLORS[distinctValues.indexOf(value) % VALUE_COLORS.length] ?? "bg-qs-primary";
  const remeasure = () => {
    const values = distinctValues.filter((v) => v !== measured);
    const next = values[Math.floor(Math.random() * values.length)];
    if (next !== undefined) setMeasured(next);
  };
  const resample = () => setSampled({ key: circuitKey, k: samplePeak(distribution) });

  const current = STAGES[stage] ?? STAGES[0];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      {/* Classical side */}
      <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-qs-muted">Classical · trial division</p>
        <div className="mb-3 flex flex-wrap gap-1.5" aria-label={`Trying divisors of ${n}`}>
          {Array.from({ length: classical.steps }, (_, i) => i + 2).map((d) => {
            const hit = d === classical.divisor;
            return (
              <motion.span
                key={`${n}-${d}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: (d - 2) * 0.12 }}
                className={`rounded px-2 py-1 font-mono text-xs ring-1 ${
                  hit ? "bg-qs-teal-soft text-qs-teal-ink ring-qs-teal/30" : "bg-qs-bg text-qs-muted ring-qs-line line-through"
                }`}
              >
                {n}÷{d}
              </motion.span>
            );
          })}
        </div>
        <p className="text-sm text-qs-ink">
          Found <span className="font-mono text-qs-teal-ink">{classical.divisor}</span> after{" "}
          <span className="font-mono">{classical.steps}</span> tries. The work grows with the size of N.
        </p>
        <div className="mt-4 space-y-2 rounded-lg bg-qs-bg p-3 font-mono text-xs leading-relaxed text-qs-muted">
          <p>
            <span className="text-qs-muted">RSA-2048:</span> √N ≈ 10³⁰⁸ candidates
          </p>
          <p>
            <span className="text-qs-muted">best classical (GNFS):</span> ≈ 2¹¹² ops → ~165 million years
          </p>
          <p>
            <span className="text-qs-primary">Shor:</span> polynomial, ≈ n³ gates for n-bit N → hours on a CRQC
          </p>
        </div>
      </div>

      {/* Quantum side */}
      <div className="rounded-xl border border-qs-primary/30 bg-qs-surface-2 p-4 ">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-qs-muted">N</span>
            <select
              value={n}
              onChange={(e) => selectModulus(Number(e.target.value) as DemoModulus)}
              className="rounded-md border border-qs-line bg-qs-bg px-2 py-1.5 font-mono text-sm text-qs-ink"
            >
              {DEMO_MODULI.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-qs-muted">base a</span>
            <select
              value={a}
              onChange={(e) => selectBase(Number(e.target.value))}
              className="rounded-md border border-qs-line bg-qs-bg px-2 py-1.5 font-mono text-sm text-qs-ink"
            >
              {bases.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <div className="ml-auto flex items-center gap-1.5">
            <IconButton label="Previous stage" onClick={() => setStage((s) => Math.max(0, s - 1))} disabled={stage === 0}>
              <ChevronLeft className="h-4 w-4" />
            </IconButton>
            <IconButton
              label={playing ? "Pause walkthrough" : "Play walkthrough"}
              onClick={() => {
                if (!playing && stage === STAGES.length - 1) setStage(0);
                setPlaying((p) => !p);
              }}
              accent
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </IconButton>
            <IconButton
              label="Next stage"
              onClick={() => setStage((s) => Math.min(STAGES.length - 1, s + 1))}
              disabled={stage === STAGES.length - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </IconButton>
          </div>
        </div>

        <ol className="mb-4 grid grid-cols-5 gap-1" aria-label="Shor's algorithm stages">
          {STAGES.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => setStage(i)}
                aria-current={i === stage ? "step" : undefined}
                className="group w-full text-left"
              >
                <span
                  className={`block h-1 rounded-full transition-colors ${
                    i <= stage ? "bg-qs-primary" : "bg-qs-line group-hover:bg-slate-600"
                  }`}
                />
                <span
                  className={`mt-1.5 hidden text-[10px] font-semibold uppercase tracking-[0.12em] sm:block ${
                    i === stage ? "text-qs-primary" : "text-qs-muted"
                  }`}
                >
                  {i + 1}. {s.title}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait">
          <motion.div
            key={stage}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <h4 className="font-mono text-sm text-qs-primary sm:hidden">
              {stage + 1}. {current.title}
            </h4>
            <p className="mb-4 min-h-[3rem] text-sm text-qs-ink">{current.caption(REGISTER_SIZE)}</p>

            {stage <= 2 ? (
              <div>
                <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-[repeat(16,minmax(0,1fr))]">
                  {sequence.slice(0, VISIBLE_CELLS).map((value, x) => {
                    const collapsed = stage === 2 && value !== measured;
                    return (
                      <motion.div
                        key={`${a}-${n}-${x}`}
                        layout
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: collapsed ? 0.15 : 1 }}
                        transition={{ delay: x * 0.015, duration: 0.3 }}
                        className={`relative flex aspect-square flex-col items-center justify-center rounded-md ring-1 ring-white/5 ${
                          stage === 0 ? "bg-qs-primary-soft" : colorFor(value)
                        }`}
                        title={`x = ${x}, f(x) = ${value}`}
                      >
                        <span className={`font-mono text-[9px] ${stage === 0 ? "text-qs-primary-hover" : "text-qs-ink/80"}`}>
                          {x}
                        </span>
                        {stage > 0 ? (
                          <span className="font-mono text-[11px] font-semibold leading-none text-qs-ink">{value}</span>
                        ) : (
                          <span className="font-mono text-[10px] text-qs-primary">ψ</span>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-qs-muted">
                  <span>
                    showing x = 0…{VISIBLE_CELLS - 1} of {REGISTER_SIZE}
                    {stage >= 1 ? ` · f(x) = ${a}ˣ mod ${n}` : " · amplitude 1/√" + REGISTER_SIZE + " each"}
                  </span>
                  {stage === 2 ? (
                    <button
                      type="button"
                      onClick={remeasure}
                      className="inline-flex items-center gap-1.5 rounded-md border border-qs-line px-2 py-1 text-qs-ink hover:border-qs-primary/50 hover:text-qs-primary"
                    >
                      <Shuffle className="h-3.5 w-3.5" /> measured f(x) = {measured} · re-measure
                    </button>
                  ) : null}
                </div>
                {stage === 2 ? (
                  <p className="mt-2 font-mono text-xs text-qs-teal-ink">
                    surviving x are {period} apart → hidden period r = {period}
                  </p>
                ) : null}
              </div>
            ) : null}

            {stage === 3 ? (
              <div>
                <div
                  className="flex h-40 items-end gap-px rounded-lg bg-qs-bg p-2"
                  role="img"
                  aria-label={`QFT output with peaks spaced ${(REGISTER_SIZE / period).toFixed(1)} apart`}
                >
                  {distribution.map((p, k) => (
                    <motion.div
                      key={`${a}-${n}-${measured}-${k}`}
                      initial={{ height: 0 }}
                      animate={{ height: `${Math.max((p / maxProb) * 100, 0.5)}%` }}
                      transition={{ duration: 0.6, delay: k * 0.003 }}
                      className={`flex-1 rounded-t-sm ${k === peak ? "bg-qs-teal" : p / maxProb > 0.2 ? "bg-qs-primary" : "bg-slate-600"}`}
                    />
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-qs-muted">
                  <span>
                    k = 0…{REGISTER_SIZE - 1} · peaks every Q/r = {REGISTER_SIZE}/{period} ≈ {(REGISTER_SIZE / period).toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={resample}
                    className="inline-flex items-center gap-1.5 rounded-md border border-qs-line px-2 py-1 text-qs-ink hover:border-qs-teal/50 hover:text-qs-teal-ink"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> measured k = {peak} · sample again
                  </button>
                </div>
              </div>
            ) : null}

            {stage === 4 ? (
              <div className="space-y-2 rounded-lg bg-qs-bg p-4 font-mono text-sm">
                <Line label="measured peak">
                  k / Q = {peak} / {REGISTER_SIZE}
                </Line>
                <Line label="continued fractions">
                  {recovered ? (
                    <>
                      r = <span className="text-qs-primary">{recovered}</span>
                      <span className="text-qs-muted"> (check: {a}^{recovered} mod {n} = 1)</span>
                    </>
                  ) : (
                    <span className="text-amber-300">k = {peak} carries no period information. Sample again.</span>
                  )}
                </Line>
                {recovered ? (
                  quality.ok ? (
                    <>
                      <Line label="a^(r/2) mod N">
                        {a}^{period / 2} mod {n} = {quality.half}
                      </Line>
                      <Line label="gcd(±1, N)">
                        gcd({quality.half - 1}, {n}) = {quality.gcdMinus} · gcd({quality.half + 1}, {n}) ={" "}
                        {quality.gcdPlus}
                      </Line>
                      <motion.p
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="mt-3 flex items-center gap-2 rounded-md bg-qs-teal-soft px-3 py-2 text-qs-teal-ink ring-1 ring-qs-teal/30"
                      >
                        <Sigma className="h-4 w-4" />
                        {n} = {quality.factors[0]} × {quality.factors[1]}: private key recovered
                      </motion.p>
                    </>
                  ) : (
                    <p className="mt-2 rounded-md bg-amber-400/10 px-3 py-2 text-amber-300 ring-1 ring-amber-400/30">
                      {quality.reason}
                    </p>
                  )
                ) : null}
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <p className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <span className="w-44 shrink-0 text-xs uppercase tracking-wider text-qs-muted">{label}</span>
      <span className="text-qs-ink">{children}</span>
    </p>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  accent,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  accent?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`grid h-8 w-8 place-items-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        accent
          ? "border-qs-primary/50 bg-qs-primary-soft text-qs-primary hover:bg-qs-primary-soft"
          : "border-qs-line text-qs-ink hover:border-qs-line"
      }`}
    >
      {children}
    </button>
  );
}
