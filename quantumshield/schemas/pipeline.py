"""Contracts for the step-by-step ML-KEM-768 pipeline (keygen -> encapsulate -> decapsulate).

Binary fields travel as standard base64 strings. Request fields are decoded
and size-checked during validation, so malformed input is a 422 that names
the offending field rather than an error deep in the crypto code.
"""

from __future__ import annotations

import base64
import binascii
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, Field, WithJsonSchema

from quantumshield.crypto.primitives import DEFAULT_AAD


def _b64_field(max_bytes: int):
    def decode(value: object) -> bytes:
        if isinstance(value, bytes):
            raw = value
        elif isinstance(value, str):
            text = value.strip()
            # Cheap pre-check before decoding: base64 is 4/3 the size of the payload.
            if len(text) > (max_bytes * 4) // 3 + 4:
                raise ValueError(f"exceeds {max_bytes} bytes")
            try:
                raw = base64.b64decode(text, validate=True)
            except (binascii.Error, ValueError):
                raise ValueError("is not valid base64") from None
        else:
            raise ValueError("must be a base64 string")
        if not raw:
            raise ValueError("must not be empty")
        if len(raw) > max_bytes:
            raise ValueError(f"exceeds {max_bytes} bytes")
        return raw

    return Annotated[
        bytes,
        BeforeValidator(decode),
        WithJsonSchema({"type": "string", "format": "base64", "maxLength": (max_bytes * 4) // 3 + 4}),
    ]


PublicKeyB64 = _b64_field(4096)
DecapsKeyB64 = _b64_field(4096)
KemCiphertextB64 = _b64_field(4096)
NonceB64 = _b64_field(64)
TagB64 = _b64_field(64)
AeadCiphertextB64 = _b64_field(1024 * 1024)

Aad = Annotated[str, Field(max_length=1024, description="Additional authenticated data.")]


class StepLatency(BaseModel):
    step: str
    ms: float


class SchemeProfile(BaseModel):
    scheme: str
    standard: str
    quantum_safe: bool
    public_key_bytes: int
    ciphertext_bytes: int = Field(description="Bytes Bob sends back (for ECDH: his ephemeral public key).")
    shared_secret_bytes: int
    keygen_ms: float
    encapsulate_ms: float = Field(description="Bob's side (ECDH: ephemeral keygen + agreement).")
    decapsulate_ms: float = Field(description="Alice's side (ECDH: agreement).")


class KeyExchangeComparison(BaseModel):
    classical: SchemeProfile
    post_quantum: SchemeProfile
    public_key_size_ratio: float
    ciphertext_size_ratio: float
    extra_bytes_on_wire: int = Field(description="Additional handshake bytes (public key + ciphertext) for ML-KEM-768.")
    summary: str


class KeygenResponse(BaseModel):
    algorithm: str = "ML-KEM-768"
    standard: str = "NIST FIPS 203"
    kem_backend: str
    public_key_b64: str = Field(description="Alice's encapsulation key: share this with Bob.")
    public_key_bytes: int
    public_key_sha256: str
    decapsulation_key_b64: str = Field(description="64-byte seed d||z (FIPS 203 Section 7.1). Keep secret.")
    decapsulation_key_format: str = "seed (d || z), 64 bytes"
    decapsulation_key_bytes: int
    expanded_decapsulation_key_bytes: int
    latency: list[StepLatency]
    comparison: KeyExchangeComparison
    warning: str = (
        "Demo only: the private seed is returned so the flow stays stateless. In production the "
        "decapsulation key never leaves the HSM/KMS that generated it."
    )


class EncapsulateRequest(BaseModel):
    public_key_b64: PublicKeyB64
    plaintext: str = Field(min_length=1, description="Bob's message to Alice (UTF-8).")
    aad: Aad = DEFAULT_AAD


class EncapsulateResponse(BaseModel):
    kem_ciphertext_b64: str
    kem_ciphertext_bytes: int
    public_key_bytes: int
    shared_secret_bytes: int
    shared_secret_snippet: str = Field(description="Leading bytes of the shared secret (hex) for visual comparison.")
    kdf: str = "HKDF-SHA256 (info = label || SHA3-256(ek || ct))"
    aead: str = "AES-256-GCM"
    nonce_b64: str
    aead_ciphertext_b64: str
    tag_b64: str
    aad: str
    plaintext_bytes: int
    latency: list[StepLatency]
    total_ms: float
    comparison: KeyExchangeComparison


class DecapsulateRequest(BaseModel):
    decapsulation_key_b64: DecapsKeyB64 = Field(
        description="Alice's 64-byte seed from /keygen, or the 2400-byte expanded decapsulation key."
    )
    kem_ciphertext_b64: KemCiphertextB64
    nonce_b64: NonceB64
    aead_ciphertext_b64: AeadCiphertextB64
    tag_b64: TagB64
    aad: Aad = DEFAULT_AAD


class DecapsulateResponse(BaseModel):
    plaintext: str
    plaintext_bytes: int
    integrity_verified: bool
    shared_secret_bytes: int
    shared_secret_snippet: str
    decapsulation_key_format: str
    latency: list[StepLatency]
    total_ms: float
