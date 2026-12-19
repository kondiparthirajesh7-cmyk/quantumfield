"""Step-by-step ML-KEM-768 + AES-256-GCM pipeline, one HTTP call per party action.

    POST /keygen       Alice: (ek, seed)             -> publishes ek, keeps seed
    POST /encapsulate  Bob:   Encaps(ek) -> (K, c);  key = HKDF(K); GCM-encrypt(msg)
    POST /decapsulate  Alice: Decaps(dk, c) -> K;    key = HKDF(K); GCM-decrypt + verify

The service is stateless: every input arrives in the request. Secrets are never
logged; responses expose only a short hex snippet of the shared secret.
"""

from __future__ import annotations

import hashlib
import secrets

from Crypto.Protocol.DH import key_agreement
from Crypto.PublicKey import ECC

from quantumshield.config import get_settings
from quantumshield.crypto import mlkem
from quantumshield.crypto.kem import PARAMS, get_backend
from quantumshield.crypto.primitives import (
    b64,
    derive_aes_key,
    gcm_decrypt,
    gcm_encrypt,
    snippet,
    timed,
)
from quantumshield.schemas.pipeline import (
    DecapsulateRequest,
    DecapsulateResponse,
    EncapsulateRequest,
    EncapsulateResponse,
    KeyExchangeComparison,
    KeygenResponse,
    SchemeProfile,
    StepLatency,
)

SEED_BYTES = 64  # d || z
_EK_OFFSET = 384 * PARAMS.k  # ek sits inside the expanded dk: dk_pke || ek || H(ek) || z


def _ms(value: float) -> float:
    return round(value, 3)


def _latency(steps: dict[str, float]) -> list[StepLatency]:
    return [StepLatency(step=name, ms=_ms(ms)) for name, ms in steps.items()]


def _expand_seed(seed: bytes) -> tuple[bytes, bytes]:
    return mlkem.keygen_internal(PARAMS, seed[:32], seed[32:])


def _resolve_decapsulation_key(material: bytes) -> tuple[bytes, bytes, str]:
    """Accept a 64-byte seed or a 2400-byte expanded key; return (ek, dk, format)."""
    if len(material) == SEED_BYTES:
        ek, dk = _expand_seed(material)
        return ek, dk, "seed"
    if len(material) == PARAMS.dk_size:
        return material[_EK_OFFSET : _EK_OFFSET + PARAMS.ek_size], material, "expanded"
    raise ValueError(
        f"decapsulation_key_b64 must decode to a {SEED_BYTES}-byte seed or a "
        f"{PARAMS.dk_size}-byte expanded key, got {len(material)} bytes"
    )


def _raw_z(z: bytes) -> bytes:
    # Raw ECDH shared value: used only for size/timing comparison, never as a key.
    return z


def compare_key_exchange() -> KeyExchangeComparison:
    """Measure ECDH P-256 and ML-KEM-768 side by side on this host."""
    # Classical: Alice static P-256 key; Bob ephemeral key + agreement; Alice agreement.
    alice, ec_kg = timed(lambda: ECC.generate(curve="p256"))

    def bob_side() -> tuple[ECC.EccKey, bytes]:
        eph = ECC.generate(curve="p256")
        return eph, key_agreement(static_priv=eph, static_pub=alice.public_key(), kdf=_raw_z)

    (bob_eph, ec_secret), ec_enc = timed(bob_side)
    alice_secret, ec_dec = timed(
        lambda: key_agreement(static_priv=alice, static_pub=bob_eph.public_key(), kdf=_raw_z)
    )
    if alice_secret != ec_secret:
        raise RuntimeError("ECDH P-256 comparison failed")
    ec_pub = len(alice.public_key().export_key(format="SEC1"))  # 65-byte uncompressed point
    classical = SchemeProfile(
        scheme="ECDH P-256", standard="NIST SP 800-56A / FIPS 186-5", quantum_safe=False,
        public_key_bytes=ec_pub, ciphertext_bytes=len(bob_eph.public_key().export_key(format="SEC1")),
        shared_secret_bytes=len(ec_secret), keygen_ms=_ms(ec_kg), encapsulate_ms=_ms(ec_enc),
        decapsulate_ms=_ms(ec_dec),
    )

    backend = get_backend()
    (ek, dk), pq_kg = timed(backend.keygen)
    (ss, ct), pq_enc = timed(lambda: backend.encaps(ek))
    _, pq_dec = timed(lambda: backend.decaps(dk, ct))
    post_quantum = SchemeProfile(
        scheme="ML-KEM-768", standard="NIST FIPS 203", quantum_safe=True,
        public_key_bytes=len(ek), ciphertext_bytes=len(ct), shared_secret_bytes=len(ss),
        keygen_ms=_ms(pq_kg), encapsulate_ms=_ms(pq_enc), decapsulate_ms=_ms(pq_dec),
    )

    extra = (post_quantum.public_key_bytes + post_quantum.ciphertext_bytes) - (
        classical.public_key_bytes + classical.ciphertext_bytes
    )
    return KeyExchangeComparison(
        classical=classical,
        post_quantum=post_quantum,
        public_key_size_ratio=round(post_quantum.public_key_bytes / classical.public_key_bytes, 2),
        ciphertext_size_ratio=round(post_quantum.ciphertext_bytes / classical.ciphertext_bytes, 2),
        extra_bytes_on_wire=extra,
        summary=(
            f"ML-KEM-768 adds {extra} bytes per handshake versus ECDH P-256 (about two extra TCP "
            "segments) in exchange for resistance to Shor's algorithm. Both yield a 32-byte secret."
        ),
    )


