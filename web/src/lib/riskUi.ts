import type { AssetRisk, Priority, QuantumThreat, Severity } from "@/lib/api";

export type QuantumStatus = "shor" | "grover" | "resistant";

export interface StatusBadge {
  status: QuantumStatus;
  label: string;
  className: string;
  dot: string;
}

/** Red = Shor-vulnerable (or already broken), Yellow = Grover-affected / unclassified, Green = quantum-resistant. */
export function threatBadge(threat: QuantumThreat): StatusBadge {
  switch (threat) {
    case "Shor-Broken":
      return { status: "shor", label: "Shor-Vulnerable", className: "bg-rose-500/10 text-rose-300 ring-rose-400/30", dot: "bg-rose-500" };
    case "Classically-Broken":
      return { status: "shor", label: "Broken Today", className: "bg-rose-500/10 text-rose-300 ring-rose-400/50", dot: "bg-rose-500" };
    case "Grover-Weakened":
      return { status: "grover", label: "Grover-Affected", className: "bg-amber-400/10 text-amber-300 ring-amber-400/30", dot: "bg-amber-400" };
    case "Unknown":
      return { status: "grover", label: "Needs Review", className: "bg-amber-400/10 text-amber-300 ring-amber-400/30", dot: "bg-amber-400" };
    case "Grover-Resilient":
    case "PQC-Native":
      return {
        status: "resistant",
        label: threat === "PQC-Native" ? "PQC-Native" : "Quantum-Resistant",
        className: "bg-qs-teal-soft text-qs-teal-ink ring-qs-teal/30",
        dot: "bg-qs-teal",
      };
  }
}

export const STATUS_FILTERS: { id: QuantumStatus; label: string; dot: string }[] = [
  { id: "shor", label: "Shor-Vulnerable", dot: "bg-rose-500" },
  { id: "grover", label: "Grover-Affected", dot: "bg-amber-400" },
  { id: "resistant", label: "Quantum-Resistant", dot: "bg-qs-teal" },
];

export const SEVERITY_STYLE: Record<Severity, { text: string; bar: string; chip: string }> = {
  Critical: { text: "text-rose-300", bar: "bg-rose-500", chip: "bg-rose-500/10 text-rose-300 ring-rose-400/30" },
  High: { text: "text-orange-300", bar: "bg-orange-500", chip: "bg-orange-400/10 text-orange-300 ring-orange-400/30" },
  Medium: { text: "text-amber-300", bar: "bg-amber-400", chip: "bg-amber-400/10 text-amber-300 ring-amber-400/30" },
  Low: { text: "text-sky-300", bar: "bg-sky-500", chip: "bg-sky-400/10 text-sky-300 ring-sky-400/30" },
  Informational: { text: "text-qs-muted", bar: "bg-slate-500", chip: "bg-slate-400/10 text-slate-300 ring-slate-500/40" },
};

export const PRIORITY_STYLE: Record<Priority, string> = {
  // AA: white text only on the darker fills; light fills carry dark text.
  P0: "bg-rose-700 text-white",
  P1: "bg-orange-700 text-white",
  P2: "bg-amber-300 text-amber-950",
  P3: "bg-slate-700 text-slate-100",
};

export function exposureColor(score: number): string {
  // Also used as the gauge's number colour, so every shade is AA-readable on the dark surfaces.
  if (score >= 80) return "#FDA4AF"; // rose-300
  if (score >= 60) return "#FDBA74"; // orange-300
  if (score >= 35) return "#FCD34D"; // amber-300
  if (score >= 10) return "#7DD3FC"; // sky-300
  return "#5EEAD4"; // qs-teal-ink
}

export const CRITICALITY_ORDER = ["Mission-Critical", "High", "Medium", "Low"] as const;

/**
 * Stable, unique ids for assets. The backend allows duplicate app/algorithm pairs (one app can use RSA for
 * both key exchange and signatures), so ids are built from the full entry plus an occurrence counter.
 * Identical entries always score identically, so the counter order survives re-scoring.
 */
export function assetIds(assets: AssetRisk[]): string[] {
  const seen = new Map<string, number>();
  return assets.map((a) => {
    const e = a.entry;
    const base = JSON.stringify([e.app_name, e.algorithm, e.use_case, e.data_sensitivity, e.retention_years,
      e.migration_estimate_years, e.business_criticality, e.owner_team, e.migration_status]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return `${base}#${n}`;
  });
}
