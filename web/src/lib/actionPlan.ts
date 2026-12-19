import type { AssetRisk, RiskReport } from "@/lib/api";

/*
 * Downloadable migration action plans, generated in the browser from a real RiskReport.
 * Nothing is uploaded. CSV cells are guarded against spreadsheet formula injection.
 */

const PRIORITY_RANK: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** The first (most urgent) action for an asset, if any. */
function topAction(a: AssetRisk) {
  return [...a.remediation].sort((x, y) => (PRIORITY_RANK[x.priority] ?? 9) - (PRIORITY_RANK[y.priority] ?? 9))[0] ?? null;
}

/** Assets ordered for action: priority, then risk score. */
export function prioritisedAssets(report: RiskReport): AssetRisk[] {
  return [...report.assets].sort((a, b) => {
    const pa = PRIORITY_RANK[topAction(a)?.priority ?? "P3"] ?? 9;
    const pb = PRIORITY_RANK[topAction(b)?.priority ?? "P3"] ?? 9;
    return pa - pb || b.risk_score - a.risk_score;
  });
}

/** Neutralise cells a spreadsheet would execute as formulas (=, +, -, @, tab, CR). */
export function safeCell(value: unknown): string {
  let v = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function actionPlanCsv(report: RiskReport): string {
  const head = [
    "priority",
    "application",
    "algorithm",
    "use_case",
    "owner_team",
    "severity",
    "risk_score",
    "harvest_now_exposed",
    "mosca_margin_years",
    "recommended_action",
    "target_algorithm",
    "due_by_year",
  ];
  const rows = prioritisedAssets(report).map((a) => {
    const act = topAction(a);
    return [
      act?.priority ?? "",
      a.entry.app_name,
      a.entry.algorithm,
      a.entry.use_case,
      a.entry.owner_team,
      a.severity,
      a.risk_score,
      a.mosca.sndl_exposed ? "yes" : "no",
      a.mosca.margin_years,
      act?.action ?? "No action needed",
      act?.target_algorithm ?? "",
      act?.due_by_year ?? "",
    ];
  });
  return [head, ...rows].map((r) => r.map(safeCell).join(",")).join("\r\n") + "\r\n";
}

const md = (v: unknown) => String(v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

export function actionPlanMarkdown(report: RiskReport, sourceName: string, generatedAt: Date): string {
  const assets = prioritisedAssets(report);
  const lines: string[] = [];
  lines.push(`# Quantum migration action plan`);
  lines.push("");
  lines.push(`Source: ${md(sourceName)} · generated ${generatedAt.toISOString().slice(0, 10)} by QuantumShield India`);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push(`- Quantum Exposure Index: **${report.quantum_exposure_index} / 100** (${report.exposure_band})`);
  lines.push(`- Assets assessed: ${report.total_assets}; exposed to harvest-now-decrypt-later: ${report.sndl_exposed_assets}`);
  lines.push(`- Migration urgency: **Tier ${report.migration_urgency.tier}: ${report.migration_urgency.label}** (${report.migration_urgency.horizon})`);
  lines.push(`- ${md(report.migration_urgency.rationale)}`);
  lines.push("");
  lines.push("## Actions, in order");
  lines.push("");
  lines.push("| # | Priority | Application | Algorithm | Owner | Action | Due by |");
  lines.push("|---|---|---|---|---|---|---|");
  assets.forEach((a, i) => {
    const act = topAction(a);
    lines.push(
      `| ${i + 1} | ${act?.priority ?? "-"} | ${md(a.entry.app_name)} | ${md(a.entry.algorithm)} | ${md(a.entry.owner_team)} | ${md(act?.action ?? "No action needed")} | ${act?.due_by_year ?? "-"} |`,
    );
  });
  lines.push("");
  lines.push("## Why each asset is ranked where it is");
  lines.push("");
  for (const a of assets.filter((x) => x.remediation.length)) {
    lines.push(`### ${md(a.entry.app_name)} (${md(a.entry.algorithm)})`);
    lines.push("");
    lines.push(
      `Mosca: shelf life X = ${a.mosca.shelf_life_years} yrs, migration Y = ${a.mosca.migration_years} yrs, years to quantum computer Z = ${a.mosca.crqc_years}. ` +
        `X + Y ${a.mosca.inequality_holds ? ">" : "≤"} Z (margin ${a.mosca.margin_years} yrs). Risk score ${a.risk_score} (${a.severity}).`,
    );
    for (const f of a.findings) lines.push(`- ${md(f)}`);
    const act = topAction(a);
    if (act?.steps.length) {
      lines.push("");
      lines.push("Steps:");
      act.steps.forEach((s, i) => lines.push(`${i + 1}. ${md(s)}`));
    }
    lines.push("");
  }
  lines.push("## Assumptions and limitations");
  lines.push("");
  lines.push(`- Years until a cryptographically relevant quantum computer (Z): **${report.crqc_years}**. This is an assumption, not a prediction.`);
  lines.push(`- Assessment year: ${report.assessed_year}.`);
  lines.push(`- Index formula: ${md(report.index_components.formula)}`);
  lines.push("- This plan covers only the rows in the uploaded inventory. It does not scan or discover your infrastructure.");
  lines.push("- Scores are deterministic: the same inventory and assumptions always produce the same plan.");
  lines.push("");
  return lines.join("\n");
}

export function download(text: string, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
