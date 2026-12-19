"use client";

import { motion } from "framer-motion";
import { Cpu, Atom } from "lucide-react";
import {
  LOG_AXIS_MAX,
  TIMELINE_REFERENCES,
  evaluate,
  logPosition,
  superscript,
  verdictStyle,
  type Assumptions,
  type AttackerMode,
  type Target,
} from "@/lib/threats";

interface AttackTimelineProps {
  target: Target;
  mode: AttackerMode;
  assumptions: Assumptions;
}

const ROWS: { mode: AttackerMode; label: string; Icon: typeof Cpu }[] = [
  { mode: "classical", label: "Classical", Icon: Cpu },
  { mode: "quantum", label: "CRQC", Icon: Atom },
];

const AXIS_TICKS = [0, 10, 20, 30, 40, 50, 60];

/** Log-scale time-to-break bars for both attackers, with human-scale reference markers. */
export function AttackTimeline({ target, mode, assumptions }: AttackTimelineProps) {
  const results = { classical: evaluate(target, "classical", assumptions), quantum: evaluate(target, "quantum", assumptions) };
  return (
    <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-qs-muted">Time to break · log scale</p>
        <p className="font-mono text-[11px] text-qs-muted">each gridline = 10¹⁰× longer</p>
      </div>

      <div className="relative">
        {/* Reference markers */}
        <div className="pointer-events-none absolute inset-y-0 left-20 right-0" aria-hidden>
          {TIMELINE_REFERENCES.map((ref, i) => (
            <div
              key={ref.label}
              className="absolute inset-y-0 border-l border-dashed border-qs-line"
              style={{ left: `${logPosition(ref.seconds)}%` }}
            >
              <span
                className={`absolute left-1 hidden whitespace-nowrap font-mono text-[10px] text-qs-muted md:block ${
                  i % 2 === 0 ? "top-0" : "top-3"
                }`}
              >
                {ref.label}
              </span>
            </div>
          ))}
        </div>

        <ul className="space-y-4 pt-8 md:pt-9">
          {ROWS.map(({ mode: rowMode, label, Icon }) => {
            const attack = results[rowMode];
            const style = verdictStyle(attack.verdict);
            const active = rowMode === mode;
            return (
              <li key={rowMode} className="flex items-center gap-3">
                <span
                  className={`flex w-[4.25rem] shrink-0 items-center gap-1.5 font-mono text-xs ${
                    active ? "text-qs-ink" : "text-qs-muted"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {label}
                </span>
                <div className="relative h-7 flex-1 overflow-hidden rounded-md bg-qs-bg ring-1 ring-qs-line">
                  <motion.div
                    key={`${target.id}-${rowMode}`}
                    className={`h-full rounded-md ${style.bg} ${active ? "opacity-90" : "opacity-30"}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(logPosition(attack.seconds), 1.5)}%` }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <span
                    className={`absolute inset-y-0 right-2 flex items-center font-mono text-[11px] ${
                      active ? "text-qs-ink" : "text-qs-muted"
                    }`}
                  >
                    {attack.label}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="relative ml-20 mt-2 h-4" aria-hidden>
          {AXIS_TICKS.map((t) => (
            <span
              key={t}
              className="absolute -translate-x-1/2 font-mono text-[10px] text-qs-muted"
              style={{ left: `${(t / LOG_AXIS_MAX) * 100}%` }}
            >
              {t === 0 ? "1s" : `10${superscript(t)}s`}
            </span>
          ))}
        </div>
      </div>
      <p className="sr-only">
        Classical attack: {results.classical.label}. Quantum attack: {results.quantum.label}.
      </p>
    </div>
  );
}
