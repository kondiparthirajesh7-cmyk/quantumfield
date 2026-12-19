import type { ReactNode } from "react";

/** Applies the dark "Quantum Command Centre" theme (globals.css: .theme-root[data-theme="dark"]) site-wide. */
export function ThemeShell({ children }: { children: ReactNode }) {
  return (
    <div data-theme="dark" className="theme-root flex min-h-screen flex-col">
      {children}
    </div>
  );
}
