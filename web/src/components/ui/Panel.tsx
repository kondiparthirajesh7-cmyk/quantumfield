import type { ReactNode } from "react";

interface PanelProps {
  title: string;
  /** Machine-style subtitle shown in the instrument header (e.g. "~/quantumshield/simulate"). */
  path?: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}

/** Solid instrument panel with a titled header row. */
export function Panel({ title, path, children, className = "", actions }: PanelProps) {
  return (
    <section className={`surface relative overflow-hidden rounded-2xl ${className}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-qs-line bg-qs-surface-2/50 px-5 py-3 sm:px-6">
        <span className="h-1.5 w-1.5 rounded-full bg-qs-primary shadow-[0_0_8px_rgba(34,211,238,0.8)]" aria-hidden />
        <h2 className="text-base font-semibold text-qs-ink">{title}</h2>
        {path ? <span className="hidden font-mono text-[11px] text-qs-muted md:inline">{path}</span> : null}
        {actions ? <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
      </header>
      <div className="relative p-5 sm:p-6">{children}</div>
    </section>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-qs-primary">{children}</p>;
}
