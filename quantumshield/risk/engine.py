"""Deterministic quantum risk engine built on Mosca's theorem.

Mosca's inequality: with X = years data must stay secret (retention),
Y = years to migrate, Z = years until a cryptographically relevant quantum
computer (CRQC), the organisation is already exposed when X + Y > Z.

Every number here is a pure function of the inputs (plus ``assessed_year``),
so identical CBOMs always produce identical reports.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Iterable

from quantumshield.config import get_settings
from quantumshield.risk.algorithms import classify_algorithm, classify_property
from quantumshield.risk.remediation import build_actions
from quantumshield.schemas.cbom import CBOMEntry
from quantumshield.schemas.risk import (
    AlgorithmProfile,
    AssetRisk,
    IndexComponents,
    MigrationUrgency,
    MoscaEvaluation,
    QuantumThreat,
    RemediationAction,
    RiskReport,
    SecurityProperty,
    Severity,
    TeamSummary,
)

SENSITIVITY_WEIGHT = {"Public": 0.2, "Internal": 0.5, "Confidential": 0.8, "Restricted": 1.0}
CRITICALITY_WEIGHT = {"Low": 0.4, "Medium": 0.6, "High": 0.85, "Mission-Critical": 1.0}
# Work already underway lowers urgency slightly; it does not remove algorithmic exposure.
STATUS_FACTOR = {"Not Started": 1.0, "In Review": 0.95, "PoC Stage": 0.85, "Migrated": 0.7}

# Impact blend per protected property: (sensitivity, criticality, time-urgency).
# Confidentiality is driven by how secret the data is; authenticity by how
# much the business depends on the signer being trusted.
IMPACT_WEIGHTS = {
    SecurityProperty.CONFIDENTIALITY: (0.40, 0.20, 0.40),
    SecurityProperty.AUTHENTICITY: (0.15, 0.45, 0.40),
    SecurityProperty.INTEGRITY: (0.20, 0.40, 0.40),
}

SNDL_ELIGIBLE = {QuantumThreat.SHOR_BROKEN, QuantumThreat.CLASSICALLY_BROKEN, QuantumThreat.UNKNOWN}
SYMMETRIC_FAMILIES = {"AES", "DES", "ChaCha20", "Legacy-Cipher"}
FORGERY_ELIGIBLE = {QuantumThreat.SHOR_BROKEN, QuantumThreat.CLASSICALLY_BROKEN}

# Score floors guarantee that a flagged condition can never be averaged away.
SNDL_FLOOR = 85.0
FORGERY_FLOOR = 70.0
CLASSICALLY_BROKEN_FLOOR = 70.0
GROVER_MOSCA_FLOOR = 60.0

INDEX_MEAN_WEIGHT = 0.65
INDEX_CRITICAL_WEIGHT = 0.35
MAX_PLAN_ACTIONS = 1_000

_PRIORITY_ORDER = {"P0": 0, "P1": 1, "P2": 2, "P3": 3}
_SEVERITIES: tuple[Severity, ...] = ("Critical", "High", "Medium", "Low", "Informational")


def severity_for(score: float) -> Severity:
    if score >= 80:
        return "Critical"
    if score >= 60:
        return "High"
    if score >= 35:
        return "Medium"
    if score >= 10:
        return "Low"
    return "Informational"


def vulnerability_weight(profile: AlgorithmProfile) -> float:
    """0..1: how much of the primitive's protection a quantum adversary removes."""
    match profile.threat:
        case QuantumThreat.SHOR_BROKEN | QuantumThreat.CLASSICALLY_BROKEN:
            return 1.0
        case QuantumThreat.UNKNOWN:
            return 0.7
        case QuantumThreat.GROVER_WEAKENED:
            # 64-bit post-Grover (AES-128) -> 0.75; 96-bit (AES-192) -> 0.4.
            pq = profile.post_quantum_security_bits or 64
            return round(min(0.75, max(0.2, 0.75 - (pq - 64) * (0.35 / 32))), 4)
        case QuantumThreat.GROVER_RESILIENT:
            return 0.05
        case QuantumThreat.PQC_NATIVE:
            return 0.0
    return 0.7  # pragma: no cover - exhaustive above


