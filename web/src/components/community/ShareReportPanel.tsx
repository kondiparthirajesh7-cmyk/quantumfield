"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, Copy, Link2, Loader2, X } from "lucide-react";
import type { RiskReport } from "@/lib/api";
import { shareReport } from "@/lib/community";

type State =
  | { step: "confirm" }
  | { step: "saving" }
  | { step: "done"; url: string; copied: boolean }
  | { step: "error"; message: string };

interface Props {
  report: RiskReport;
  sourceName: string;
  onClose: () => void;
}

/** Two-step "make a public link" flow: an explicit warning first, because there is no login to protect it. */
export function ShareReportPanel({ report, sourceName, onClose }: Props) {
  const [state, setState] = useState<State>({ step: "confirm" });

  const create = async () => {
    setState({ step: "saving" });
    try {
      const id = await shareReport(report, sourceName);
      const url = `${window.location.origin}/dashboard?report=${id}`;
      setState({ step: "done", url, copied: false });
    } catch (err) {
      setState({ step: "error", message: err instanceof Error ? err.message : "Could not share the report." });
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setState({ step: "done", url, copied: true });
    } catch {
      // Clipboard blocked: the link is still visible and selectable.
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: "auto" }}
        exit={{ opacity: 0, height: 0 }}
        className="mb-4 overflow-hidden"
      >
        <div className="relative rounded-xl border border-qs-primary/30 bg-qs-primary-soft p-4 text-sm">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sharing panel"
            className="absolute right-3 top-3 text-qs-muted-strong hover:text-qs-ink"
          >
            <X className="h-4 w-4" />
          </button>

          {state.step === "confirm" || state.step === "saving" ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-qs-ink">
                <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden /> Create a public link to this report?
              </p>
              <p className="mt-2 max-w-2xl text-qs-ink">
                Anyone who has the link can open it, with no login. It includes every application name, algorithm and
                owner team in this inventory. Don&apos;t share a real organisation&apos;s confidential inventory this way.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={create}
                  disabled={state.step === "saving"}
                  className="inline-flex items-center gap-2 rounded-lg bg-qs-primary px-3.5 py-2 font-semibold text-qs-on-primary hover:bg-qs-primary-hover disabled:opacity-60"
                >
                  {state.step === "saving" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  Create public link
                </button>
                <button type="button" onClick={onClose} className="rounded-lg border border-qs-line px-3.5 py-2 text-qs-ink hover:border-qs-line">
                  Cancel
                </button>
              </div>
            </>
          ) : null}

          {state.step === "done" ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-qs-teal-ink">
                <Check className="h-4 w-4" aria-hidden /> Link created
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  readOnly
                  value={state.url}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Shareable report link"
                  className="min-w-0 flex-1 rounded-lg border border-qs-line bg-qs-surface-2 px-3 py-2 font-mono text-xs text-qs-ink"
                />
                <button
                  type="button"
                  onClick={() => copy(state.url)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-qs-line px-3 py-2 text-qs-ink hover:border-qs-primary/50"
                >
                  {state.copied ? <Check className="h-4 w-4 text-qs-teal-ink" /> : <Copy className="h-4 w-4" />}
                  {state.copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-2 text-xs text-qs-muted-strong">This snapshot won&apos;t change if you upload a new file later.</p>
            </>
          ) : null}

          {state.step === "error" ? (
            <>
              <p role="alert" className="text-rose-300">{state.message}</p>
              <button type="button" onClick={() => setState({ step: "confirm" })} className="mt-2 text-xs text-qs-primary hover:text-qs-primary">
                Try again
              </button>
            </>
          ) : null}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
