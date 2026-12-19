"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * Route transition. Next.js re-mounts template.tsx on every navigation, so each page enters with a
 * short fade and a small upward move.
 *
 * Deliberately enter-only: the App Router swaps pages immediately, so the outgoing page is never
 * kept alive alongside the incoming one (no overlap, no double-interactive pages, no delayed data
 * loading). Under prefers-reduced-motion, MotionShell (reducedMotion="user") drops the movement and
 * keeps only a brief opacity fade.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
