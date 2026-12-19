"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShieldAlert, ShieldCheck, ShieldHalf } from "lucide-react";
import { NETWORK_NODES, type NetworkNode } from "@/lib/networkNodes";

const RADIUS = 38; // node orbit, % of the square
const CORE = 13; // where streams meet the core, % from centre

const position = (i: number) => {
  const angle = ((-90 + (360 / NETWORK_NODES.length) * i) * Math.PI) / 180;
  return { x: 50 + RADIUS * Math.cos(angle), y: 50 + RADIUS * Math.sin(angle), angle };
};

/**
 * Homepage hero visual: a cryptographic core networked to six everyday systems.
 * - Hover / focus a node: its connection lights up. Select it: a short explanation appears.
 * - "Today" vs "Post-quantum" switch re-colours the whole network.
 * - Pointer parallax for fine pointers only; streams and parallax stop under reduced motion (globals.css).
 * The core's electron shells keep spinning by product decision (see globals.css .atom-shell).
 */
export function QuantumNetwork() {
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pqc, setPqc] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  // Pointer parallax: write two CSS variables, at most once per frame.
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !stage.current) return;
    const rect = stage.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const py = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      stage.current?.style.setProperty("--px", px.toFixed(3));
      stage.current?.style.setProperty("--py", py.toFixed(3));
    });
  }, []);
  const onPointerLeave = useCallback(() => {
    cancelAnimationFrame(frame.current);
    stage.current?.style.setProperty("--px", "0");
    stage.current?.style.setProperty("--py", "0");
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const active = hovered ?? selected;
  const node = NETWORK_NODES.find((n) => n.id === selected) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="hud-label">Interactive model · select a system</p>
        <button
          type="button"
          role="switch"
          aria-checked={pqc}
          onClick={() => setPqc((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full border border-qs-line-strong bg-qs-surface/80 py-1 pl-3 pr-1 font-mono text-[11px] text-qs-ink transition-colors hover:border-qs-primary/60"
        >
          {pqc ? "Post-quantum" : "Today's crypto"}
          <span className={`relative h-5 w-9 rounded-full transition-colors ${pqc ? "bg-qs-teal" : "bg-rose-500/70"}`}>
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-[left] duration-200 ${pqc ? "left-[18px]" : "left-0.5"}`}
            />
          </span>
          <span className="sr-only">Show post-quantum protection</span>
        </button>
      </div>

      <div
        ref={stage}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        className="qn-stage relative mx-auto aspect-square w-full max-w-[460px]"
      >
        {/* Layer 1: radar rings, cross-hairs, data streams (SVG). */}
        <svg viewBox="0 0 100 100" className="qn-parallax-far absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <radialGradient id="qn-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={pqc ? "#2DD4BF" : "#22D3EE"} stopOpacity="0.22" />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="30" fill="url(#qn-glow)" />
          {[18, 28, 38, 47].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#94A3B8" strokeOpacity="0.09" strokeWidth="0.25" />
          ))}
          <path d="M50 2V98M2 50H98" stroke="#94A3B8" strokeOpacity="0.06" strokeWidth="0.25" />
          {NETWORK_NODES.map((n, i) => {
            const p = position(i);
            const x1 = 50 + CORE * Math.cos(p.angle);
            const y1 = 50 + CORE * Math.sin(p.angle);
            const lit = active === n.id;
            const colour = pqc ? "#2DD4BF" : n.exposure === "harvest" ? "#22D3EE" : "#A78BFA";
            return (
              <g key={n.id}>
                <line x1={p.x} y1={p.y} x2={x1} y2={y1} stroke={colour} strokeOpacity={lit ? 0.55 : 0.16} strokeWidth={lit ? 0.6 : 0.35} />
                <line
                  className="qn-stream"
                  x1={p.x}
                  y1={p.y}
                  x2={x1}
                  y2={y1}
                  stroke={colour}
                  strokeOpacity={lit ? 1 : 0.55}
                  strokeWidth={lit ? 0.9 : 0.6}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </svg>

        {/* Layer 2: the cryptographic core (shield + spinning electron shells). */}
        <div className="qn-parallax-mid pointer-events-none absolute inset-0" aria-hidden>
          {[
            { size: "34%", speed: "7s", count: 2, reverse: false },
            { size: "48%", speed: "15s", count: 3, reverse: true },
          ].map((shell) => (
            <div
              key={shell.size}
              className={`atom-shell absolute left-1/2 top-1/2 rounded-full border border-dashed ${
                pqc ? "border-qs-teal/30" : "border-qs-primary/25"
              } ${shell.reverse ? "atom-shell-reverse" : ""}`}
              style={{ width: shell.size, height: shell.size, translate: "-50% -50%", ["--atom-speed" as string]: shell.speed }}
            >
              {Array.from({ length: shell.count }, (_, i) => (
                // A full-size wrapper rotated to the electron's angle; the dot sits on its top edge.
                <span key={i} className="absolute inset-0" style={{ rotate: `${(360 / shell.count) * i}deg` }}>
                  <span
                    className="absolute left-1/2 top-0 h-3 w-3 rounded-full"
                    style={{
                      translate: "-50% -50%",
                      background: pqc ? "#2DD4BF" : "#22D3EE",
                      boxShadow: `0 0 10px ${pqc ? "rgba(45,212,191,0.8)" : "rgba(34,211,238,0.8)"}`,
                    }}
                  />
                </span>
              ))}
            </div>
          ))}
          <div
            className={`atom-nucleus absolute left-1/2 top-1/2 grid h-[19%] w-[19%] place-items-center rounded-2xl border bg-qs-bg/90 transition-colors duration-500 ${
              pqc
                ? "border-qs-teal/60 text-qs-teal shadow-[0_0_40px_-6px_rgba(45,212,191,0.7)]"
                : "border-qs-primary/60 text-qs-primary shadow-[0_0_40px_-6px_rgba(34,211,238,0.7)]"
            }`}
            style={{ translate: "-50% -50%" }}
          >
            <ShieldHalf className="h-1/2 w-1/2" strokeWidth={1.5} />
          </div>
        </div>

        {/* Layer 3: the six systems, as real buttons. */}
        <ul className="qn-parallax-near absolute inset-0">
          {NETWORK_NODES.map((n, i) => {
            const p = position(i);
            const isSel = selected === n.id;
            const isLit = active === n.id;
            const tone = pqc ? "teal" : n.exposure === "harvest" ? "cyan" : "violet";
            return (
              <li key={n.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                <button
                  type="button"
                  aria-pressed={isSel}
                  onClick={() => setSelected((s) => (s === n.id ? null : n.id))}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered(null)}
                  className="group flex flex-col items-center gap-1.5 rounded-xl p-1 outline-offset-2"
                >
                  <span
                    className={`relative grid h-11 w-11 place-items-center rounded-xl border bg-qs-surface transition-all duration-200 sm:h-12 sm:w-12 ${
                      isSel || isLit ? "scale-110" : ""
                    } ${
                      tone === "teal"
                        ? `border-qs-teal/50 text-qs-teal ${isLit ? "shadow-[0_0_24px_-4px_rgba(45,212,191,0.8)]" : ""}`
                        : tone === "cyan"
                          ? `border-qs-primary/50 text-qs-primary ${isLit ? "shadow-[0_0_24px_-4px_rgba(34,211,238,0.8)]" : ""}`
                          : `border-qs-lavender/50 text-qs-lavender ${isLit ? "shadow-[0_0_24px_-4px_rgba(167,139,250,0.8)]" : ""}`
                    } ${isSel ? "ring-2 ring-qs-ink/80 ring-offset-2 ring-offset-qs-bg" : ""}`}
                  >
                    <n.Icon className="h-5 w-5" aria-hidden />
                    <span
                      className={`absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-qs-bg ${pqc ? "bg-qs-teal" : "bg-rose-400"}`}
                      aria-hidden
                    />
                  </span>
                  <span className="hidden whitespace-nowrap rounded-md bg-qs-bg/80 px-1.5 font-mono text-[10.5px] text-qs-muted group-hover:text-qs-ink sm:block">
                    {n.label}
                  </span>
                  <span className="sr-only sm:hidden">{n.label}</span>
                  <span className="sr-only">{pqc ? ", post-quantum protected" : ", quantum-vulnerable today"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="min-h-[164px]" aria-live="polite">
        <AnimatePresence mode="wait">
          {node ? (
            <NodeDetail key={`${node.id}-${pqc}`} node={node} pqc={pqc} />
          ) : (
            <motion.p
              key="hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-dashed border-qs-line-strong p-4 text-sm text-qs-muted"
            >
              Select a system to see what protects it today, what a quantum computer would do to it, and the post-quantum fix.
              <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-qs-primary" aria-hidden /> data could be harvested</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-qs-lavender" aria-hidden /> signatures could be forged</span>
              </span>
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function NodeDetail({ node, pqc }: { node: NetworkNode; pqc: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2 }}
      className="surface rounded-xl p-4"
    >
      <p className="flex items-center gap-2 font-semibold text-qs-ink">
        {pqc ? <ShieldCheck className="h-4 w-4 text-qs-teal" aria-hidden /> : <ShieldAlert className="h-4 w-4 text-rose-300" aria-hidden />}
        {node.label}
        <span className={`ml-auto font-mono text-[10.5px] uppercase tracking-[0.12em] ${pqc ? "text-qs-teal-ink" : "text-rose-300"}`}>
          {pqc ? "post-quantum" : node.exposure === "harvest" ? "harvest risk" : "forgery risk"}
        </span>
      </p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="hud-label">{pqc ? "Post-quantum fix" : "Protected today by"}</dt>
          <dd className="mt-0.5 text-qs-ink">{pqc ? node.fix : node.today}</dd>
        </div>
        <div>
          <dt className="hud-label">{pqc ? "Why it works" : "Quantum risk"}</dt>
          <dd className="mt-0.5 text-qs-ink">
            {pqc
              ? "Lattice- and hash-based schemes have no hidden period for Shor's algorithm to find."
              : node.risk}
          </dd>
        </div>
      </dl>
      <Link href={node.learnHref} className="mt-3 inline-flex items-center gap-1 rounded-md text-sm font-semibold text-qs-primary hover:text-qs-primary-hover">
        {node.learnLabel} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </motion.div>
  );
}
