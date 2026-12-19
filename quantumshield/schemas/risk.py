"""Risk engine output contracts."""

from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field

from quantumshield.schemas.cbom import CBOMEntry


class QuantumThreat(str, Enum):
    SHOR_BROKEN = "Shor-Broken"            # public-key math falls completely to Shor
    GROVER_WEAKENED = "Grover-Weakened"    # effective security halved below 128 bits
    GROVER_RESILIENT = "Grover-Resilient"  # >=128-bit post-Grover security
    CLASSICALLY_BROKEN = "Classically-Broken"  # already unsafe today (SHA-1, 3DES, MD5, RSA-1024)
    PQC_NATIVE = "PQC-Native"              # NIST FIPS 203/204/205
    UNKNOWN = "Unknown"


class SecurityProperty(str, Enum):
    CONFIDENTIALITY = "Confidentiality"  # key exchange, encryption: exposed to harvest-now-decrypt-later
    AUTHENTICITY = "Authenticity"        # signatures: exposed to forgery once a CRQC exists
    INTEGRITY = "Integrity"              # hashing / MACs


Severity = Literal["Critical", "High", "Medium", "Low", "Informational"]
Priority = Literal["P0", "P1", "P2", "P3"]


class AlgorithmProfile(BaseModel):
    input: str
    family: str
    canonical_name: str
    threat: QuantumThreat
    algorithm_risk: Literal["Critical", "High", "Medium", "Low", "Safe"] = Field(
        description="Intrinsic quantum risk of the primitive alone, before business context."
    )
    classical_security_bits: int | None = None
    post_quantum_security_bits: int | None = Field(
        default=None, description="Estimated security against the best known quantum attack."
    )
    note: str


class MoscaEvaluation(BaseModel):
    """Mosca's inequality: data is at risk if X + Y > Z."""

    shelf_life_years: int = Field(description="X: retention_years")
    migration_years: int = Field(description="Y: migration_estimate_years")
    crqc_years: int = Field(description="Z: years until a cryptographically relevant quantum computer")
    inequality_holds: bool = Field(description="True when X + Y > Z")
    margin_years: int = Field(description="Z - (X + Y); negative means already too late by that many years")
    latest_safe_start_year: int = Field(description="Calendar year migration must begin to satisfy X + Y <= Z")
    sndl_exposed: bool = Field(
        description="Store-Now-Decrypt-Later: inequality holds AND confidentiality rests on a quantum-vulnerable primitive"
    )
    forgery_exposed: bool = Field(
        description="Signature migration (Y) will not finish before a CRQC (Z) for a Shor-broken signature"
    )


class RemediationAction(BaseModel):
    priority: Priority
    action: str
    rationale: str
    target_algorithm: str | None = None
    reference: str | None = None
    due_by_year: int | None = None
    steps: list[str] = Field(default_factory=list, description="Implementation playbook, in order.")


class AssetRisk(BaseModel):
    entry: CBOMEntry
    algorithm_profile: AlgorithmProfile
    security_property: SecurityProperty
    mosca: MoscaEvaluation
    risk_score: float = Field(ge=0, le=100)
    severity: Severity
    findings: list[str]
    remediation: list[RemediationAction]


class IndexComponents(BaseModel):
    weighted_mean_asset_score: float
    critical_asset_ratio: float
    formula: str


class TeamSummary(BaseModel):
    owner_team: str
    assets: int
    critical: int
    sndl_exposed: int
    mean_risk_score: float


class MigrationUrgency(BaseModel):
    tier: Literal[1, 2, 3]
    label: str
    horizon: str
    budget_band: str
    rationale: str
    backlog_system_years: int = Field(
        description="Sum of migration_estimate_years for quantum-vulnerable assets not yet migrated."
    )


class RiskReport(BaseModel):
    quantum_exposure_index: float = Field(ge=0, le=100)
    exposure_band: Severity
    crqc_years: int
    assessed_year: int
    total_assets: int
    severity_counts: dict[str, int]
    threat_counts: dict[str, int]
    sndl_exposed_assets: int
    index_components: IndexComponents
    migration_urgency: MigrationUrgency
    assets: list[AssetRisk] = Field(description="Sorted by risk_score, highest first.")
    teams: list[TeamSummary]
    remediation_plan: list[RemediationAction] = Field(description="De-duplicated, ordered by priority.")


class RiskAssessmentRequest(BaseModel):
    entries: list[CBOMEntry] = Field(min_length=1, max_length=50_000)
    crqc_years: int | None = Field(default=None, ge=1, le=50, description="Override Mosca Z (default 7).")
