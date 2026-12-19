"""Live PQC proof of concept: ML-KEM-768 key establishment + AES-256-GCM.

    Alice                                  Bob
    (ek, dk) <- ML-KEM.KeyGen()
                     ---- ek ---->
                                           (K, c) <- ML-KEM.Encaps(ek)
                     <---- c -----
    K <- ML-KEM.Decaps(dk, c)
              both: key = HKDF-SHA256(K, info = label || SHA3-256(ek || c))
                     <-- nonce, AES-256-GCM(key, msg), tag --
    msg <- AES-256-GCM.Decrypt + verify tag
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import statistics
import time

from Crypto.Cipher import PKCS1_OAEP
from Crypto.Hash import SHA256
from Crypto.PublicKey import RSA

from quantumshield.config import get_settings
from quantumshield.crypto.kem import PARAMS, get_backend
from quantumshield.crypto.primitives import (
    DEFAULT_AAD,
    AEADAuthenticationError,
    b64,
    derive_aes_key,
    gcm_decrypt,
    gcm_encrypt,
    timed,
)
from quantumshield.schemas.pqc import (
    AlgorithmSuite,
    Benchmarks,
    Encapsulation,
    KeyMaterial,
    PQCDemoRequest,
    PQCDemoResponse,
    RSAComparison,
    SecureMessage,
    SizeComparison,
    StepTiming,
)

_AAD = DEFAULT_AAD.encode()

# Published sizes for context. RSA "public key" is the DER SubjectPublicKeyInfo.
_SIZE_TABLE = [
    SizeComparison(scheme="RSA-2048 (OAEP key transport)", public_key_bytes=294, ciphertext_bytes=256,
                   quantum_safe=False, note="Broken by Shor's algorithm."),
    SizeComparison(scheme="RSA-3072 (OAEP key transport)", public_key_bytes=422, ciphertext_bytes=384,
                   quantum_safe=False, note="Broken by Shor's algorithm."),
    SizeComparison(scheme="ECDH X25519", public_key_bytes=32, ciphertext_bytes=32,
                   quantum_safe=False, note="Broken by Shor's algorithm; ephemeral share shown as 'ciphertext'."),
    SizeComparison(scheme="ML-KEM-768 (FIPS 203)", public_key_bytes=PARAMS.ek_size, ciphertext_bytes=PARAMS.ct_size,
                   quantum_safe=True, note="NIST category 3; recommended default for TLS 1.3 / enterprise."),
    SizeComparison(scheme="X25519MLKEM768 (hybrid TLS group)", public_key_bytes=PARAMS.ek_size + 32,
                   ciphertext_bytes=PARAMS.ct_size + 32, quantum_safe=True,
                   note="Hybrid deployed by major browsers/CDNs; safe if either component holds."),
]


class PQCDemoError(RuntimeError):
    """A cryptographic invariant failed during the demo (should never happen)."""


def _benchmark(iterations: int) -> dict[str, StepTiming]:
    backend = get_backend()
    samples: dict[str, list[float]] = {"alice_keygen": [], "bob_encapsulate": [], "alice_decapsulate": []}
    for _ in range(iterations):
        (ek, dk), t_kg = timed(backend.keygen)
        (_, ct), t_enc = timed(lambda: backend.encaps(ek))
        _, t_dec = timed(lambda: backend.decaps(dk, ct))
        samples["alice_keygen"].append(t_kg)
        samples["bob_encapsulate"].append(t_enc)
        samples["alice_decapsulate"].append(t_dec)
    return {
        step: StepTiming(mean_ms=round(statistics.fmean(v), 3), min_ms=round(min(v), 3), max_ms=round(max(v), 3))
        for step, v in samples.items()
    }


def _rsa_live() -> RSAComparison:
    key, t_kg = timed(lambda: RSA.generate(2048))
    pub = key.publickey()
    secret = secrets.token_bytes(32)
    ct, t_enc = timed(lambda: PKCS1_OAEP.new(pub, hashAlgo=SHA256).encrypt(secret))
    recovered, t_dec = timed(lambda: PKCS1_OAEP.new(key, hashAlgo=SHA256).decrypt(ct))
    if not hmac.compare_digest(secret, recovered):
        raise PQCDemoError("RSA-OAEP round trip failed")
    return RSAComparison(
        public_key_bytes=len(pub.export_key(format="DER")),
        ciphertext_bytes=len(ct),
        keygen_ms=round(t_kg, 3),
        encrypt_ms=round(t_enc, 3),
        decrypt_ms=round(t_dec, 3),
    )


def run_demo(req: PQCDemoRequest) -> PQCDemoResponse:
    settings = get_settings()
    plaintext = req.plaintext.encode("utf-8")
    if len(plaintext) > settings.max_demo_plaintext_bytes:
        raise ValueError(f"plaintext exceeds {settings.max_demo_plaintext_bytes} bytes")
    if req.iterations > settings.max_benchmark_iterations:
        raise ValueError(f"iterations must be <= {settings.max_benchmark_iterations}")

    backend = get_backend()
    timings: dict[str, float] = {}
    t0 = time.perf_counter_ns()

    # 1. Alice generates her ML-KEM-768 key pair and publishes ek.
    (ek, dk), timings["alice_keygen"] = timed(backend.keygen)
    # 2. Bob encapsulates a fresh shared secret to Alice's public key.
    (bob_secret, kem_ct), timings["bob_encapsulate"] = timed(lambda: backend.encaps(ek))
    # 3. Alice decapsulates with her secret key.
    alice_secret, timings["alice_decapsulate"] = timed(lambda: backend.decaps(dk, kem_ct))
    if not hmac.compare_digest(alice_secret, bob_secret):
        raise PQCDemoError("ML-KEM shared secrets do not match")

    # 4. Bob derives the AES-256 key and encrypts the payload.
    bob_key, timings["kdf_hkdf_sha256"] = timed(lambda: derive_aes_key(bob_secret, ek, kem_ct))
    (nonce, aead_ct, tag), timings["bob_aes256gcm_encrypt"] = timed(lambda: gcm_encrypt(bob_key, plaintext, _AAD))

    # 5. Alice derives the same key, decrypts, and verifies the GCM tag.
    alice_key = derive_aes_key(alice_secret, ek, kem_ct)
    try:
        recovered, timings["alice_aes256gcm_decrypt"] = timed(
            lambda: gcm_decrypt(alice_key, nonce, aead_ct, tag, _AAD)
        )
    except AEADAuthenticationError as exc:
        raise PQCDemoError("AES-256-GCM authentication failed") from exc
    if not hmac.compare_digest(recovered, plaintext):
        raise PQCDemoError("Decrypted plaintext differs from original")
    end_to_end_ms = (time.perf_counter_ns() - t0) / 1e6

    # Integrity proof: flipping a single ciphertext bit must be rejected.
    tampered = bytearray(aead_ct)
    tampered[0] ^= 0x01
    try:
        gcm_decrypt(alice_key, nonce, bytes(tampered), tag, _AAD)
        tamper_detected = False
    except AEADAuthenticationError:
        tamper_detected = True
    if not tamper_detected:
        raise PQCDemoError("GCM accepted a tampered ciphertext")

    steps = {k: StepTiming(mean_ms=round(v, 3), min_ms=round(v, 3), max_ms=round(v, 3)) for k, v in timings.items()}
    if req.iterations > 1:
        steps.update(_benchmark(req.iterations))  # replace single-shot KEM timings with repeated-run stats

    rsa_ct_bytes = next(s.ciphertext_bytes for s in _SIZE_TABLE if s.scheme.startswith("RSA-2048"))
    return PQCDemoResponse(
        suite=AlgorithmSuite(
            kem=PARAMS.name, kem_standard="NIST FIPS 203", kem_backend=backend.name,
            kdf="HKDF-SHA256 (transcript-bound)", aead="AES-256-GCM (96-bit nonce, 128-bit tag)",
        ),
        alice_keys=KeyMaterial(
            public_key_b64=b64(ek),
            public_key_bytes=len(ek),
            secret_key_bytes=len(dk),
            secret_key_sha256=hashlib.sha256(dk).hexdigest(),
            secret_key_b64=b64(dk) if req.reveal_secrets else None,
        ),
        bob_encapsulation=Encapsulation(
            ciphertext_b64=b64(kem_ct),
            ciphertext_bytes=len(kem_ct),
            shared_secret_bytes=len(bob_secret),
            shared_secret_sha256=hashlib.sha256(bob_secret).hexdigest(),
            shared_secret_b64=b64(bob_secret) if req.reveal_secrets else None,
            secrets_match=True,
        ),
        message=SecureMessage(
            plaintext=req.plaintext,
            plaintext_bytes=len(plaintext),
            nonce_b64=b64(nonce),
            aad=DEFAULT_AAD,
            ciphertext_b64=b64(aead_ct),
            tag_b64=b64(tag),
            decrypted_plaintext=recovered.decode("utf-8"),
            integrity_verified=True,
            tamper_detected=tamper_detected,
        ),
        size_comparison=_SIZE_TABLE,
        ml_kem_ciphertext_overhead_vs_rsa2048_bytes=len(kem_ct) - rsa_ct_bytes,
        benchmarks=Benchmarks(iterations=req.iterations, steps=steps, end_to_end_ms=round(end_to_end_ms, 3)),
        rsa_live=_rsa_live() if req.compare_rsa else None,
    )
