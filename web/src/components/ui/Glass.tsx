import Link from "next/link";
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

/*
 * Design-system primitives. Visual rules live in globals.css (.surface, .surface-interactive, .glass);
 * these components only pick the right surface so pages stay consistent.
 * "strong" is the only translucent glass (page heroes); "panel" and "card" are solid surfaces.
 */

type Strength = "strong" | "panel" | "card";
const SURFACE: Record<Strength, string> = { strong: "glass", panel: "surface", card: "surface" };

type GlassProps<T extends ElementType> = {
  as?: T;
  strength?: Strength;
  /** Lift + brighter border on hover/focus-within. */
  interactive?: boolean;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className" | "children">;

export function Glass<T extends ElementType = "div">({
  as,
  strength = "card",
  interactive = false,
  className = "",
  children,
  ...rest
}: GlassProps<T>) {
  const Tag = (as ?? "div") as ElementType;
  return (
    <Tag className={`${SURFACE[strength]} ${interactive ? "surface-interactive" : ""} rounded-2xl ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

type Variant = "primary" | "secondary" | "ghost";
const BUTTON: Record<Variant, string> = {
  primary:
    "bg-qs-primary text-qs-on-primary shadow-btn-primary hover:bg-qs-primary-hover active:translate-y-px",
  secondary:
    "border border-qs-line-strong bg-qs-surface/60 text-qs-ink hover:border-qs-primary/60 hover:text-qs-primary",
  ghost: "text-qs-primary hover:bg-qs-primary-soft",
};

interface ButtonLinkProps {
  href: string;
  variant?: Variant;
  size?: "md" | "lg";
  className?: string;
  children: ReactNode;
}

/** Navigation styled as a button. Minimum 44px touch target. */
export function ButtonLink({ href, variant = "primary", size = "md", className = "", children }: ButtonLinkProps) {
  const sizing = size === "lg" ? "min-h-[48px] px-6 text-base" : "min-h-[44px] px-4 text-sm";
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-[background-color,color,border-color,transform] duration-200 motion-reduce:transition-none ${sizing} ${BUTTON[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}

/** Small uppercase label above a section heading. */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-xs font-semibold uppercase tracking-[0.16em] text-qs-primary ${className}`}>{children}</p>
  );
}

export const ICON_TONES = {
  blue: "bg-qs-primary-soft text-qs-primary",
  teal: "bg-qs-teal-soft text-qs-teal",
  lavender: "bg-qs-lavender-soft text-qs-lavender",
} as const;
export type IconTone = keyof typeof ICON_TONES;

/** Rounded tinted tile for a feature icon (icons are decorative; labels carry meaning). */
export function IconTile({ tone = "blue", children, className = "" }: { tone?: IconTone; children: ReactNode; className?: string }) {
  return (
    <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset ring-white/5 ${ICON_TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}
