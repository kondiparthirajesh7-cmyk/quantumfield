import type { RiskReport } from "@/lib/api";
import { assetIds } from "@/lib/riskUi";

interface ReadinessReportProps {
  report: RiskReport;
  sourceName: string;
  generatedAt: Date;
}

const SEVERITIES = ["Critical", "High", "Medium", "Low", "Informational"] as const;
const PRINT_SEVERITY: Record<(typeof SEVERITIES)[number], string> = {
  Critical: "#be123c",
  High: "#c2410c",
  Medium: "#a16207",
  Low: "#0369a1",
  Informational: "#52525b",
};
const MAX_PLAN_ROWS = 25;

/**
 * Print-only executive report. Hidden on screen; `window.print()` hides the
 * interactive dashboard (print:hidden) and renders this light, ink-friendly layout.
 */
export function ReadinessReport({ report, sourceName, generatedAt }: ReadinessReportProps) {
  const u = report.migration_urgency;
  const vulnerable = report.assets.filter((a) => ["Shor-Broken", "Classically-Broken"].includes(a.algorithm_profile.threat)).length;
  const resistant = report.assets.filter((a) => ["PQC-Native", "Grover-Resilient"].includes(a.algorithm_profile.threat)).length;
  const ids = assetIds(report.assets);
  const date = generatedAt.toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" });

  return (
    <article className="qs-report hidden text-[11pt] leading-snug text-zinc-900 print:block">
      <header className="flex items-end justify-between border-b-2 border-zinc-900 pb-3">
        <div>
          <p className="text-[9pt] font-semibold uppercase tracking-[0.2em] text-zinc-500">QuantumShield India</p>
          <h1 className="text-[20pt] font-bold">Post-Quantum Readiness Summary</h1>
        </div>
        <div className="text-right text-[9pt] text-zinc-600">
          <p>{date}</p>
          <p>Source: {sourceName}</p>
          <p>Mosca Z = {report.crqc_years} years (Q-Day ≈ {report.assessed_year + report.crqc_years})</p>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-4 gap-3">
        <Kpi label="Assets audited" value={String(report.total_assets)} />
        <Kpi
          label="Quantum Exposure Index"
          value={`${report.quantum_exposure_index.toFixed(1)} / 100`}
          sub={report.exposure_band}
          color={PRINT_SEVERITY[report.exposure_band]}
        />
        <Kpi label="SNDL-exposed assets" value={String(report.sndl_exposed_assets)} color={report.sndl_exposed_assets ? "#be123c" : undefined} />
        <Kpi label="Urgency" value={u.label} sub={u.horizon} />
      </section>

      <section className="mt-5 break-inside-avoid">
        <h2 className="report-h2">Executive summary</h2>
        <p>
          Of {report.total_assets} cryptographic assets, <b>{vulnerable}</b> rely on algorithms that a cryptographically
          relevant quantum computer breaks outright (RSA, ECC, DH) or that are already unsafe. <b>{resistant}</b> are
          quantum-resistant. <b>{report.sndl_exposed_assets}</b> protect data whose confidentiality must outlast the
          estimated Q-Day, so they are exposed to Store-Now-Decrypt-Later harvesting today. {u.rationale} Recommended
          funding: {u.budget_band}. Outstanding migration backlog: {u.backlog_system_years} system-years.
        </p>
        <p className="mt-2 text-[9pt] text-zinc-500">{report.index_components.formula}</p>
      </section>

      <section className="mt-5 break-inside-avoid">
        <h2 className="report-h2">Risk distribution</h2>
        <table className="report-table">
          <thead>
            <tr>
              {SEVERITIES.map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {SEVERITIES.map((s) => (
                <td key={s} style={{ color: PRINT_SEVERITY[s], fontWeight: 700 }}>
                  {report.severity_counts[s]}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>

      <section className="mt-5">
        <h2 className="report-h2">Asset inventory (highest risk first)</h2>
        <table className="report-table">
          <thead>
            <tr>
              <th>Application</th>
              <th>Algorithm</th>
              <th>Status</th>
              <th>Criticality</th>
              <th>X+Y vs Z</th>
              <th>Risk</th>
              <th>Owner</th>
            </tr>
          </thead>
          <tbody>
            {report.assets.map((a, i) => (
              <tr key={ids[i]} className="break-inside-avoid">
                <td>
                  {a.entry.app_name}
                  {a.mosca.sndl_exposed ? <b style={{ color: "#be123c" }}> · SNDL</b> : null}
                </td>
                <td>{a.algorithm_profile.canonical_name}</td>
                <td>{a.algorithm_profile.threat}</td>
                <td>{a.entry.business_criticality}</td>
                <td>
                  {a.mosca.shelf_life_years + a.mosca.migration_years} {a.mosca.inequality_holds ? ">" : "≤"} {a.mosca.crqc_years}
                </td>
                <td style={{ color: PRINT_SEVERITY[a.severity], fontWeight: 700 }}>
                  {a.risk_score.toFixed(0)} {a.severity}
                </td>
                <td>{a.entry.owner_team}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-5">
        <h2 className="report-h2">Prioritised remediation plan</h2>
        <ol className="space-y-1.5">
          {report.remediation_plan.slice(0, MAX_PLAN_ROWS).map((r) => (
            <li key={r.action} className="break-inside-avoid">
              <b>[{r.priority}]</b> {r.action}
              {r.due_by_year ? <span className="text-zinc-500"> (start by {r.due_by_year})</span> : null}
              {r.reference ? <span className="text-zinc-500"> · {r.reference}</span> : null}
            </li>
          ))}
        </ol>
        {report.remediation_plan.length > MAX_PLAN_ROWS ? (
          <p className="mt-2 text-[9pt] text-zinc-500">
            +{report.remediation_plan.length - MAX_PLAN_ROWS} further actions in the JSON export.
          </p>
        ) : null}
      </section>

      <section className="mt-5 break-inside-avoid">
        <h2 className="report-h2">Ownership</h2>
        <table className="report-table">
          <thead>
            <tr>
              <th>Team</th>
              <th>Assets</th>
              <th>Critical</th>
              <th>SNDL</th>
              <th>Mean risk</th>
            </tr>
          </thead>
          <tbody>
            {report.teams.map((t) => (
              <tr key={t.owner_team}>
                <td>{t.owner_team}</td>
                <td>{t.assets}</td>
                <td>{t.critical}</td>
                <td>{t.sndl_exposed}</td>
                <td>{t.mean_risk_score.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer className="mt-6 border-t border-zinc-300 pt-2 text-[8pt] text-zinc-500">
        Generated by QuantumShield India. Scoring: Mosca&apos;s inequality (X + Y &gt; Z) with NIST FIPS 203/204/205 target
        algorithms. Deterministic: the same inventory always yields the same report.
      </footer>
    </article>
  );
}

function Kpi({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="rounded border border-zinc-300 p-2.5">
      <p className="text-[8pt] uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="text-[14pt] font-bold" style={color ? { color } : undefined}>
        {value}
      </p>
      {sub ? <p className="text-[9pt] text-zinc-600">{sub}</p> : null}
    </div>
  );
}
