"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * Small staggered entrance for a major page section, used on top of the route transition.
 * Opacity + transform only (GPU-friendly). Reduced motion removes the movement via MotionShell.
 */
export function Reveal({ children, order = 0, className }: { children: ReactNode; order?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.06 + order * 0.07, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
