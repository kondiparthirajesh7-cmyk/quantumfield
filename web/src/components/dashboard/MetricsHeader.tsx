"use client";

import { motion } from "framer-motion";
import { Boxes, CalendarClock, Hourglass, ShieldAlert } from "lucide-react";
import type { RiskReport } from "@/lib/api";
import { SEVERITY_STYLE, exposureColor } from "@/lib/riskUi";

interface MetricsHeaderProps {
  report: RiskReport;
  crqcYears: number;
  onCrqcYearsChange: (years: number) => void;
  rescoring: boolean;
}

const TIER_STYLE: Record<1 | 2 | 3, string> = {
  1: "border-rose-400/50 bg-rose-500/10 text-rose-300",
  2: "border-amber-400/50 bg-amber-400/10 text-amber-300",
  3: "border-qs-teal/30 bg-qs-teal-soft text-qs-teal-ink",
};

export function MetricsHeader({ report, crqcYears, onCrqcYearsChange, rescoring }: MetricsHeaderProps) {
  const urgency = report.migration_urgency;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1.3fr_1fr_1.4fr]">
        <Card label="Total assets audited" icon={<Boxes className="h-4 w-4" />}>
          <p className="font-mono text-4xl text-qs-ink">{report.total_assets}</p>
          <SeverityStrip counts={report.severity_counts} total={report.total_assets} />
        </Card>

        <Card label="Enterprise Quantum Exposure Index" icon={null}>
          <div className="flex items-center gap-4">
            <QeiGauge value={report.quantum_exposure_index} dimmed={rescoring} />
            <div className="min-w-0">
              <p className={`font-mono text-sm ${SEVERITY_STYLE[report.exposure_band].text}`}>{report.exposure_band}</p>
              <p className="mt-1 text-[11px] leading-snug text-qs-muted">
                weighted mean {report.index_components.weighted_mean_asset_score.toFixed(1)} ·{" "}
                {(report.index_components.critical_asset_ratio * 100).toFixed(0)}% critical
              </p>
            </div>
          </div>
        </Card>

        <Card label="High-risk SNDL assets" icon={<ShieldAlert className="h-4 w-4" />}>
          <p className={`font-mono text-4xl ${report.sndl_exposed_assets > 0 ? "text-rose-300" : "text-qs-teal-ink"}`}>
            {report.sndl_exposed_assets}
          </p>
          <p className="mt-1 text-xs text-qs-muted">
            data outlives Q-Day (X + Y &gt; Z = {report.crqc_years}y) on quantum-breakable key exchange
          </p>
        </Card>

        <div className={`rounded-xl border p-4 ${TIER_STYLE[urgency.tier]}`}>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em]">
            <CalendarClock className="h-4 w-4" aria-hidden /> Migration urgency & budget
          </p>
          <p className="mt-2 text-xl font-semibold">{urgency.label}</p>
          <p className="text-sm">{urgency.horizon}</p>
          <p className="mt-2 text-xs">{urgency.budget_band}</p>
          <p className="mt-2 flex items-center gap-1.5 font-mono text-[11px]">
            <Hourglass className="h-3.5 w-3.5" aria-hidden /> backlog: {urgency.backlog_system_years} system-years of migration
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-qs-line bg-qs-surface-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
        <label htmlFor="crqc-years" className="shrink-0 text-xs text-qs-muted">
          What if Q-Day is in <span className="font-mono text-qs-primary">{crqcYears} years</span> ({report.assessed_year + crqcYears})?
        </label>
        <input
          id="crqc-years"
          type="range"
          min={3}
          max={20}
          value={crqcYears}
          onChange={(e) => onCrqcYearsChange(Number(e.target.value))}
          className="qs-range"
        />
        <span className="shrink-0 font-mono text-[11px] text-qs-muted">{rescoring ? "re-scoring…" : "Mosca Z"}</span>
      </div>
    </div>
  );
}

function Card({ label, icon, children }: { label: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-qs-muted">
        {icon}
        {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function SeverityStrip({ counts, total }: { counts: RiskReport["severity_counts"]; total: number }) {
  const order = ["Critical", "High", "Medium", "Low", "Informational"] as const;
  return (
    <div className="mt-3">
      <div className="flex h-2 overflow-hidden rounded-full bg-qs-line">
        {order.map((s) =>
          counts[s] ? (
            <motion.div
              key={s}
              className={SEVERITY_STYLE[s].bar}
              initial={{ width: 0 }}
              animate={{ width: `${(counts[s] / total) * 100}%` }}
              transition={{ duration: 0.6 }}
              title={`${s}: ${counts[s]}`}
            />
          ) : null,
        )}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] text-qs-muted">
        {order.map((s) => (
          <span key={s}>
            <span className={SEVERITY_STYLE[s].text}>{counts[s]}</span> {s === "Informational" ? "info" : s.toLowerCase()}
          </span>
        ))}
      </p>
    </div>
  );
}

/** 270° radial gauge; the arc length and colour track the index. */
export function QeiGauge({ value, dimmed = false, size = 112 }: { value: number; dimmed?: boolean; size?: number }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const sweep = 0.75; // 270 degrees
  const color = exposureColor(value);
  return (
    <div className={`relative shrink-0 transition-opacity ${dimmed ? "opacity-50" : ""}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[135deg]" role="img" aria-label={`Quantum Exposure Index ${value} of 100`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#1C2A42"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${circumference * sweep} ${circumference}`}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          initial={{ strokeDasharray: `0 ${circumference}` }}
          animate={{ strokeDasharray: `${circumference * sweep * (value / 100)} ${circumference}` }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-3xl font-semibold" style={{ color }}>
          {value.toFixed(0)}
        </span>
        <span className="font-mono text-[10px] text-qs-muted">/ 100</span>
      </div>
    </div>
  );
}
