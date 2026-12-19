"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, CalendarClock, Crosshair, ListChecks, Target, X } from "lucide-react";
import type { AssetRisk } from "@/lib/api";
import { PRIORITY_STYLE, SEVERITY_STYLE, threatBadge } from "@/lib/riskUi";

interface ActionDrawerProps {
  asset: AssetRisk | null;
  onClose: () => void;
}

export function ActionDrawer({ asset, onClose }: ActionDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const open = asset !== null;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Keyed on open/closed only: a re-score hands us a new `asset` object and must not move focus.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      // Focus trap: keep Tab / Shift+Tab inside the dialog.
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"]), summary',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open]);

  return (
    <AnimatePresence>
      {asset ? (
        <div className="fixed inset-0 z-50 print:hidden" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
          <motion.div
            className="absolute inset-0 bg-qs-ink/30 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            ref={panelRef}
            className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-qs-line bg-qs-surface-2 shadow-glass"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
          >
            <DrawerBody asset={asset} onClose={onClose} closeRef={closeRef} />
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

function DrawerBody({
  asset,
  onClose,
  closeRef,
}: {
  asset: AssetRisk;
  onClose: () => void;
  closeRef: React.RefObject<HTMLButtonElement>;
}) {
  const badge = threatBadge(asset.algorithm_profile.threat);
  const sev = SEVERITY_STYLE[asset.severity];
  const m = asset.mosca;

  return (
    <>
      <header className="flex items-start gap-3 border-b border-qs-line p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-qs-primary">remediation plan</p>
          <h3 id="drawer-title" className="mt-1 truncate text-xl font-semibold text-qs-ink">
            {asset.entry.app_name}
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono text-qs-ink">{asset.algorithm_profile.canonical_name}</span>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 ring-1 ${badge.className}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
              {badge.label}
            </span>
            <span className={`rounded px-1.5 py-0.5 ring-1 ${sev.chip}`}>
              {asset.severity} · {asset.risk_score.toFixed(0)}
            </span>
          </div>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close remediation drawer"
          className="grid h-9 w-9 place-items-center rounded-lg border border-qs-line text-qs-muted hover:text-qs-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5" tabIndex={0} role="region" aria-label="Remediation details">
        <section className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <Fact label="Retention (X)" value={`${m.shelf_life_years} yrs`} />
          <Fact label="Migration (Y)" value={`${m.migration_years} yrs`} />
          <Fact label="Q-Day (Z)" value={`${m.crqc_years} yrs`} />
          <Fact
            label="Margin"
            value={`${m.margin_years > 0 ? "+" : ""}${m.margin_years} yrs`}
            tone={m.margin_years < 0 ? "text-rose-300" : "text-qs-teal-ink"}
          />
        </section>

        <section>
          <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-qs-muted">
            <Crosshair className="h-3.5 w-3.5" /> Findings
          </h4>
          <ul className="space-y-1.5 text-sm text-qs-ink">
            {asset.findings.map((f) => (
              <li key={f} className={`rounded-lg px-3 py-2 ${f.startsWith("SNDL") ? "bg-rose-500/10 text-rose-300 ring-1 ring-rose-400/30" : "bg-qs-bg"}`}>
                {f}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-qs-muted">
            <ListChecks className="h-3.5 w-3.5" /> Actions
          </h4>
          {asset.remediation.length === 0 ? (
            <p className="rounded-lg bg-qs-teal-soft px-3 py-3 text-sm text-qs-teal-ink ring-1 ring-qs-teal/30">
              No action needed. This asset already uses quantum-resistant cryptography. Keep it in the CBOM and
              re-assess when standards change.
            </p>
          ) : (
            <ol className="space-y-3">
              {asset.remediation.map((r, i) => (
                <motion.li
                  key={r.action}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.08 + i * 0.05 }}
                  className="rounded-xl border border-qs-line bg-qs-bg p-4"
                >
                  <div className="flex items-start gap-2">
                    <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${PRIORITY_STYLE[r.priority]}`}>
                      {r.priority}
                    </span>
                    <p className="text-sm font-medium text-qs-ink">{r.action}</p>
                  </div>
                  <p className="mt-2 text-xs text-qs-muted">{r.rationale}</p>
                  {r.steps.length > 0 ? (
                    <ol className="mt-3 space-y-1.5 border-l border-qs-primary/30 pl-3">
                      {r.steps.map((step, n) => (
                        <li key={step} className="text-xs leading-relaxed text-qs-ink">
                          <span className="mr-1.5 font-mono text-qs-primary">{n + 1}.</span>
                          <StepText text={step} />
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-qs-muted">
                    {r.target_algorithm ? (
                      <span className="inline-flex items-center gap-1">
                        <Target className="h-3 w-3" /> {r.target_algorithm}
                      </span>
                    ) : null}
                    {r.reference ? (
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3 w-3" /> {r.reference}
                      </span>
                    ) : null}
                    {r.due_by_year ? (
                      <span className={`inline-flex items-center gap-1 ${r.due_by_year <= new Date().getFullYear() ? "text-rose-300" : ""}`}>
                        <CalendarClock className="h-3 w-3" />
                        {r.due_by_year <= new Date().getFullYear() ? `overdue (start by ${r.due_by_year})` : `start by ${r.due_by_year}`}
                      </span>
                    ) : null}
                  </div>
                </motion.li>
              ))}
            </ol>
          )}
        </section>

        <p className="text-[11px] leading-relaxed text-qs-muted">{asset.algorithm_profile.note}</p>
      </div>
    </>
  );
}

/** Render `inline code` spans from the backend playbook text. */
function StepText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("`") && p.endsWith("`") ? (
          <code key={i} className="rounded bg-qs-line px-1 py-0.5 font-mono text-[11px] text-qs-primary">
            {p.slice(1, -1)}
          </code>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function Fact({ label, value, tone = "text-qs-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg bg-qs-bg px-3 py-2">
      <p className="text-[10px] uppercase tracking-wider text-qs-muted">{label}</p>
      <p className={`font-mono text-sm ${tone}`}>{value}</p>
    </div>
  );
}
