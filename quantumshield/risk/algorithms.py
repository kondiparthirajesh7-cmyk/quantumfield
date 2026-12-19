"""Quantum vulnerability matrix: classify free-text algorithm names.

Security-bit figures follow NIST SP 800-57 Pt.1 Rev.5 (classical) and the
standard Grover square-root reduction for symmetric keys / hash preimages.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from quantumshield.schemas.risk import AlgorithmProfile, QuantumThreat, SecurityProperty

# SP 800-57 Table 2: RSA / finite-field modulus size -> classical security bits.
_RSA_BITS = ((15360, 256), (7680, 192), (4096, 152), (3072, 128), (2048, 112), (1024, 80))

_CURVE_BITS = {
    "p256": 128, "secp256r1": 128, "prime256v1": 128, "secp256k1": 128, "brainpoolp256r1": 128,
    "p384": 192, "secp384r1": 192, "brainpoolp384r1": 192,
    "p521": 256, "secp521r1": 256, "brainpoolp512r1": 256,
    "25519": 128, "448": 224,
}

_PQC_LEVELS = {
    "mlkem512": ("ML-KEM-512", 1), "mlkem768": ("ML-KEM-768", 3), "mlkem1024": ("ML-KEM-1024", 5),
    "mldsa44": ("ML-DSA-44", 2), "mldsa65": ("ML-DSA-65", 3), "mldsa87": ("ML-DSA-87", 5),
}
# NIST PQC security category -> comparable symmetric key strength.
_CATEGORY_BITS = {1: 128, 2: 128, 3: 192, 4: 192, 5: 256}


@dataclass(frozen=True, slots=True)
class _Rule:
    pattern: re.Pattern[str]
    family: str


def _compact(name: str) -> str:
    return re.sub(r"[\s_\-/()]+", "", name).lower()


def _tokens(name: str) -> list[str]:
    return [t for t in re.split(r"[\s_\-/()+:.,]+", name.lower()) if t]


# IKE / SSH Diffie-Hellman group numbers (RFC 2409, 3526) -> modulus bits.
_DH_GROUPS = {"1": 768, "2": 1024, "5": 1536, "14": 2048, "15": 3072, "16": 4096, "17": 6144, "18": 8192}
_BULK_CIPHER = re.compile(r"aes|chacha20|3des|tripledes|desede|camellia|aria|rc4|rc2|des|idea|seed|sm4")
_KEX_TOKENS = {"ecdhe", "ecdh", "dhe", "dh", "rsa", "kexrsa"}


def _modulus_bits(s: str, tokens: list[str], prefixes: str) -> int | None:
    """Key size written right after the algorithm name ("rsa3072", "dh1024") or as its own token ("RSA 4096").

    Numbers belonging to other components (AES-128, SHA-256) are ignored by requiring >= 512 bits.
    """
    m = re.search(rf"(?:{prefixes})(\d{{3,5}})(?!\d)", s)
    if m and int(m.group(1)) >= 512:
        return int(m.group(1))
    for t in tokens:
        if t.isdigit() and 512 <= int(t) <= 16384:
            return int(t)
    return None


def _rsa_security(bits: int) -> int:
    for modulus, security in _RSA_BITS:
        if bits >= modulus:
            return security
    return 64


def _curve_from(text: str) -> tuple[str | None, int | None]:
    for curve, bits in sorted(_CURVE_BITS.items(), key=lambda kv: -len(kv[0])):
        if curve in text:
            return curve, bits
    return None, None


_THREAT_RISK = {
    QuantumThreat.SHOR_BROKEN: "Critical",
    QuantumThreat.CLASSICALLY_BROKEN: "Critical",
    QuantumThreat.GROVER_WEAKENED: "High",
    QuantumThreat.UNKNOWN: "Medium",
    QuantumThreat.GROVER_RESILIENT: "Low",
    QuantumThreat.PQC_NATIVE: "Safe",
}


def _profile(**fields: object) -> AlgorithmProfile:
    return AlgorithmProfile(algorithm_risk=_THREAT_RISK[fields["threat"]], **fields)  # type: ignore[arg-type]


def classify_algorithm(name: str) -> AlgorithmProfile:  # noqa: C901 - a flat decision table reads best here
    raw = name.strip()
    s = _compact(raw)

    # --- Post-quantum native (check hybrids first: "X25519MLKEM768" contains "25519") ---
    if "mlkem" in s or "kyber" in s:
        m = re.search(r"(?:mlkem|kyber)(512|768|1024)", s)
        level_key = f"mlkem{m.group(1)}" if m else "mlkem768"
        canonical, cat = _PQC_LEVELS[level_key]
        hybrid = any(t in s for t in ("x25519", "p256", "p384", "secp", "ecdh"))
        return _profile(
            input=raw, family="ML-KEM", canonical_name=(raw if "hybrid" in s else f"Hybrid {raw}") if hybrid else canonical,
            threat=QuantumThreat.PQC_NATIVE, classical_security_bits=_CATEGORY_BITS[cat],
            post_quantum_security_bits=_CATEGORY_BITS[cat],
            note=f"NIST FIPS 203 module-lattice KEM, security category {cat}"
            + ("; hybrid with classical ECDH (defence in depth)." if hybrid else "."),
        )
    if "mldsa" in s or "dilithium" in s:
        m = re.search(r"mldsa(44|65|87)", s) or re.search(r"dilithium([235])", s)
        key = {"2": "44", "3": "65", "5": "87"}.get(m.group(1), m.group(1)) if m else "65"
        canonical, cat = _PQC_LEVELS[f"mldsa{key}"]
        return _profile(
            input=raw, family="ML-DSA", canonical_name=canonical, threat=QuantumThreat.PQC_NATIVE,
            classical_security_bits=_CATEGORY_BITS[cat], post_quantum_security_bits=_CATEGORY_BITS[cat],
            note=f"NIST FIPS 204 module-lattice signature, security category {cat}.",
        )
    if "slhdsa" in s or "sphincs" in s:
        m = re.search(r"(128|192|256)", s)
        bits = int(m.group(1)) if m else 128
        return _profile(
            input=raw, family="SLH-DSA", canonical_name=raw.upper(), threat=QuantumThreat.PQC_NATIVE,
            classical_security_bits=bits, post_quantum_security_bits=bits,
            note="NIST FIPS 205 stateless hash-based signature; conservative, large signatures.",
        )
    tokens = _tokens(raw)
    if "fndsa" in s or "falcon" in s or "xmss" in s or {"lms", "hss"} & set(tokens) or s.startswith(("lms", "hsslms")):
        return _profile(
            input=raw, family="PQC-Signature", canonical_name=raw.upper(), threat=QuantumThreat.PQC_NATIVE,
            classical_security_bits=128, post_quantum_security_bits=128,
            note="Quantum-resistant signature (FN-DSA draft FIPS 206 / SP 800-208 stateful hash-based).",
        )

    # --- Shor-vulnerable public-key cryptography ---
    # Cipher suites ("TLS_RSA_WITH_AES_128_CBC_SHA", "ECDHE-ECDSA-AES256-GCM-SHA384") are judged by their
    # key exchange: that is what a quantum adversary attacks to read harvested traffic.
    is_suite = bool(_KEX_TOKENS & set(tokens)) and bool(_BULK_CIPHER.search(s))
    if "ecdh" in s or (is_suite and "ecdhe" in tokens):
        return _ecc_profile(raw, s, family="ECDH", suite=is_suite)
    dh = _dh_profile(raw, s, tokens)
    if dh is not None:
        return dh
    if "rsa" in s:
        bits = _modulus_bits(s, tokens, r"rsa(?:ssa)?(?:pss|oaep|pkcs1|v15)?") or 2048
        classical = _rsa_security(bits)
        broken_now = classical < 112
        return _profile(
            input=raw, family="RSA", canonical_name=f"RSA-{bits}" + (" key transport" if is_suite else ""),
            threat=QuantumThreat.CLASSICALLY_BROKEN if broken_now else QuantumThreat.SHOR_BROKEN,
            classical_security_bits=classical, post_quantum_security_bits=0,
            note=("Below the 112-bit classical minimum (SP 800-131A) and " if broken_now else "")
            + "integer factorisation is solved in polynomial time by Shor's algorithm (complete break)."
            + (" Static-RSA suites also lack forward secrecy." if is_suite else ""),
        )
    if re.search(r"ed25519|ed448|eddsa", s):
        curve, bits = _curve_from(s)
        return _profile(
            input=raw, family="EdDSA", canonical_name=raw, threat=QuantumThreat.SHOR_BROKEN,
            classical_security_bits=bits or 128, post_quantum_security_bits=0,
            note="Elliptic-curve discrete log is solved by Shor's algorithm (complete break).",
        )
    if "ecdsa" in s:
        return _ecc_profile(raw, s, family="ECDSA", suite=False)
    if re.search(r"ecies|ecc|^ec(?![a-z])|x25519|x448|curve25519|curve448|secp|prime256v1|p256|p384|p521|brainpool", s):
        return _ecc_profile(raw, s, family="ECDH", suite=False)
    if re.search(r"(?<![ce])dsa", s):
        return _profile(
            input=raw, family="DSA", canonical_name=raw.upper(), threat=QuantumThreat.SHOR_BROKEN,
            classical_security_bits=112, post_quantum_security_bits=0,
            note="Finite-field discrete log is solved by Shor's algorithm; DSA is also withdrawn in FIPS 186-5.",
        )

    # --- Symmetric ciphers (Grover) ---
    triple = bool(re.search(r"3des|tdes|tripledes|desede", s))
    if triple or re.fullmatch(r"des(cbc|ecb)?", s):
        return _profile(
            input=raw, family="DES", canonical_name="3DES" if triple else "DES",
            threat=QuantumThreat.CLASSICALLY_BROKEN, classical_security_bits=112 if triple else 56,
            post_quantum_security_bits=56 if triple else 28,
            note="Disallowed by NIST SP 800-131A Rev.2 (64-bit block, Sweet32); already unsafe classically.",
        )
    if re.search(r"rc4|arcfour|rc2|blowfish|desx", s):
        return _profile(
            input=raw, family="Legacy-Cipher", canonical_name=raw.upper(), threat=QuantumThreat.CLASSICALLY_BROKEN,
            classical_security_bits=None, post_quantum_security_bits=None,
            note="Broken or 64-bit-block cipher (RC4 biases, Sweet32); prohibited for new use.",
        )
    if "aes" in s:
        m = re.search(r"aes(128|192|256)", s)
        key_bits = int(m.group(1)) if m else 128
        pq = key_bits // 2
        return _profile(
            input=raw, family="AES", canonical_name=f"AES-{key_bits}",
            threat=QuantumThreat.GROVER_RESILIENT if pq >= 128 else QuantumThreat.GROVER_WEAKENED,
            classical_security_bits=key_bits, post_quantum_security_bits=pq,
            note=f"Grover's algorithm reduces brute force to ~2^{pq}"
            + (" (adequate)." if pq >= 128 else " (below the 128-bit post-quantum target)."),
        )
    if "chacha20" in s:
        return _profile(
            input=raw, family="ChaCha20",
            canonical_name="XChaCha20-Poly1305" if "xchacha" in s else "ChaCha20-Poly1305",
            threat=QuantumThreat.GROVER_RESILIENT,
            classical_security_bits=256, post_quantum_security_bits=128,
            note="256-bit key; Grover reduces to ~2^128 (adequate).",
        )

    # --- Hashes / MACs ---
    if "hmac" in s and re.search(r"sha1(?!\d)|sha$", s):
        return _profile(
            input=raw, family="SHA-2/SHA-3 HMAC", canonical_name="HMAC-SHA1", threat=QuantumThreat.GROVER_WEAKENED,
            classical_security_bits=160, post_quantum_security_bits=80,
            note="Still permitted by SP 800-131A (HMAC is not affected by SHA-1 collisions), but Grover limits a "
            "160-bit key to ~2^80; prefer HMAC-SHA-256.",
        )
    if re.search(r"md5|md4|sha1(?!\d)|sha$", s):
        return _profile(
            input=raw, family="Legacy-Hash", canonical_name=raw.upper(), threat=QuantumThreat.CLASSICALLY_BROKEN,
            classical_security_bits=None, post_quantum_security_bits=None,
            note="Practical collision attacks exist today; disallowed for signatures (SP 800-131A).",
        )
    m = re.search(r"sha3?(?:2)?(224|256|384|512)", s) or re.search(r"shake(128|256)", s)
    if m:
        out_bits = int(m.group(1))
        pq_preimage = out_bits // 2
        return _profile(
            input=raw, family="SHA-2/SHA-3" + (" HMAC" if "hmac" in s else ""), canonical_name=raw.upper(),
            threat=QuantumThreat.GROVER_RESILIENT if pq_preimage >= 112 else QuantumThreat.GROVER_WEAKENED,
            classical_security_bits=out_bits // 2, post_quantum_security_bits=pq_preimage,
            note=f"Grover preimage search ~2^{pq_preimage}; hash functions of >=256-bit output remain quantum-safe.",
        )

    return _profile(
        input=raw, family="Unknown", canonical_name=raw, threat=QuantumThreat.UNKNOWN,
        note="Unrecognised algorithm; treat as potentially vulnerable until a cryptographer reviews it.",
    )


def _ecc_profile(raw: str, s: str, *, family: str, suite: bool) -> AlgorithmProfile:
    curve, bits = _curve_from(s)
    label = f"{family}-{curve.upper()}" if curve else ("ECDHE" if suite else family)
    return _profile(
        input=raw, family=family, canonical_name=label, threat=QuantumThreat.SHOR_BROKEN,
        classical_security_bits=bits or 128, post_quantum_security_bits=0,
        note="Elliptic-curve discrete log is solved by Shor's algorithm (complete break)."
        + (" In a cipher suite this is the key exchange, so recorded sessions are exposed." if suite else ""),
    )


def _dh_profile(raw: str, s: str, tokens: list[str]) -> AlgorithmProfile | None:
    dh_tokens = [t for t in tokens if re.fullmatch(r"dhe?\d*|ffdhe\d*|modp\d*|dh\d+", t)]
    if not (dh_tokens or "diffiehellman" in s or "ffdhe" in s or "modp" in s):
        return None
    group = re.search(r"group(\d+)", s)
    if group and group.group(1) in _DH_GROUPS:
        bits = _DH_GROUPS[group.group(1)]
    else:
        bits = _modulus_bits(s, tokens, r"ffdhe|modp|dhe?") or 2048
    classical = _rsa_security(bits)
    broken_now = classical < 112
    return _profile(
        input=raw, family="DH", canonical_name=f"DH-{bits}",
        threat=QuantumThreat.CLASSICALLY_BROKEN if broken_now else QuantumThreat.SHOR_BROKEN,
        classical_security_bits=classical, post_quantum_security_bits=0,
        note=("Below the 112-bit classical minimum (SP 800-131A, Logjam) and " if broken_now else "")
        + "finite-field discrete log is solved by Shor's algorithm (complete break).",
    )


_SIGNATURE_FAMILIES = {"ECDSA", "EdDSA", "DSA", "ML-DSA", "SLH-DSA", "PQC-Signature"}
_KEX_FAMILIES = {"ECDH", "DH", "ML-KEM"}
_AUTH_HINTS = re.compile(r"\b(sign\w*|auth\w*|certificates?|certs?|pki|identity|jwt|tokens?|firmware|code[ -]?sign\w*)\b")
_INTEGRITY_HINTS = re.compile(r"\b(hash\w*|integrity|checksums?|digests?|h?macs?|fingerprints?)\b")


def classify_property(profile: AlgorithmProfile, use_case: str) -> SecurityProperty:
    """Which security property does this asset protect?

    Algorithms that can only do one thing decide on their own; dual-use
    algorithms (RSA) and unknowns fall back to the declared use case.
    """
    if profile.family in _SIGNATURE_FAMILIES:
        return SecurityProperty.AUTHENTICITY
    if profile.family in _KEX_FAMILIES or profile.family in {"AES", "DES", "ChaCha20", "Legacy-Cipher"}:
        return SecurityProperty.CONFIDENTIALITY
    if profile.family.startswith(("SHA", "Legacy-Hash")):
        return SecurityProperty.INTEGRITY
    uc = use_case.lower()
    if _AUTH_HINTS.search(uc):
        return SecurityProperty.AUTHENTICITY
    if _INTEGRITY_HINTS.search(uc):
        return SecurityProperty.INTEGRITY
    return SecurityProperty.CONFIDENTIALITY
