"""Shared symmetric primitives for the PQC demo and pipeline.

KDF: HKDF-SHA256 over the ML-KEM shared secret, bound to the KEM transcript
(SHA3-256 of ek || ct) so a key is never reused across exchanges.
AEAD: AES-256-GCM, 96-bit random nonce, 128-bit tag.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import secrets
import time
from typing import Callable, TypeVar

from Crypto.Cipher import AES
from Crypto.Hash import SHA256
from Crypto.Protocol.KDF import HKDF

HKDF_LABEL = b"QuantumShield-India/pqc-demo/v1/aes-256-gcm"
DEFAULT_AAD = "QuantumShield-India|pqc-demo|v1"
GCM_NONCE_BYTES = 12
GCM_TAG_BYTES = 16
AES_KEY_BYTES = 32

T = TypeVar("T")


class AEADAuthenticationError(ValueError):
    """GCM tag verification failed: wrong key, or ciphertext/nonce/tag/AAD was modified."""


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def b64decode_strict(value: str, field: str) -> bytes:
    try:
        return base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError):
        raise ValueError(f"{field} is not valid base64") from None


def timed(fn: Callable[[], T]) -> tuple[T, float]:
    """Run ``fn`` and return (result, elapsed milliseconds)."""
    start = time.perf_counter_ns()
    result = fn()
    return result, (time.perf_counter_ns() - start) / 1e6


def derive_aes_key(shared_secret: bytes, ek: bytes, ct: bytes) -> bytes:
    transcript = hashlib.sha3_256(ek + ct).digest()
    key = HKDF(shared_secret, AES_KEY_BYTES, salt=b"", hashmod=SHA256, context=HKDF_LABEL + transcript)
    if not isinstance(key, bytes):  # HKDF returns a tuple only when num_keys > 1
        raise TypeError("HKDF returned unexpected type")
    return key


def gcm_encrypt(key: bytes, plaintext: bytes, aad: bytes) -> tuple[bytes, bytes, bytes]:
    """Return (nonce, ciphertext, tag)."""
    nonce = secrets.token_bytes(GCM_NONCE_BYTES)
    cipher = AES.new(key, AES.MODE_GCM, nonce=nonce, mac_len=GCM_TAG_BYTES)
    cipher.update(aad)
    ciphertext, tag = cipher.encrypt_and_digest(plaintext)
    return nonce, ciphertext, tag


def gcm_decrypt(key: bytes, nonce: bytes, ciphertext: bytes, tag: bytes, aad: bytes) -> bytes:
    if len(nonce) != GCM_NONCE_BYTES:
        raise ValueError(f"nonce must be {GCM_NONCE_BYTES} bytes, got {len(nonce)}")
    if len(tag) != GCM_TAG_BYTES:
        raise ValueError(f"tag must be {GCM_TAG_BYTES} bytes, got {len(tag)}")
    cipher = AES.new(key, AES.MODE_GCM, nonce=nonce, mac_len=GCM_TAG_BYTES)
    cipher.update(aad)
    try:
        return cipher.decrypt_and_verify(ciphertext, tag)
    except ValueError:
        raise AEADAuthenticationError("AES-256-GCM authentication failed") from None


def snippet(secret: bytes, n: int = 4) -> str:
    """Leading ``n`` bytes as hex: enough to eyeball that both sides agree, not enough to use the key."""
    return f"{secret[:n].hex()}…"
