"""ML-KEM-768 backend selection.

Prefers the Rust-backed ``fips203`` package when installed; otherwise uses the
bundled FIPS 203 reference implementation. Every candidate must pass a
known-good round-trip self-test before it is trusted.
"""

from __future__ import annotations

import hmac
import logging
from functools import lru_cache
from typing import Protocol

from quantumshield.crypto import mlkem

log = logging.getLogger(__name__)

PARAMS = mlkem.ML_KEM_768


class KEMBackend(Protocol):
    name: str

    def keygen(self) -> tuple[bytes, bytes]:
        """Return (encapsulation_key, decapsulation_key)."""

    def encaps(self, ek: bytes) -> tuple[bytes, bytes]:
        """Return (shared_secret, ciphertext)."""

    def decaps(self, dk: bytes, ct: bytes) -> bytes:
        """Return shared_secret."""


class ReferenceBackend:
    name = "quantumshield-reference (pure Python, FIPS 203)"

    def keygen(self) -> tuple[bytes, bytes]:
        return mlkem.keygen(PARAMS)

    def encaps(self, ek: bytes) -> tuple[bytes, bytes]:
        return mlkem.encaps(ek, PARAMS)

    def decaps(self, dk: bytes, ct: bytes) -> bytes:
        return mlkem.decaps(dk, ct, PARAMS)


class Fips203Backend:
    """Adapter for the ``fips203`` PyPI package (Rust ``fips203`` crate)."""

    name = "fips203 (Rust, constant-time)"

    def __init__(self) -> None:
        # Needs the native libfips203 shared library on the loader path; the
        # module raises at import time (not always ImportError) when it is absent.
        import fips203  # noqa: PLC0415 - optional dependency

        self._mod = fips203

    def keygen(self) -> tuple[bytes, bytes]:
        ek, dk = self._mod.ML_KEM_768.keygen()
        return bytes(ek), bytes(dk)

    def encaps(self, ek: bytes) -> tuple[bytes, bytes]:
        mlkem.check_encapsulation_key(PARAMS, ek)
        ct, shared = self._mod.EncapsulationKey(ek).encaps()
        return bytes(shared), bytes(ct)

    def decaps(self, dk: bytes, ct: bytes) -> bytes:
        mlkem.check_decapsulation_inputs(PARAMS, dk, ct)
        return bytes(self._mod.DecapsulationKey(dk).decaps(self._mod.Ciphertext(ct)))


def _self_test(backend: KEMBackend) -> None:
    ek, dk = backend.keygen()
    if len(ek) != PARAMS.ek_size or len(dk) != PARAMS.dk_size:
        raise RuntimeError("unexpected key sizes")
    ss1, ct = backend.encaps(ek)
    if len(ct) != PARAMS.ct_size or len(ss1) != mlkem.SHARED_SECRET_SIZE:
        raise RuntimeError("unexpected ciphertext/secret size")
    if not hmac.compare_digest(ss1, backend.decaps(dk, ct)):
        raise RuntimeError("decapsulated secret mismatch")
    # Cross-check against the reference implementation: interoperability, not just self-consistency.
    if not hmac.compare_digest(ss1, mlkem.decaps(dk, ct, PARAMS)):
        raise RuntimeError("backend disagrees with FIPS 203 reference")


@lru_cache(maxsize=1)
def get_backend() -> KEMBackend:
    try:
        candidate: KEMBackend | None = Fips203Backend()
    except ModuleNotFoundError:
        candidate = None
    except Exception as exc:  # noqa: BLE001 - the package imports but its native library is missing
        # Expected wherever libfips203 isn't installed (e.g. Windows): not an error.
        log.info("Optional fips203 library not loadable (%s); using the built-in FIPS 203 implementation", type(exc).__name__)
        candidate = None
    if candidate is not None:
        try:
            _self_test(candidate)
            log.info("ML-KEM backend: %s", candidate.name)
            return candidate
        except Exception as exc:  # noqa: BLE001 - a loaded library that fails self-test must not be trusted
            log.warning("fips203 backend failed self-test (%s: %s); using reference implementation", type(exc).__name__, exc)

    reference = ReferenceBackend()
    _self_test(reference)
    log.info("ML-KEM backend: %s", reference.name)
    return reference
