"use client";

import { motion } from "framer-motion";
import { CheckCircle2, KeyRound, Lock, ShieldX, Sparkles, Unlock, Waypoints } from "lucide-react";

const NODES = [
  { label: "ML-KEM-768 key pair", detail: "Alice", Icon: KeyRound },
  { label: "Encapsulate", detail: "shared secret", Icon: Waypoints },
  { label: "HKDF-SHA256", detail: "AES key", Icon: Sparkles },
  { label: "AES-256-GCM", detail: "seal message", Icon: Lock },
  { label: "Decapsulate", detail: "verify & open", Icon: Unlock },
] as const;

export type PipelineState = "idle" | "keys" | "sealed" | "verified" | "rejected";

/** How far the real lab state has travelled through the pipeline. */
const REACHED: Record<PipelineState, number> = { idle: -1, keys: 0, sealed: 3, verified: 4, rejected: 4 };

const pos = (i: number) => (i / (NODES.length - 1)) * 100;

/**
 * Data-flow strip above the lab. Driven only by the lab's real results (no simulated progress):
 * nodes light up as each step completes, and a packet travels to the furthest stage reached.
 */
export function LabPipeline({ state, busy }: { state: PipelineState; busy: boolean }) {
  const reached = REACHED[state];
  const failed = state === "rejected";
  return (
    <div className="surface rounded-2xl px-4 py-5 sm:px-6" aria-label="Encryption pipeline">
      <p className="hud-label mb-4">
        Data flow ·{" "}
        <span className={failed ? "text-rose-300" : state === "verified" ? "text-qs-teal-ink" : "text-qs-primary"}>
          {state === "idle"
            ? "waiting for keys"
            : state === "keys"
              ? "keys ready"
              : state === "sealed"
                ? "message sealed and sent"
                : state === "verified"
                  ? "round trip verified"
                  : "attack detected, message refused"}
        </span>
        {busy ? <span className="ml-2 animate-pulse text-qs-muted">working…</span> : null}
      </p>
      <div className="relative mx-8 sm:mx-12">
        <div className="absolute inset-x-0 top-5 h-0.5 bg-qs-line-strong" aria-hidden />
        <motion.div
          className={`absolute left-0 top-5 h-0.5 ${failed ? "bg-rose-400" : "bg-qs-primary"}`}
          initial={false}
          animate={{ width: `${Math.max(0, pos(reached))}%` }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden
        />
        {reached >= 0 ? (
          <motion.span
            key={state}
            className={`absolute top-5 z-10 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-md ${
              failed ? "bg-rose-500 text-white" : state === "verified" ? "bg-qs-teal text-qs-on-primary" : "bg-qs-primary text-qs-on-primary"
            } shadow-glow-cyan`}
            initial={{ left: `${pos(state === "sealed" ? 0 : Math.max(0, reached - 1))}%` }}
            animate={{ left: `${pos(reached)}%` }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden
          >
            {failed ? <ShieldX className="h-3.5 w-3.5" /> : state === "verified" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          </motion.span>
        ) : null}
        <ol className="relative flex justify-between">
          {NODES.map((n, i) => {
            const lit = i <= reached;
            const bad = failed && i === NODES.length - 1;
            return (
              <li key={n.label} className="flex w-0 flex-col items-center">
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border bg-qs-surface transition-colors duration-500 ${
                    bad ? "border-rose-400 text-rose-300" : lit ? "border-qs-primary text-qs-primary" : "border-qs-line-strong text-qs-muted"
                  }`}
                >
                  <n.Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className={`mt-2 w-16 text-center text-[10px] font-semibold leading-tight sm:w-24 sm:text-[11px] ${lit ? "text-qs-ink" : "text-qs-muted"}`}>{n.label}</span>
                <span className="hidden w-24 text-center font-mono text-[10px] text-qs-muted sm:block">{n.detail}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