def evaluate_mosca(
    entry: CBOMEntry,
    profile: AlgorithmProfile,
    prop: SecurityProperty,
    crqc_years: int,
    assessed_year: int,
) -> MoscaEvaluation:
    x, y, z = entry.retention_years, entry.migration_estimate_years, crqc_years
    holds = x + y > z
    margin = z - (x + y)
    return MoscaEvaluation(
        shelf_life_years=x,
        migration_years=y,
        crqc_years=z,
        inequality_holds=holds,
        margin_years=margin,
        latest_safe_start_year=assessed_year + margin,
        # SNDL is a key-establishment problem; broken symmetric ciphers are handled as "retire now".
        sndl_exposed=holds
        and prop is SecurityProperty.CONFIDENTIALITY
        and profile.threat in SNDL_ELIGIBLE
        and profile.family not in SYMMETRIC_FAMILIES,
        forgery_exposed=holds and prop is SecurityProperty.AUTHENTICITY and profile.threat in FORGERY_ELIGIBLE,
    )


def score_asset(
    entry: CBOMEntry,
    profile: AlgorithmProfile,
    prop: SecurityProperty,
    mosca: MoscaEvaluation,
) -> tuple[float, list[str]]:
    findings: list[str] = [f"{profile.canonical_name}: {profile.note}"]
    vuln = vulnerability_weight(profile)

    if profile.threat is QuantumThreat.CLASSICALLY_BROKEN:
        urgency = 1.0  # exploitable today; the quantum timeline is irrelevant
    else:
        urgency = min(1.0, (mosca.shelf_life_years + mosca.migration_years) / mosca.crqc_years)

    w_sens, w_crit, w_urg = IMPACT_WEIGHTS[prop]
    impact = (
        w_sens * SENSITIVITY_WEIGHT[entry.data_sensitivity]
        + w_crit * CRITICALITY_WEIGHT[entry.business_criticality]
        + w_urg * urgency
    )
    score = 100.0 * vuln * impact * STATUS_FACTOR[entry.migration_status]

    if mosca.sndl_exposed:
        score = max(score, SNDL_FLOOR)
        findings.append(
            f"SNDL CRITICAL: Mosca X({mosca.shelf_life_years}) + Y({mosca.migration_years}) = "
            f"{mosca.shelf_life_years + mosca.migration_years} > Z({mosca.crqc_years}); "
            "data encrypted today is recoverable by a future CRQC."
        )
    if mosca.forgery_exposed:
        score = max(score, FORGERY_FLOOR)
        findings.append(
            f"Signature trust window X+Y={mosca.shelf_life_years + mosca.migration_years}y exceeds "
            f"Z={mosca.crqc_years}y: signatures become forgeable before they expire."
        )
    if profile.threat is QuantumThreat.CLASSICALLY_BROKEN:
        score = max(score, CLASSICALLY_BROKEN_FLOOR)
        findings.append("Algorithm is already insecure against classical attackers.")
    if profile.threat is QuantumThreat.GROVER_WEAKENED and mosca.inequality_holds and prop is SecurityProperty.CONFIDENTIALITY:
        score = max(score, GROVER_MOSCA_FLOOR)
        findings.append("Grover-weakened cipher protects data whose lifetime exceeds the CRQC horizon.")
    if mosca.inequality_holds and not (mosca.sndl_exposed or mosca.forgery_exposed) and vuln <= 0.05:
        findings.append("Mosca inequality holds, but the primitive is quantum-resistant; no SNDL exposure.")
    if entry.migration_status == "Migrated" and vuln >= 0.5:
        findings.append("Inventory marked 'Migrated' yet lists a quantum-vulnerable algorithm.")

    return round(min(100.0, score), 2), findings


def assess_entry(entry: CBOMEntry, crqc_years: int, assessed_year: int) -> AssetRisk:
    profile = classify_algorithm(entry.algorithm)
    prop = classify_property(profile, entry.use_case)
    mosca = evaluate_mosca(entry, profile, prop, crqc_years, assessed_year)
    score, findings = score_asset(entry, profile, prop, mosca)
    severity = severity_for(score)
    return AssetRisk(
        entry=entry,
        algorithm_profile=profile,
        security_property=prop,
        mosca=mosca,
        risk_score=score,
        severity=severity,
        findings=findings,
        remediation=build_actions(entry, profile, prop, mosca, severity),
    )


_VULNERABLE = {
    QuantumThreat.SHOR_BROKEN, QuantumThreat.CLASSICALLY_BROKEN, QuantumThreat.GROVER_WEAKENED, QuantumThreat.UNKNOWN
}


