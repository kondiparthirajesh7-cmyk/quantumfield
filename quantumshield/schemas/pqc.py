"""Contracts for the live ML-KEM-768 + AES-256-GCM demo."""

from __future__ import annotations

from pydantic import BaseModel, Field


class PQCDemoRequest(BaseModel):
    plaintext: str = Field(
        default="Confidential: UPI settlement batch #2026-10-16 for RBI reconciliation",
        min_length=1,
        description="Message Bob encrypts for Alice.",
    )
    iterations: int = Field(default=1, ge=1, description="Repeat the KEM steps this many times for benchmarking.")
    compare_rsa: bool = Field(default=False, description="Also run a live RSA-2048-OAEP key transport for comparison.")
    reveal_secrets: bool = Field(
        default=False,
        description="Include the ephemeral secret key and shared secret in the response (demo only).",
    )


class AlgorithmSuite(BaseModel):
    kem: str
    kem_standard: str
    kem_backend: str
    kdf: str
    aead: str


class KeyMaterial(BaseModel):
    public_key_b64: str
    public_key_bytes: int
    secret_key_bytes: int
    secret_key_sha256: str = Field(description="Fingerprint, so the key can be referenced without disclosing it.")
    secret_key_b64: str | None = None


class Encapsulation(BaseModel):
    ciphertext_b64: str
    ciphertext_bytes: int
    shared_secret_bytes: int
    shared_secret_sha256: str
    shared_secret_b64: str | None = None
    secrets_match: bool


class SecureMessage(BaseModel):
    plaintext: str
    plaintext_bytes: int
    nonce_b64: str
    aad: str
    ciphertext_b64: str
    tag_b64: str
    decrypted_plaintext: str
    integrity_verified: bool
    tamper_detected: bool = Field(description="A one-bit-flipped copy of the ciphertext was rejected by GCM.")


class SizeComparison(BaseModel):
    scheme: str
    public_key_bytes: int
    ciphertext_bytes: int
    quantum_safe: bool
    note: str


class StepTiming(BaseModel):
    mean_ms: float
    min_ms: float
    max_ms: float


class Benchmarks(BaseModel):
    iterations: int
    steps: dict[str, StepTiming]
    end_to_end_ms: float = Field(description="Wall-clock time of the single demo exchange returned above.")


class RSAComparison(BaseModel):
    scheme: str = "RSA-2048-OAEP-SHA256"
    public_key_bytes: int
    ciphertext_bytes: int
    keygen_ms: float
    encrypt_ms: float
    decrypt_ms: float


class PQCDemoResponse(BaseModel):
    suite: AlgorithmSuite
    alice_keys: KeyMaterial
    bob_encapsulation: Encapsulation
    message: SecureMessage
    size_comparison: list[SizeComparison]
    ml_kem_ciphertext_overhead_vs_rsa2048_bytes: int
    benchmarks: Benchmarks
    rsa_live: RSAComparison | None = None
