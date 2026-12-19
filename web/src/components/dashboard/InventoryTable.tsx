"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronRight, Search, X } from "lucide-react";
import type { AssetRisk, Criticality } from "@/lib/api";
import { CRITICALITY_ORDER, SEVERITY_STYLE, STATUS_FILTERS, threatBadge, type QuantumStatus } from "@/lib/riskUi";

type SortKey = "risk" | "app" | "algorithm" | "criticality" | "mosca";

const CRIT_RANK: Record<Criticality, number> = { "Mission-Critical": 0, High: 1, Medium: 2, Low: 3 };

interface InventoryTableProps {
  assets: AssetRisk[];
  /** Stable ids aligned with `assets` (see assetIds). */
  ids: string[];
  onOpen: (id: string) => void;
}

export function InventoryTable({ assets, ids, onOpen }: InventoryTableProps) {
  const [criticality, setCriticality] = useState<Criticality | "all">("all");
  const [algorithm, setAlgorithm] = useState<string>("all");
  const [statuses, setStatuses] = useState<Set<QuantumStatus>>(new Set());
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "risk", desc: true });

  const algorithms = useMemo(
    () => Array.from(new Set(assets.map((a) => a.algorithm_profile.canonical_name))).sort(),
    [assets],
  );
  // A filter left over from a previous dataset must not silently empty the table.
  const activeAlgorithm = algorithm === "all" || algorithms.includes(algorithm) ? algorithm : "all";
  const idOf = useMemo(() => new Map(assets.map((a, i) => [a, ids[i] ?? String(i)])), [assets, ids]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = assets.filter((a) => {
      if (criticality !== "all" && a.entry.business_criticality !== criticality) return false;
      if (activeAlgorithm !== "all" && a.algorithm_profile.canonical_name !== activeAlgorithm) return false;
      if (statuses.size && !statuses.has(threatBadge(a.algorithm_profile.threat).status)) return false;
      if (q && !`${a.entry.app_name} ${a.entry.owner_team} ${a.entry.use_case}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const dir = sort.desc ? -1 : 1;
    const cmp: Record<SortKey, (x: AssetRisk, y: AssetRisk) => number> = {
      risk: (x, y) => x.risk_score - y.risk_score,
      app: (x, y) => x.entry.app_name.localeCompare(y.entry.app_name),
      algorithm: (x, y) => x.algorithm_profile.canonical_name.localeCompare(y.algorithm_profile.canonical_name),
      criticality: (x, y) => CRIT_RANK[y.entry.business_criticality] - CRIT_RANK[x.entry.business_criticality],
      mosca: (x, y) => y.mosca.margin_years - x.mosca.margin_years,
    };
    return [...filtered].sort((x, y) => dir * cmp[sort.key](x, y) || x.entry.app_name.localeCompare(y.entry.app_name));
  }, [assets, criticality, activeAlgorithm, statuses, query, sort]);

  const toggleStatus = (s: QuantumStatus) =>
    setStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const filtersActive = criticality !== "all" || activeAlgorithm !== "all" || statuses.size > 0 || query !== "";
  const clearFilters = () => {
    setCriticality("all");
    setAlgorithm("all");
    setStatuses(new Set());
    setQuery("");
  };

  const header = (key: SortKey, label: string, className = "") => {
    const active = sort.key === key;
    const Icon = active && !sort.desc ? ArrowUpNarrowWide : ArrowDownWideNarrow;
    return (
      <th className={`px-3 py-2.5 font-medium ${className}`} aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}>
        <button
          type="button"
          onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}
          className={`inline-flex items-center gap-1 hover:text-qs-ink ${active ? "text-qs-primary" : ""}`}
        >
          {label}
          <Icon className={`h-3.5 w-3.5 ${active ? "opacity-100" : "opacity-30"}`} aria-hidden />
        </button>
      </th>
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-[12rem] flex-1 items-center gap-2 rounded-lg border border-qs-line bg-qs-surface-2 px-3 py-2 focus-within:border-qs-primary/50">
          <Search className="h-4 w-4 text-qs-muted" aria-hidden />
          <span className="sr-only">Search applications</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search app, team or use case"
            className="w-full bg-transparent text-sm text-qs-ink placeholder:text-qs-muted focus:outline-none"
          />
        </label>
        <Select label="Criticality" value={criticality} onChange={(v) => setCriticality(v as Criticality | "all")}>
          <option value="all">All criticality</option>
          {CRITICALITY_ORDER.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select label="Algorithm" value={activeAlgorithm} onChange={setAlgorithm}>
          <option value="all">All algorithms</option>
          {algorithms.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quantum status">
          {STATUS_FILTERS.map((s) => {
            const on = statuses.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleStatus(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ring-1 transition-colors ${
                  on ? "bg-qs-primary text-qs-on-primary ring-qs-line" : "text-qs-ink ring-qs-line hover:ring-qs-line"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
                {s.label}
              </button>
            );
          })}
        </div>
        {filtersActive ? (
          <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 text-xs text-qs-muted hover:text-qs-ink">
            <X className="h-3.5 w-3.5" /> clear
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-xl ring-1 ring-qs-line">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead className="bg-qs-bg text-[11px] font-semibold uppercase tracking-[0.12em] text-qs-muted">
            <tr>
              {header("app", "Application")}
              {header("algorithm", "Algorithm")}
              <th className="px-3 py-2.5 font-medium">Quantum status</th>
              {header("criticality", "Criticality")}
              {header("mosca", "Mosca X+Y vs Z")}
              {header("risk", "Risk", "w-44")}
              <th className="px-3 py-2.5 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => {
              const badge = threatBadge(a.algorithm_profile.threat);
              const sev = SEVERITY_STYLE[a.severity];
              const xy = a.mosca.shelf_life_years + a.mosca.migration_years;
              return (
                <motion.tr
                  key={idOf.get(a)}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.025, 0.4) }}
                  className="border-t border-qs-line hover:bg-qs-bg"
                >
                  <td className="px-3 py-3">
                    <p className="font-medium text-qs-ink">{a.entry.app_name}</p>
                    <p className="text-xs text-qs-muted">
                      {a.entry.owner_team} · {a.entry.use_case} · {a.entry.data_sensitivity}
                    </p>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-qs-ink">{a.algorithm_profile.canonical_name}</td>
                  <td className="px-3 py-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ring-1 ${badge.className}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} aria-hidden />
                      {badge.label}
                    </span>
                    {a.mosca.sndl_exposed ? (
                      <span className="ml-1.5 rounded bg-rose-700 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">SNDL</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-xs text-qs-ink">
                    {a.entry.business_criticality}
                    <p className="text-[11px] text-qs-muted">{a.entry.migration_status}</p>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">
                    <span className={a.mosca.inequality_holds ? "text-rose-300" : "text-qs-teal-ink"}>
                      {a.mosca.shelf_life_years}+{a.mosca.migration_years}={xy} {a.mosca.inequality_holds ? ">" : "≤"} {a.mosca.crqc_years}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-qs-line">
                        <motion.div
                          className={`h-full ${sev.bar}`}
                          initial={{ width: 0 }}
                          animate={{ width: `${a.risk_score}%` }}
                          transition={{ duration: 0.6 }}
                        />
                      </div>
                      <span className={`w-10 text-right font-mono text-xs ${sev.text}`}>{a.risk_score.toFixed(0)}</span>
                    </div>
                    <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] ring-1 ${sev.chip}`}>{a.severity}</span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onOpen(idOf.get(a) ?? "")}
                      className="inline-flex items-center gap-1 rounded-lg border border-qs-primary/30 px-2.5 py-1.5 text-xs text-qs-primary hover:bg-qs-primary-soft"
                    >
                      {a.remediation.length} action{a.remediation.length === 1 ? "" : "s"}
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </td>
                </motion.tr>
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-sm text-qs-muted">
                  No assets match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="mt-2 font-mono text-[11px] text-qs-muted">
        showing {rows.length} of {assets.length} assets
      </p>
    </div>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-qs-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-qs-line bg-qs-surface-2 px-2.5 py-2 text-sm text-qs-ink"
      >
        {children}
      </select>
    </label>
  );
}
