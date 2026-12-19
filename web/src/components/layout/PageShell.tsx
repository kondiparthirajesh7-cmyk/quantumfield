import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Clock, Flag, Users } from "lucide-react";
import { STAGES, neighbours, pageFor, type SitePage } from "@/lib/siteNav";
import { Glass, IconTile, type IconTone } from "@/components/ui/Glass";
import { Reveal } from "@/components/ui/Reveal";
import { JourneyBar, JourneyTracker } from "@/components/layout/Journey";

interface PageShellProps {
  href: string;
  /** Plain-language "what is this?" paragraph shown under the title. */
  intro: ReactNode;
  /** Optional "how to use this page" bullets. */
  howTo?: string[];
  children: ReactNode;
}

/** Icon tone per page accent. */
const TONE: Record<SitePage["accent"], IconTone> = {
  cyan: "blue",
  rose: "blue",
  fuchsia: "lavender",
  emerald: "teal",
  amber: "lavender",
  sky: "teal",
};

/** Consistent module frame: journey bar, title, plain-language intro, how-to, content, then the recommended next step. */
export function PageShell({ href, intro, howTo, children }: PageShellProps) {
  const page = pageFor(href);
  const { prev, next } = neighbours(href);
  const tone = TONE[page.accent];
  const stageIndex = STAGES.findIndex((s) => s.id === page.stage);
  const stage = STAGES[stageIndex]!;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <JourneyTracker href={href} />
      <div className="pt-6 sm:pt-8">
        <JourneyBar current={href} />
      </div>

      <Reveal className="pb-8 pt-5 print:hidden sm:pb-10">
        <section aria-labelledby="page-title">
          <Glass strength="strong" className="relative overflow-hidden px-6 py-8 sm:px-10 sm:py-10">
            <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-qs-primary/10 blur-3xl" />
            <div className="relative flex items-start gap-4">
              <IconTile tone={tone} className="hidden h-12 w-12 sm:grid">
                <page.Icon className="h-6 w-6" />
              </IconTile>
              <div className="min-w-0">
                <p className="hud-label">
                  Stage {String(stageIndex + 1).padStart(2, "0")} · <span className="text-qs-primary">{stage.label}</span>
                </p>
                <h1 id="page-title" className="mt-2 text-3xl font-semibold tracking-tight text-qs-ink sm:text-4xl">
                  {page.title}
                </h1>
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-qs-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4" aria-hidden /> For: {page.audience}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4" aria-hidden /> About {page.minutes} min
                  </span>
                </p>
                <div className="mt-4 max-w-3xl text-base leading-relaxed text-qs-ink/90">{intro}</div>
              </div>
            </div>
            {howTo?.length ? (
              <ol className="relative mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="How to use this page">
                {howTo.map((step, i) => (
                  <li key={step} className="flex gap-3 rounded-xl border border-qs-line bg-qs-surface-2/80 p-3 text-sm text-qs-ink">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-qs-primary-soft font-mono text-xs font-semibold text-qs-primary">
                      {i + 1}
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            ) : null}
          </Glass>
        </section>
      </Reveal>

      <Reveal order={1}>{children}</Reveal>

      <nav aria-label="Continue the journey" className="mt-14 print:hidden">
        {next ? (
          <Glass as={Link} href={next.href} interactive className="group flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:p-7">
            <div className="flex-1">
              <p className="hud-label">
                Recommended next step · <span className="text-qs-primary">{STAGES.find((s) => s.id === next.stage)!.label}</span>
              </p>
              <p className="mt-2 text-xl font-semibold text-qs-ink sm:text-2xl">{next.invite}</p>
              <p className="mt-1 text-sm text-qs-muted">
                {next.title} · about {next.minutes} min
              </p>
            </div>
            <span className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-qs-primary px-5 text-sm font-semibold text-qs-on-primary shadow-btn-primary transition-colors group-hover:bg-qs-primary-hover">
              Continue <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </Glass>
        ) : (
          <Glass className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:p-7">
            <div className="flex-1">
              <p className="hud-label flex items-center gap-2">
                <Flag className="h-3.5 w-3.5 text-qs-teal" aria-hidden /> Journey complete
              </p>
              <p className="mt-2 text-xl font-semibold text-qs-ink sm:text-2xl">You&apos;ve gone from the threat to an action plan.</p>
              <p className="mt-1 text-sm text-qs-muted">Revisit any stage, or score your own inventory on the CBOM Dashboard.</p>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-qs-line-strong px-5 text-sm font-semibold text-qs-ink transition-colors hover:border-qs-primary/60 hover:text-qs-primary"
            >
              Score my inventory <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Glass>
        )}
        {prev ? (
          <Link
            href={prev.href}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md text-sm text-qs-muted transition-colors hover:text-qs-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to {prev.title}
          </Link>
        ) : null}
      </nav>
    </div>
  );
}
