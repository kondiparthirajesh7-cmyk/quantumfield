"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Check } from "lucide-react";
import { PAGES, STAGES, pageFor, pagesIn } from "@/lib/siteNav";
import { markVisited, useVisited } from "@/lib/journey";

/** Records that this module was opened in this session (sessionStorage only). Renders nothing. */
export function JourneyTracker({ href }: { href: string }) {
  useEffect(() => markVisited(href), [href]);
  return null;
}

/**
 * Compact DISCOVER → … → ACT indicator for the top of every module. Each stage links to its first module,
 * so the journey can be skipped or taken in any order.
 */
export function JourneyBar({ current }: { current: string }) {
  const visited = useVisited();
  const currentStage = pageFor(current).stage;
  return (
    <nav aria-label="Journey progress" className="print:hidden">
      <ol className="flex items-stretch gap-1 overflow-x-auto pb-1 [scrollbar-width:none]">
        {STAGES.map((stage, i) => {
          const pages = pagesIn(stage.id);
          const isCurrent = stage.id === currentStage;
          const isDone = pages.some((p) => visited.includes(p.href));
          return (
            <li key={stage.id} className="min-w-[96px] flex-1">
              <Link
                href={pages[0]!.href}
                aria-current={isCurrent ? "step" : undefined}
                className={`group flex h-full flex-col gap-1 rounded-lg border px-2.5 py-2 transition-colors duration-200 ${
                  isCurrent
                    ? "border-qs-primary/60 bg-qs-primary-soft"
                    : "border-qs-line bg-qs-surface/70 hover:border-qs-line-strong hover:bg-qs-surface-2"
                }`}
              >
                <span className="flex items-center justify-between gap-1 font-mono text-[10px] tracking-[0.14em] text-qs-muted">
                  {String(i + 1).padStart(2, "0")}
                  {isDone ? <Check className="h-3 w-3 text-qs-teal" aria-label="visited" /> : null}
                </span>
                <span className={`text-xs font-semibold uppercase tracking-[0.08em] ${isCurrent ? "text-qs-primary" : "text-qs-ink"}`}>
                  {stage.label}
                </span>
                <span
                  className={`h-0.5 rounded-full ${isCurrent ? "bg-qs-primary" : isDone ? "bg-qs-teal/70" : "bg-qs-line-strong"}`}
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="sr-only">
        {visited.length} of {PAGES.length} modules visited this session.
      </p>
    </nav>
  );
}

/** Full journey map for the homepage: every stage, its goal, its modules, and session progress. */
export function JourneyMap() {
  const visited = useVisited();
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {STAGES.map((stage, i) => {
        const pages = pagesIn(stage.id);
        const done = pages.some((p) => visited.includes(p.href));
        return (
          <li key={stage.id} className="surface relative flex flex-col rounded-xl p-4">
            <span className="flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-qs-muted">
              {String(i + 1).padStart(2, "0")}
              {done ? (
                <span className="inline-flex items-center gap-1 text-qs-teal-ink">
                  <Check className="h-3 w-3" aria-hidden /> visited
                </span>
              ) : null}
            </span>
            <span className="mt-2 text-sm font-semibold uppercase tracking-[0.1em] text-qs-primary">{stage.label}</span>
            <span className="mt-1 flex-1 text-sm text-qs-muted">{stage.goal}</span>
            <span className="mt-3 flex flex-col gap-1">
              {pages.map((p) => (
                <Link
                  key={p.href}
                  href={p.href}
                  className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-qs-ink transition-colors hover:text-qs-primary"
                >
                  <p.Icon className="h-3.5 w-3.5 text-qs-muted" aria-hidden /> {p.label}
                </Link>
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
