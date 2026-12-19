"""Runtime settings, read once from environment variables (prefix ``QS_``)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise RuntimeError(f"Environment variable {name} must be an integer, got {raw!r}") from exc


@dataclass(frozen=True, slots=True)
class Settings:
    # Mosca's Z: estimated years until a cryptographically relevant quantum computer.
    default_crqc_years: int = 7
    max_csv_bytes: int = 5 * 1024 * 1024
    max_csv_rows: int = 50_000
    max_demo_plaintext_bytes: int = 64 * 1024
    max_benchmark_iterations: int = 50


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings(
        default_crqc_years=_env_int("QS_DEFAULT_CRQC_YEARS", 7),
        max_csv_bytes=_env_int("QS_MAX_CSV_BYTES", 5 * 1024 * 1024),
        max_csv_rows=_env_int("QS_MAX_CSV_ROWS", 50_000),
        max_demo_plaintext_bytes=_env_int("QS_MAX_DEMO_PLAINTEXT_BYTES", 64 * 1024),
        max_benchmark_iterations=_env_int("QS_MAX_BENCHMARK_ITERATIONS", 50),
    )