def _generate_seeded() -> tuple[bytes, bytes, bytes]:
    # Seed-based keygen so the private key can be stored compactly as d || z.
    seed = secrets.token_bytes(SEED_BYTES)
    ek, dk = _expand_seed(seed)
    return seed, ek, dk


def keygen() -> KeygenResponse:
    (seed, ek, dk), t_kg = timed(_generate_seeded)
    return KeygenResponse(
        kem_backend=get_backend().name,
        public_key_b64=b64(ek),
        public_key_bytes=len(ek),
        public_key_sha256=hashlib.sha256(ek).hexdigest(),
        decapsulation_key_b64=b64(seed),
        decapsulation_key_bytes=len(seed),
        expanded_decapsulation_key_bytes=len(dk),
        latency=_latency({"alice_keygen": t_kg}),
        comparison=compare_key_exchange(),
    )


def encapsulate(req: EncapsulateRequest) -> EncapsulateResponse:
    plaintext = req.plaintext.encode("utf-8")
    limit = get_settings().max_demo_plaintext_bytes
    if len(plaintext) > limit:
        raise ValueError(f"plaintext exceeds {limit} bytes")

    ek = req.public_key_b64
    backend = get_backend()
    steps: dict[str, float] = {}
    (secret, kem_ct), steps["bob_encapsulate"] = timed(lambda: backend.encaps(ek))  # validates ek (FIPS 203 7.2)
    key, steps["bob_hkdf_sha256"] = timed(lambda: derive_aes_key(secret, ek, kem_ct))
    (nonce, aead_ct, tag), steps["bob_aes256gcm_encrypt"] = timed(
        lambda: gcm_encrypt(key, plaintext, req.aad.encode("utf-8"))
    )

    return EncapsulateResponse(
        kem_ciphertext_b64=b64(kem_ct),
        kem_ciphertext_bytes=len(kem_ct),
        public_key_bytes=len(ek),
        shared_secret_bytes=len(secret),
        shared_secret_snippet=snippet(secret),
        nonce_b64=b64(nonce),
        aead_ciphertext_b64=b64(aead_ct),
        tag_b64=b64(tag),
        aad=req.aad,
        plaintext_bytes=len(plaintext),
        latency=_latency(steps),
        total_ms=_ms(sum(steps.values())),
        comparison=compare_key_exchange(),
    )


def decapsulate(req: DecapsulateRequest) -> DecapsulateResponse:
    steps: dict[str, float] = {}
    (ek, dk, fmt), steps["alice_load_decapsulation_key"] = timed(
        lambda: _resolve_decapsulation_key(req.decapsulation_key_b64)
    )
    backend = get_backend()
    kem_ct = req.kem_ciphertext_b64
    # A wrong key or altered ciphertext does not raise here: ML-KEM's implicit
    # rejection yields an unrelated secret, which the GCM tag check then catches.
    secret, steps["alice_decapsulate"] = timed(lambda: backend.decaps(dk, kem_ct))
    key, steps["alice_hkdf_sha256"] = timed(lambda: derive_aes_key(secret, ek, kem_ct))
    plaintext, steps["alice_aes256gcm_decrypt_verify"] = timed(
        lambda: gcm_decrypt(key, req.nonce_b64, req.aead_ciphertext_b64, req.tag_b64, req.aad.encode("utf-8"))
    )
    try:
        text = plaintext.decode("utf-8")
    except UnicodeDecodeError:
        raise ValueError("Decrypted payload is not valid UTF-8") from None

    return DecapsulateResponse(
        plaintext=text,
        plaintext_bytes=len(plaintext),
        integrity_verified=True,
        shared_secret_bytes=len(secret),
        shared_secret_snippet=snippet(secret),
        decapsulation_key_format=fmt,
        latency=_latency(steps),
        total_ms=_ms(sum(steps.values())),
    )
