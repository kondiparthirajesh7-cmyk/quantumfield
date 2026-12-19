"""FastAPI application factory and error mapping."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

from quantumshield import __version__
from quantumshield.api.routes import router
from quantumshield.cbom.parser import CBOMParseError
from quantumshield.crypto.demo import PQCDemoError
from quantumshield.crypto.kem import get_backend
from quantumshield.crypto.mlkem import MLKEMError
from quantumshield.crypto.primitives import AEADAuthenticationError

log = logging.getLogger("quantumshield")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Run the KEM self-test at startup: fail fast rather than on the first request.
    backend = get_backend()
    log.info("QuantumShield %s ready (ML-KEM backend: %s)", __version__, backend.name)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="QuantumShield India API",
        version=__version__,
        description="Post-quantum cryptographic readiness: CBOM ingestion, Mosca risk scoring, live ML-KEM demo.",
        lifespan=lifespan,
    )
    app.include_router(router)

    @app.exception_handler(CBOMParseError)
    async def _cbom_error(_: Request, exc: CBOMParseError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"detail": {"message": exc.message, "errors": [e.model_dump() for e in exc.errors]}},
        )

    @app.exception_handler(MLKEMError)
    async def _mlkem_error(_: Request, exc: MLKEMError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @app.exception_handler(AEADAuthenticationError)
    async def _aead_error(_: Request, exc: AEADAuthenticationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={
                "detail": "Decryption failed: AES-256-GCM tag did not verify. Either the decapsulation key does "
                "not match the public key Bob used (ML-KEM implicit rejection produced an unrelated secret), or "
                "the KEM ciphertext, nonce, AEAD ciphertext, tag or AAD was modified in transit."
            },
        )

    @app.exception_handler(ValueError)
    async def _value_error(_: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @app.exception_handler(PQCDemoError)
    async def _demo_error(_: Request, exc: PQCDemoError) -> JSONResponse:
        log.error("PQC demo invariant failed: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Cryptographic self-check failed; the exchange was aborted."},
        )

    @app.get("/health", tags=["ops"])
    async def health() -> dict[str, str]:
        return {"status": "ok", "version": __version__, "kem_backend": get_backend().name}

    return app


app = create_app()