def migration_urgency(assets: list[AssetRisk], qei: float) -> MigrationUrgency:
    """Map the portfolio to an urgency tier. Thresholds mirror the severity bands so the tiers stay explainable."""
    sndl = sum(a.mosca.sndl_exposed for a in assets)
    critical = sum(a.severity == "Critical" for a in assets)
    backlog = sum(
        a.entry.migration_estimate_years
        for a in assets
        if a.algorithm_profile.threat in _VULNERABLE and a.entry.migration_status != "Migrated"
    )
    if sndl or qei >= 60:
        reason = f"{sndl} asset(s) already exposed to Store-Now-Decrypt-Later" if sndl else f"QEI {qei} is High"
        return MigrationUrgency(
            tier=1, label="Tier 1: Immediate", horizon="Start within 0-6 months",
            budget_band="Dedicated, board-sponsored PQC programme budget",
            rationale=f"{reason}; data being harvested today outlives the CRQC horizon.",
            backlog_system_years=backlog,
        )
    if critical or qei >= 35:
        return MigrationUrgency(
            tier=2, label="Tier 2: Planned", horizon="Start within 6-18 months",
            budget_band="Ring-fenced project budget inside the security roadmap",
            rationale=f"{critical} Critical asset(s) and QEI {qei}; no SNDL exposure yet, but migrations take years.",
            backlog_system_years=backlog,
        )
    return MigrationUrgency(
        tier=3, label="Tier 3: Monitor", horizon="Plan within 18-36 months",
        budget_band="Business-as-usual security budget plus crypto-agility work",
        rationale=f"QEI {qei} with no Critical assets; keep the CBOM current and track NIST deadlines.",
        backlog_system_years=backlog,
    )


def _plan(assets: Iterable[AssetRisk]) -> list[RemediationAction]:
    seen: set[str] = set()
    plan: list[RemediationAction] = []
    for asset in assets:
        for action in asset.remediation:
            if action.action not in seen:
                seen.add(action.action)
                plan.append(action)
    plan.sort(key=lambda a: (_PRIORITY_ORDER[a.priority], a.due_by_year if a.due_by_year is not None else 10**6))
    return plan[:MAX_PLAN_ACTIONS]


def _teams(assets: list[AssetRisk]) -> list[TeamSummary]:
    grouped: dict[str, list[AssetRisk]] = defaultdict(list)
    for a in assets:
        grouped[a.entry.owner_team].append(a)
    summaries = [
        TeamSummary(
            owner_team=team,
            assets=len(items),
            critical=sum(a.severity == "Critical" for a in items),
            sndl_exposed=sum(a.mosca.sndl_exposed for a in items),
            mean_risk_score=round(sum(a.risk_score for a in items) / len(items), 2),
        )
        for team, items in grouped.items()
    ]
    return sorted(summaries, key=lambda t: (-t.mean_risk_score, t.owner_team))


def assess(
    entries: Iterable[CBOMEntry],
    *,
    crqc_years: int | None = None,
    assessed_year: int | None = None,
) -> RiskReport:
    z = crqc_years if crqc_years is not None else get_settings().default_crqc_years
    if z < 1:
        raise ValueError("crqc_years (Mosca Z) must be at least 1")
    year = assessed_year if assessed_year is not None else datetime.now(timezone.utc).year

    assets = [assess_entry(e, z, year) for e in entries]
    if not assets:
        raise ValueError("At least one CBOM entry is required")

    # Criticality-weighted mean so a mission-critical gap is not diluted by
    # dozens of low-value internal tools; plus a term for the share of
    # Critical assets so the index cannot look healthy while P0s are open.
    weights = [CRITICALITY_WEIGHT[a.entry.business_criticality] for a in assets]
    weighted_mean = sum(w * a.risk_score for w, a in zip(weights, assets)) / sum(weights)
    critical_ratio = sum(a.severity == "Critical" for a in assets) / len(assets)
    qei = round(min(100.0, INDEX_MEAN_WEIGHT * weighted_mean + INDEX_CRITICAL_WEIGHT * 100 * critical_ratio), 1)

    assets.sort(key=lambda a: (-a.risk_score, a.entry.app_name))
    severity_counts = Counter(a.severity for a in assets)
    threat_counts = Counter(a.algorithm_profile.threat.value for a in assets)

    return RiskReport(
        quantum_exposure_index=qei,
        exposure_band=severity_for(qei),
        crqc_years=z,
        assessed_year=year,
        total_assets=len(assets),
        severity_counts={s: severity_counts.get(s, 0) for s in _SEVERITIES},
        threat_counts=dict(sorted(threat_counts.items())),
        sndl_exposed_assets=sum(a.mosca.sndl_exposed for a in assets),
        index_components=IndexComponents(
            weighted_mean_asset_score=round(weighted_mean, 2),
            critical_asset_ratio=round(critical_ratio, 4),
            formula=f"QEI = {INDEX_MEAN_WEIGHT} x criticality-weighted mean score "
            f"+ {INDEX_CRITICAL_WEIGHT} x 100 x share of Critical assets",
        ),
        migration_urgency=migration_urgency(assets, qei),
        assets=assets,
        teams=_teams(assets),
        remediation_plan=_plan(assets),
    )
