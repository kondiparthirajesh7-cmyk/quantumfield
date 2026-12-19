"""HTTP routes: CBOM ingestion, risk assessment, live PQC demo."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status
from fastapi.concurrency import run_in_threadpool

from quantumshield.cbom.parser import parse_cbom_csv
from quantumshield import __version__
from quantumshield.config import get_settings
from quantumshield.crypto.kem import get_backend
from quantumshield.crypto import pipeline
from quantumshield.crypto.demo import run_demo
from quantumshield.risk.engine import assess
from quantumshield.schemas.cbom import ParseResult
from quantumshield.schemas.pipeline import (
    DecapsulateRequest,
    DecapsulateResponse,
    EncapsulateRequest,
    EncapsulateResponse,
    KeyExchangeComparison,
    KeygenResponse,
)
from quantumshield.schemas.pqc import PQCDemoRequest, PQCDemoResponse
from quantumshield.schemas.risk import RiskAssessmentRequest, RiskReport

router = APIRouter(prefix="/api")

CrqcYears = Annotated[int | None, Query(ge=1, le=50, description="Mosca Z override (default 7).")]
Strict = Annotated[bool, Query(description="Reject the whole file if any row is invalid.")]


@router.get("/health", tags=["ops"])
async def api_health() -> dict[str, str]:
    """Same as /health, but under /api so the web app can reach it through its proxy."""
    return {"status": "ok", "version": __version__, "kem_backend": get_backend().name}


async def _read_upload(file: UploadFile) -> bytes:
    limit = get_settings().max_csv_bytes
    # Read one byte past the limit so oversize uploads fail without buffering everything.
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"CSV exceeds {limit} bytes")
    return data


@router.post("/cbom/parse", response_model=ParseResult, tags=["cbom"])
async def parse_cbom(file: Annotated[UploadFile, File(description="CBOM CSV (UTF-8)")], strict: Strict = False):
    data = await _read_upload(file)
    return await run_in_threadpool(parse_cbom_csv, data, strict=strict)


@router.post("/risk/assess", response_model=RiskReport, tags=["risk"])
async def assess_entries(body: RiskAssessmentRequest):
    return await run_in_threadpool(assess, body.entries, crqc_years=body.crqc_years)


@router.post("/risk/assess-csv", response_model=RiskReport, tags=["risk"])
async def assess_csv(
    file: Annotated[UploadFile, File(description="CBOM CSV (UTF-8)")],
    crqc_years: CrqcYears = None,
    strict: Strict = False,
):
    data = await _read_upload(file)
    parsed = await run_in_threadpool(parse_cbom_csv, data, strict=strict)
    if not parsed.entries:
        raise HTTPException(
            422,
            {"message": "No valid CBOM rows to assess.", "errors": [e.model_dump() for e in parsed.errors]},
        )
    return await run_in_threadpool(assess, parsed.entries, crqc_years=crqc_years)


@router.get("/pqc/demo", response_model=PQCDemoResponse, response_model_exclude_none=True, tags=["pqc"])
async def pqc_demo_get(
    plaintext: Annotated[str | None, Query(min_length=1)] = None,
    iterations: Annotated[int, Query(ge=1)] = 1,
    compare_rsa: bool = False,
    reveal_secrets: bool = False,
):
    req = PQCDemoRequest(iterations=iterations, compare_rsa=compare_rsa, reveal_secrets=reveal_secrets)
    if plaintext is not None:
        req = req.model_copy(update={"plaintext": plaintext})
    # CPU-bound crypto: keep it off the event loop.
    return await run_in_threadpool(run_demo, req)


@router.post("/pqc/demo", response_model=PQCDemoResponse, response_model_exclude_none=True, tags=["pqc"])
async def pqc_demo_post(body: PQCDemoRequest):
    return await run_in_threadpool(run_demo, body)


# --- Step-by-step pipeline: one call per party action. CPU-bound, so off the event loop. ---


@router.post("/pqc/keygen", response_model=KeygenResponse, tags=["pqc-pipeline"])
async def pqc_keygen():
    """Alice generates an ML-KEM-768 key pair (public key + 64-byte private seed)."""
    return await run_in_threadpool(pipeline.keygen)


@router.post("/pqc/encapsulate", response_model=EncapsulateResponse, tags=["pqc-pipeline"])
async def pqc_encapsulate(body: EncapsulateRequest):
    """Bob encapsulates to Alice's public key, derives an AES-256 key and encrypts his message."""
    return await run_in_threadpool(pipeline.encapsulate, body)


@router.post("/pqc/decapsulate", response_model=DecapsulateResponse, tags=["pqc-pipeline"])
async def pqc_decapsulate(body: DecapsulateRequest):
    """Alice recovers the shared secret, derives the same AES key and decrypts Bob's message."""
    return await run_in_threadpool(pipeline.decapsulate, body)


@router.get("/pqc/compare", response_model=KeyExchangeComparison, tags=["pqc-pipeline"])
async def pqc_compare():
    """Live ECDH P-256 vs ML-KEM-768 size and latency comparison."""
    return await run_in_threadpool(pipeline.compare_key_exchange)
