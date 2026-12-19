"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

/** Honour the OS "reduce motion" setting for every Framer Motion animation on the page. */
export function MotionShell({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
