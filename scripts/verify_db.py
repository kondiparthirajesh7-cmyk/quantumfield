"""Verify the InsForge database from the point of view of an anonymous visitor.

Uses only the PUBLIC anon key (the same key the website ships), so it proves what any
person on the internet can and cannot do. Run from the repo root:

    .venv/Scripts/python scripts/verify_db.py

Test rows it creates are listed at the end so they can be removed with the admin CLI.
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ENV_FILE = Path(__file__).resolve().parent.parent / "web" / ".env.local"


def load_env() -> tuple[str, str]:
    env = {}
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip()
    return env["NEXT_PUBLIC_INSFORGE_URL"].rstrip("/"), env["NEXT_PUBLIC_INSFORGE_ANON_KEY"]


BASE, ANON = load_env()


def call(method: str, path: str, body: object | None = None) -> tuple[int, object]:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{BASE}{path}", data=data, method=method)
    req.add_header("Authorization", f"Bearer {ANON}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode()
            return resp.status, (json.loads(raw) if raw.strip() else None)
    except urllib.error.HTTPError as err:
        raw = err.read().decode()
        try:
            return err.code, json.loads(raw)
        except json.JSONDecodeError:
            return err.code, raw


results: list[tuple[bool, str, str]] = []


def check(name: str, ok: bool, detail: object = "") -> None:
    results.append((ok, name, str(detail)[:160]))


def allowed(status: int) -> bool:
    return 200 <= status < 300


def rejected(status: int, body: object = None) -> bool:
    """Refused by the database (constraint, privilege, RLS).

    PostgREST reports Postgres' "permission denied" (SQLSTATE 42501) as HTTP 401 for the anon role.
    A 401 for any other reason (e.g. an invalid key) would make every "denied" check pass vacuously,
    so a 401 only counts when it carries 42501.
    """
    if status == 401:
        return isinstance(body, dict) and body.get("code") == "42501"
    return 400 <= status < 500


def is_empty_or_denied(status: int, body: object) -> bool:
    # A forbidden read/write is either a refusal, or (PostgREST with RLS) an empty result.
    return rejected(status, body) or (allowed(status) and body in ([], None))


s, b = call("POST", "/api/database/rpc/quiz_stats")
if s == 401:
    sys.exit(f"The anon key in {ENV_FILE} was rejected (401): {b}")


VALID_QUIZ = {"score": 4, "total": 5, "results": [True, True, False, True, True], "tier": "Quantum-Aware Defender"}
VALID_RUN = {
    "outcome": "verified", "kem_backend": "verify-script", "public_key_bytes": 1184, "ciphertext_bytes": 1088,
    "keygen_ms": 2.5, "encapsulate_ms": 3.1, "decapsulate_ms": 4.2,
}

# ---------------------------------------------------------------- quiz_attempts
s, b = call("POST", "/api/database/records/quiz_attempts", [VALID_QUIZ])
check("anon can submit a quiz attempt", allowed(s), (s, b))
s, b = call("POST", "/api/database/records/quiz_attempts", [{**VALID_QUIZ, "score": 5}])
check("score that contradicts results is rejected", rejected(s, b), (s, b))
s, b = call("POST", "/api/database/records/quiz_attempts", [{**VALID_QUIZ, "tier": "Hacker"}])
check("unknown tier is rejected", rejected(s, b), (s, b))
s, b = call("POST", "/api/database/records/quiz_attempts", [{**VALID_QUIZ, "created_at": "2000-01-01T00:00:00Z"}])
check("anon cannot set created_at (rate-limit bypass)", rejected(s, b), (s, b))
s, b = call("GET", "/api/database/records/quiz_attempts?select=id,score&limit=5")
check("raw quiz rows are not readable", is_empty_or_denied(s, b), (s, b))
s, b = call("PATCH", "/api/database/records/quiz_attempts?score=gte.0", {"score": 0})
check("anon cannot update quiz rows", is_empty_or_denied(s, b), (s, b))
s, b = call("DELETE", "/api/database/records/quiz_attempts?score=gte.0")
check("anon cannot delete quiz rows", is_empty_or_denied(s, b), (s, b))
s, b = call("POST", "/api/database/rpc/quiz_stats")
check("quiz_stats() returns aggregates", allowed(s) and isinstance(b, dict) and b.get("attempts", 0) >= 1, (s, b))

# ---------------------------------------------------------------- pqc_lab_runs
s, b = call("POST", "/api/database/records/pqc_lab_runs", [VALID_RUN])
check("anon can submit a PQC lab run", allowed(s), (s, b))
s, b = call("POST", "/api/database/records/pqc_lab_runs", [{**VALID_RUN, "outcome": "pwned"}])
check("invalid lab outcome is rejected", rejected(s, b), (s, b))
s, b = call("POST", "/api/database/records/pqc_lab_runs", [{**VALID_RUN, "keygen_ms": -1}])
check("negative timing is rejected", rejected(s, b), (s, b))
s, b = call("GET", "/api/database/records/pqc_lab_runs?select=id&limit=5")
check("raw lab rows are not readable", is_empty_or_denied(s, b), (s, b))
s, b = call("POST", "/api/database/rpc/pqc_lab_stats")
check("pqc_lab_stats() returns aggregates", allowed(s) and isinstance(b, dict) and b.get("runs", 0) >= 1, (s, b))

# ---------------------------------------------------------------- shared_reports
report_id = str(uuid.uuid4())
report = {"quantum_exposure_index": 52.3, "total_assets": 1, "assets": [], "note": "verify-script"}
row = {"id": report_id, "source_name": "verify-script.csv", "crqc_years": 7, "total_assets": 1,
       "exposure_index": 52.3, "report": report}
s, b = call("POST", "/api/database/records/shared_reports", [row])
check("anon can share a report", allowed(s), (s, b))
s, b = call("POST", "/api/database/records/shared_reports", [row])
check("an existing report id cannot be overwritten", rejected(s, b), (s, b))
s, b = call("POST", "/api/database/rpc/get_shared_report", {"report_id": report_id})
check("report is readable by its link id", allowed(s) and isinstance(b, dict) and b.get("id") == report_id, (s, b))
s, b = call("POST", "/api/database/rpc/get_shared_report", {"report_id": str(uuid.uuid4())})
check("unknown report id returns nothing", allowed(s) and b is None, (s, b))
s, b = call("GET", "/api/database/records/shared_reports?select=id,source_name&limit=5")
check("reports cannot be listed / enumerated", is_empty_or_denied(s, b), (s, b))
big = {**row, "id": str(uuid.uuid4()), "report": {"blob": "x" * 600_000}}
s, b = call("POST", "/api/database/records/shared_reports", [big])
check("oversized report (>512 KB) is rejected", rejected(s, b), (s, b))
s, b = call("PATCH", f"/api/database/records/shared_reports?id=eq.{report_id}", {"source_name": "tampered"})
check("anon cannot edit a shared report", is_empty_or_denied(s, b), (s, b))
s, b = call("POST", "/api/database/rpc/get_shared_report", {"report_id": report_id})
check("shared report is unchanged after the edit attempt", isinstance(b, dict) and b.get("source_name") == "verify-script.csv", b)

# ---------------------------------------------------------------- no accounts
# The site has no login; sign-up is disabled in insforge.toml so nobody can mint accounts.
s, b = call("POST", "/api/auth/users", {"email": f"verify-{uuid.uuid4().hex[:8]}@example.invalid", "password": "Verify-Only-123"})
check("public sign-up is disabled", not allowed(s), (s, b))

# ---------------------------------------------------------------- summary
width = max(len(n) for _, n, _ in results)
for ok, name, detail in results:
    print(f"{'PASS' if ok else 'FAIL'}  {name.ljust(width)}  {'' if ok else detail}")
passed = sum(ok for ok, _, _ in results)
print(f"\n{passed}/{len(results)} checks passed")
print(f"TEST_REPORT_ID={report_id}")
sys.exit(0 if passed == len(results) else 1)
