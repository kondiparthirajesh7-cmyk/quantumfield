"""Cryptographic Bill of Materials (CBOM) data contracts."""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

DataSensitivity = Literal["Public", "Internal", "Confidential", "Restricted"]
BusinessCriticality = Literal["Low", "Medium", "High", "Mission-Critical"]
MigrationStatus = Literal["Not Started", "In Review", "PoC Stage", "Migrated"]

NonEmptyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]

# Years are bounded to catch unit mistakes (e.g. months entered as years).
Years = Annotated[int, Field(ge=0, le=100)]


def _canon(value: str) -> str:
    """Lower-case and drop separators so 'mission critical' == 'Mission-Critical'."""
    return re.sub(r"[\s_\-]+", "", value).lower()


def _literal_lookup(literal: Any, aliases: dict[str, str] | None = None) -> dict[str, str]:
    table = {_canon(v): v for v in get_args(literal)}
    for alias, target in (aliases or {}).items():
        table[_canon(alias)] = target
    return table


_SENSITIVITY = _literal_lookup(DataSensitivity, {"secret": "Restricted", "pii": "Confidential"})
_CRITICALITY = _literal_lookup(BusinessCriticality, {"critical": "Mission-Critical", "missioncrit": "Mission-Critical"})
_STATUS = _literal_lookup(
    MigrationStatus,
    {"notstarted": "Not Started", "todo": "Not Started", "poc": "PoC Stage", "pilot": "PoC Stage", "done": "Migrated"},
)


def _coerce_literal(value: Any, table: dict[str, str]) -> Any:
    # Unknown values fall through unchanged so Pydantic reports the allowed set.
    if isinstance(value, str):
        return table.get(_canon(value), value.strip())
    return value


def _coerce_int(value: Any) -> Any:
    """Accept '5', ' 5 ', '5.0' from spreadsheets; reject '5.5' and booleans."""
    if isinstance(value, bool):
        raise ValueError("must be an integer number of years")
    if isinstance(value, float):
        if not value.is_integer():
            raise ValueError("must be a whole number of years")
        return int(value)
    if isinstance(value, str):
        text = value.strip()
        if text == "":
            raise ValueError("is required")
        try:
            number = float(text)
        except ValueError:
            raise ValueError(f"must be an integer number of years, got {text!r}") from None
        if not number.is_integer():
            raise ValueError(f"must be a whole number of years, got {text!r}")
        return int(number)
    return value


class CBOMEntry(BaseModel):
    """One cryptographic asset in an enterprise CBOM."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, frozen=True)

    app_name: NonEmptyStr
    algorithm: NonEmptyStr = Field(examples=["RSA-2048", "ECDH-P256", "AES-256", "ML-KEM-768"])
    use_case: NonEmptyStr = Field(examples=["Key Exchange", "Digital Signature", "Data At Rest", "Data In Transit"])
    data_sensitivity: DataSensitivity
    retention_years: Years = Field(description="Years this data must remain confidential (Mosca X).")
    migration_estimate_years: Years = Field(description="Years needed to migrate this system (Mosca Y).")
    business_criticality: BusinessCriticality
    owner_team: NonEmptyStr
    migration_status: MigrationStatus

    @field_validator("data_sensitivity", mode="before")
    @classmethod
    def _norm_sensitivity(cls, v: Any) -> Any:
        return _coerce_literal(v, _SENSITIVITY)

    @field_validator("business_criticality", mode="before")
    @classmethod
    def _norm_criticality(cls, v: Any) -> Any:
        return _coerce_literal(v, _CRITICALITY)

    @field_validator("migration_status", mode="before")
    @classmethod
    def _norm_status(cls, v: Any) -> Any:
        return _coerce_literal(v, _STATUS)

    @field_validator("retention_years", "migration_estimate_years", mode="before")
    @classmethod
    def _norm_years(cls, v: Any) -> Any:
        return _coerce_int(v)


CBOM_FIELDS: tuple[str, ...] = tuple(CBOMEntry.model_fields)


class RowError(BaseModel):
    line: int = Field(description="1-based physical line in the CSV (header is line 1).")
    column: str | None = None
    value: str | None = None
    message: str


class ParseResult(BaseModel):
    entries: list[CBOMEntry]
    errors: list[RowError] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    total_rows: int = Field(description="Data rows read, excluding the header and blank lines.")
    valid_rows: int
    invalid_rows: int
