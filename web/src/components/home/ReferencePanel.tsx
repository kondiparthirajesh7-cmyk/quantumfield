"use client";

import { useEffect, useState } from "react";
import { useEngineStatus } from "@/components/layout/ApiStatus";

const DISALLOW_YEAR = 2035; // NIST IR 8547 (initial public draft, Nov 2024)

/**
 * Compact instrument strip of reference figures. Everything is a published, static fact except the
 * engine status, which is a real health check of this site's own API. Nothing here monitors attacks.
 */
export function ReferencePanel() {
  const engine = useEngineStatus();
  // Computed in the browser so a prerendered page never shows a stale year.
  const [yearsLeft, setYearsLeft] = useState<number | null>(null);
  useEffect(() => setYearsLeft(DISALLOW_YEAR - new Date().getFullYear()), []);

  const cells = [
    { label: "PQC standards published", value: "3", note: "FIPS 203 · 204 · 205, Aug 2024" },
    {
      label: "NIST disallows RSA & ECC",
      value: String(DISALLOW_YEAR),
      note: yearsLeft === null ? "per NIST IR 8547 (draft)" : `${yearsLeft} years from today · IR 8547 (draft)`,
    },
    { label: "Qubits to break RSA-2048", value: "< 1M", note: "estimate, Gidney 2025 (was ~20M in 2019)" },
  ];

  return (
    <section aria-label="Reference indicators" className="surface overflow-hidden rounded-2xl">
      <div className="grid divide-y divide-qs-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {cells.map((c) => (
          <div key={c.label} className="px-5 py-4">
            <p className="hud-label">{c.label}</p>
            <p className="mt-1 font-display text-2xl font-semibold text-qs-ink">{c.value}</p>
            <p className="mt-0.5 text-xs text-qs-muted">{c.note}</p>
          </div>
        ))}
        <div className="px-5 py-4">
          <p className="hud-label">Lab engine</p>
          <p className="mt-1 flex items-center gap-2 font-display text-2xl font-semibold text-qs-ink">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                engine === "online" ? "bg-qs-teal shadow-[0_0_10px_rgba(45,212,191,0.9)]" : engine === "offline" ? "bg-rose-400" : "bg-qs-muted"
              }`}
              aria-hidden
            />
            {engine === "online" ? "Online" : engine === "offline" ? "Offline" : "Checking"}
          </p>
          <p className="mt-0.5 text-xs text-qs-muted">real health check of this site&apos;s ML-KEM and risk engine</p>
        </div>
      </div>
      <p className="border-t border-qs-line bg-qs-surface-2/50 px-5 py-2 font-mono text-[11px] text-qs-muted">
        Reference figures from published sources. Educational indicators only: nothing here monitors live attacks.
      </p>
    </section>
  );
}
