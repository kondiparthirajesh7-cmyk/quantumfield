"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Menu, RotateCcw, ShieldHalf, X, type LucideIcon } from "lucide-react";
import { HOME_PAGE, PAGES, STAGES, pagesIn } from "@/lib/siteNav";
import { resetJourney, useVisited } from "@/lib/journey";
import { ApiStatus } from "@/components/layout/ApiStatus";

/**
 * Dark sidebar navigation.
 * - lg and up: fixed 16rem sidebar beside the light content column.
 * - below lg: dark top bar with a menu button that opens the same navigation as a slide-in drawer.
 */
export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // Close the drawer whenever the route changes.
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-qs-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-qs-on-primary"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar"
        className="on-dark fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/5 bg-qs-sidebar print:hidden lg:flex"
      >
        <SidebarContent isActive={isActive} layoutGroup="desktop" />
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="on-dark sticky top-0 z-40 flex h-14 items-center gap-3 bg-qs-sidebar px-4 print:hidden lg:hidden">
        <Brand />
        <div className="ml-auto flex items-center gap-2">
          <ApiStatus compact />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="mobile-sidebar"
            className="grid h-10 w-10 place-items-center rounded-xl text-qs-sidebar-text transition-colors duration-200 hover:bg-qs-sidebar-2"
          >
            <Menu className="h-5 w-5" aria-hidden />
            <span className="sr-only">Open navigation</span>
          </button>
        </div>
      </header>

      <MobileDrawer open={open} onClose={() => setOpen(false)} isActive={isActive} />
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg text-sm font-semibold tracking-tight text-white" aria-label="QuantumShield India home">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-qs-primary/15 ring-1 ring-qs-primary/40">
        <ShieldHalf className="h-4 w-4 text-qs-sidebar-active" aria-hidden />
      </span>
      <span>
        QuantumShield <span className="text-qs-sidebar-active">India</span>
      </span>
    </Link>
  );
}

function SidebarContent({ isActive, layoutGroup }: { isActive: (href: string) => boolean; layoutGroup: string }) {
  const visited = useVisited();
  const done = PAGES.filter((p) => visited.includes(p.href)).length;
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Brand />
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-4">
        <ul className="space-y-1">
          <NavItem href={HOME_PAGE.href} label={HOME_PAGE.label} Icon={HOME_PAGE.Icon} active={isActive("/")} layoutGroup={layoutGroup} />
        </ul>

        <div className="mt-5 flex items-center justify-between px-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-qs-sidebar-muted">Journey</p>
          <p className="font-mono text-[11px] text-qs-sidebar-muted" aria-live="polite">
            {done}/{PAGES.length} visited
          </p>
        </div>
        <div className="mx-3 mt-2 h-1 overflow-hidden rounded-full bg-qs-sidebar-2" aria-hidden>
          <div className="h-full rounded-full bg-qs-sidebar-active transition-[width] duration-500" style={{ width: `${(done / PAGES.length) * 100}%` }} />
        </div>

        <ol className="mt-3 space-y-3">
          {STAGES.map((stage, i) => (
            <li key={stage.id}>
              <p className="flex items-center gap-2 px-3 pb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-qs-sidebar-muted">
                <span aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                {stage.label}
              </p>
              <ul className="space-y-0.5">
                {pagesIn(stage.id).map((p) => (
                  <NavItem
                    key={p.href}
                    href={p.href}
                    label={p.label}
                    Icon={p.Icon}
                    active={isActive(p.href)}
                    visited={visited.includes(p.href)}
                    layoutGroup={layoutGroup}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
        {done > 0 ? (
          <button
            type="button"
            onClick={resetJourney}
            className="mx-3 mt-4 inline-flex items-center gap-1.5 rounded-md px-1 font-mono text-[11px] text-qs-sidebar-muted hover:text-qs-sidebar-text"
          >
            <RotateCcw className="h-3 w-3" aria-hidden /> Reset journey progress
          </button>
        ) : null}
      </nav>

      <div className="shrink-0 space-y-3 border-t border-white/5 p-4">
        <ApiStatus />
        <Link
          href="/reveal"
          className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-qs-primary px-4 text-sm font-semibold text-qs-on-primary shadow-btn-primary transition-colors duration-200 hover:bg-qs-primary-hover"
        >
          Assess My Exposure <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

function NavItem({
  href,
  label,
  Icon,
  active,
  visited = false,
  layoutGroup,
}: {
  href: string;
  label: string;
  Icon: LucideIcon;
  active: boolean;
  visited?: boolean;
  layoutGroup: string;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`relative flex min-h-[40px] items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors duration-200 ${
          active ? "font-medium text-white" : "text-qs-sidebar-muted hover:bg-qs-sidebar-2/70 hover:text-qs-sidebar-text"
        }`}
      >
        {active ? (
          // Shared layout animation slides the highlight between items (disabled under reduced motion).
          <motion.span
            layoutId={`sidebar-active-${layoutGroup}`}
            className="absolute inset-0 rounded-xl bg-qs-sidebar-2"
            transition={{ type: "spring", stiffness: 500, damping: 40 }}
          >
            <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-qs-primary" />
          </motion.span>
        ) : null}
        <Icon className={`relative h-4 w-4 shrink-0 ${active ? "text-qs-sidebar-active" : ""}`} aria-hidden />
        <span className="relative flex-1">{label}</span>
        {visited ? (
          <>
            <Check className="relative h-3.5 w-3.5 text-qs-teal" aria-hidden />
            <span className="sr-only">(visited)</span>
          </>
        ) : null}
      </Link>
    </li>
  );
}

function MobileDrawer({ open, onClose, isActive }: { open: boolean; onClose: () => void; isActive: (href: string) => boolean }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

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
      // Keep Tab / Shift+Tab inside the drawer while it is open.
      const focusable = panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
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
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <motion.div
            className="absolute inset-0 bg-qs-ink/40 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            id="mobile-sidebar"
            className="on-dark absolute inset-y-0 left-0 w-[min(18rem,85vw)] bg-qs-sidebar shadow-2xl"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "tween", duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-xl text-qs-sidebar-text hover:bg-qs-sidebar-2"
            >
              <X className="h-5 w-5" aria-hidden />
              <span className="sr-only">Close navigation</span>
            </button>
            <SidebarContent isActive={isActive} layoutGroup="mobile" />
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
