"""Pure-Python reference implementation of ML-KEM (NIST FIPS 203, August 2024).

Written for clarity and auditability, following the algorithm numbering of the
standard. It uses only ``hashlib`` (SHA3-256/512, SHAKE128/256) and ``secrets``.

Security note: Python integers are not constant-time. This module is correct
and interoperable (byte-for-byte with the FIPS 203 KATs), but it is a
*reference* implementation. Production key-establishment for live traffic
should use a vetted constant-time library (liboqs, AWS-LC, BoringSSL, or the
Rust ``fips203`` crate exposed via the optional ``fips203`` Python package).
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from dataclasses import dataclass

N = 256
Q = 3329
_N_INV = 3303  # 128^-1 mod q, used by NTT^-1 (Algorithm 10)


@dataclass(frozen=True, slots=True)
class MLKEMParams:
    name: str
    k: int
    eta1: int
    eta2: int
    du: int
    dv: int

    @property
    def ek_size(self) -> int:
        return 384 * self.k + 32

    @property
    def dk_size(self) -> int:
        return 768 * self.k + 96

    @property
    def ct_size(self) -> int:
        return 32 * (self.du * self.k + self.dv)


ML_KEM_512 = MLKEMParams("ML-KEM-512", k=2, eta1=3, eta2=2, du=10, dv=4)
ML_KEM_768 = MLKEMParams("ML-KEM-768", k=3, eta1=2, eta2=2, du=10, dv=4)
ML_KEM_1024 = MLKEMParams("ML-KEM-1024", k=4, eta1=2, eta2=2, du=11, dv=5)

SHARED_SECRET_SIZE = 32


class MLKEMError(ValueError):
    """Raised when FIPS 203 input checks (Section 7) fail."""


def _bitrev7(i: int) -> int:
    return int(f"{i:07b}"[::-1], 2)


# zeta = 17 is a primitive 256th root of unity mod q.
_ZETAS = [pow(17, _bitrev7(i), Q) for i in range(128)]
_GAMMAS = [pow(17, 2 * _bitrev7(i) + 1, Q) for i in range(128)]


# ---------------------------------------------------------------- hashing (4.1)
def _H(s: bytes) -> bytes:
    return hashlib.sha3_256(s).digest()


def _J(s: bytes) -> bytes:
    return hashlib.shake_256(s).digest(32)


def _G(c: bytes) -> tuple[bytes, bytes]:
    d = hashlib.sha3_512(c).digest()
    return d[:32], d[32:]


def _prf(eta: int, s: bytes, b: int) -> bytes:
    return hashlib.shake_256(s + bytes([b])).digest(64 * eta)


# ------------------------------------------------- encoding (Algorithms 3 - 6)
def _byte_encode(f: list[int], d: int) -> bytes:
    acc = 0
    for i, coeff in enumerate(f):
        acc |= coeff << (i * d)
    return acc.to_bytes(32 * d, "little")


def _byte_decode(data: bytes, d: int) -> list[int]:
    acc = int.from_bytes(data, "little")
    mask = (1 << d) - 1
    out = [(acc >> (i * d)) & mask for i in range(N)]
    if d == 12:
        out = [c % Q for c in out]
    return out


def _compress(f: list[int], d: int) -> list[int]:
    # round((2^d / q) * x) mod 2^d, in exact integer arithmetic
    return [(((x << d) + Q // 2) // Q) & ((1 << d) - 1) for x in f]


def _decompress(f: list[int], d: int) -> list[int]:
    return [(y * Q + (1 << (d - 1))) >> d for y in f]


# ------------------------------------------------- sampling (Algorithms 7 - 8)
def _sample_ntt(seed: bytes) -> list[int]:
    out: list[int] = []
    length = 840  # 280 triples: enough >99.99% of the time; grow if not
    while True:
        stream = hashlib.shake_128(seed).digest(length)
        out.clear()
        for j in range(0, length - 2, 3):
            c0, c1, c2 = stream[j], stream[j + 1], stream[j + 2]
            d1 = c0 + 256 * (c1 & 0x0F)
            d2 = (c1 >> 4) + 16 * c2
            if d1 < Q:
                out.append(d1)
                if len(out) == N:
                    return out
            if d2 < Q:
                out.append(d2)
                if len(out) == N:
                    return out
        length *= 2


def _sample_cbd(data: bytes, eta: int) -> list[int]:
    bits = int.from_bytes(data, "little")
    out = []
    for i in range(N):
        base = 2 * i * eta
        x = bin((bits >> base) & ((1 << eta) - 1)).count("1")
        y = bin((bits >> (base + eta)) & ((1 << eta) - 1)).count("1")
        out.append((x - y) % Q)
    return out


# ------------------------------------------------------ NTT (Algorithms 9 - 12)
def _ntt(f: list[int]) -> list[int]:
    f = list(f)
    i = 1
    length = 128
    while length >= 2:
        for start in range(0, N, 2 * length):
            zeta = _ZETAS[i]
            i += 1
            for j in range(start, start + length):
                t = zeta * f[j + length] % Q
                f[j + length] = (f[j] - t) % Q
                f[j] = (f[j] + t) % Q
        length >>= 1
    return f


def _ntt_inv(f: list[int]) -> list[int]:
    f = list(f)
    i = 127
    length = 2
    while length <= 128:
        for start in range(0, N, 2 * length):
            zeta = _ZETAS[i]
            i -= 1
            for j in range(start, start + length):
                t = f[j]
                f[j] = (t + f[j + length]) % Q
                f[j + length] = zeta * (f[j + length] - t) % Q
        length <<= 1
    return [x * _N_INV % Q for x in f]


def _multiply_ntts(f: list[int], g: list[int]) -> list[int]:
    h = [0] * N
    for i in range(128):
        a0, a1 = f[2 * i], f[2 * i + 1]
        b0, b1 = g[2 * i], g[2 * i + 1]
        h[2 * i] = (a0 * b0 + a1 * b1 * _GAMMAS[i]) % Q
        h[2 * i + 1] = (a0 * b1 + a1 * b0) % Q
    return h


def _add(f: list[int], g: list[int]) -> list[int]:
    return [(a + b) % Q for a, b in zip(f, g)]


def _sub(f: list[int], g: list[int]) -> list[int]:
    return [(a - b) % Q for a, b in zip(f, g)]


def _dot(u: list[list[int]], v: list[list[int]]) -> list[int]:
    acc = [0] * N
    for a, b in zip(u, v):
        acc = _add(acc, _multiply_ntts(a, b))
    return acc


def _matrix_a(rho: bytes, k: int) -> list[list[list[int]]]:
    # A_hat[i][j] = SampleNTT(rho || j || i)
    return [[_sample_ntt(rho + bytes([j, i])) for j in range(k)] for i in range(k)]


# ---------------------------------------------------- K-PKE (Algorithms 13 - 15)
def _kpke_keygen(p: MLKEMParams, d: bytes) -> tuple[bytes, bytes]:
    rho, sigma = _G(d + bytes([p.k]))
    a_hat = _matrix_a(rho, p.k)
    n = 0
    s = []
    for _ in range(p.k):
        s.append(_sample_cbd(_prf(p.eta1, sigma, n), p.eta1))
        n += 1
    e = []
    for _ in range(p.k):
        e.append(_sample_cbd(_prf(p.eta1, sigma, n), p.eta1))
        n += 1
    s_hat = [_ntt(x) for x in s]
    e_hat = [_ntt(x) for x in e]
    t_hat = [_add(_dot(a_hat[i], s_hat), e_hat[i]) for i in range(p.k)]
    ek = b"".join(_byte_encode(t, 12) for t in t_hat) + rho
    dk = b"".join(_byte_encode(x, 12) for x in s_hat)
    return ek, dk


def _kpke_encrypt(p: MLKEMParams, ek: bytes, m: bytes, r: bytes) -> bytes:
    t_hat = [_byte_decode(ek[384 * i : 384 * (i + 1)], 12) for i in range(p.k)]
    rho = ek[384 * p.k :]
    a_hat = _matrix_a(rho, p.k)
    n = 0
    y = []
    for _ in range(p.k):
        y.append(_sample_cbd(_prf(p.eta1, r, n), p.eta1))
        n += 1
    e1 = []
    for _ in range(p.k):
        e1.append(_sample_cbd(_prf(p.eta2, r, n), p.eta2))
        n += 1
    e2 = _sample_cbd(_prf(p.eta2, r, n), p.eta2)
    y_hat = [_ntt(x) for x in y]
    # u = NTT^-1(A_hat^T o y_hat) + e1
    u = [_add(_ntt_inv(_dot([a_hat[j][i] for j in range(p.k)], y_hat)), e1[i]) for i in range(p.k)]
    mu = _decompress(_byte_decode(m, 1), 1)
    v = _add(_add(_ntt_inv(_dot(t_hat, y_hat)), e2), mu)
    c1 = b"".join(_byte_encode(_compress(x, p.du), p.du) for x in u)
    c2 = _byte_encode(_compress(v, p.dv), p.dv)
    return c1 + c2


def _kpke_decrypt(p: MLKEMParams, dk: bytes, c: bytes) -> bytes:
    c1_len = 32 * p.du
    u = [_decompress(_byte_decode(c[c1_len * i : c1_len * (i + 1)], p.du), p.du) for i in range(p.k)]
    v = _decompress(_byte_decode(c[c1_len * p.k :], p.dv), p.dv)
    s_hat = [_byte_decode(dk[384 * i : 384 * (i + 1)], 12) for i in range(p.k)]
    w = _sub(v, _ntt_inv(_dot(s_hat, [_ntt(x) for x in u])))
    return _byte_encode(_compress(w, 1), 1)


# ------------------------------------------------- ML-KEM (Algorithms 16 - 21)
def keygen_internal(p: MLKEMParams, d: bytes, z: bytes) -> tuple[bytes, bytes]:
    if len(d) != 32 or len(z) != 32:
        raise MLKEMError("d and z must each be 32 bytes")
    ek, dk_pke = _kpke_keygen(p, d)
    dk = dk_pke + ek + _H(ek) + z
    return ek, dk


def encaps_internal(p: MLKEMParams, ek: bytes, m: bytes) -> tuple[bytes, bytes]:
    key, r = _G(m + _H(ek))
    return key, _kpke_encrypt(p, ek, m, r)


def decaps_internal(p: MLKEMParams, dk: bytes, c: bytes) -> bytes:
    k = p.k
    dk_pke = dk[: 384 * k]
    ek = dk[384 * k : 768 * k + 32]
    h = dk[768 * k + 32 : 768 * k + 64]
    z = dk[768 * k + 64 :]
    m_prime = _kpke_decrypt(p, dk_pke, c)
    key_prime, r_prime = _G(m_prime + h)
    key_bar = _J(z + c)
    c_prime = _kpke_encrypt(p, ek, m_prime, r_prime)
    # Implicit rejection: an invalid ciphertext yields a pseudorandom key, never an error.
    return key_prime if hmac.compare_digest(c, c_prime) else key_bar


def check_encapsulation_key(p: MLKEMParams, ek: bytes) -> None:
    """FIPS 203 Section 7.2 encapsulation key checks."""
    if len(ek) != p.ek_size:
        raise MLKEMError(f"{p.name} encapsulation key must be {p.ek_size} bytes, got {len(ek)}")
    for i in range(p.k):
        chunk = ek[384 * i : 384 * (i + 1)]
        if _byte_encode(_byte_decode(chunk, 12), 12) != chunk:
            raise MLKEMError("Encapsulation key failed modulus check (coefficient >= q)")


def check_decapsulation_inputs(p: MLKEMParams, dk: bytes, c: bytes) -> None:
    """FIPS 203 Section 7.3 decapsulation input checks."""
    if len(c) != p.ct_size:
        raise MLKEMError(f"{p.name} ciphertext must be {p.ct_size} bytes, got {len(c)}")
    if len(dk) != p.dk_size:
        raise MLKEMError(f"{p.name} decapsulation key must be {p.dk_size} bytes, got {len(dk)}")
    k = p.k
    if _H(dk[384 * k : 768 * k + 32]) != dk[768 * k + 32 : 768 * k + 64]:
        raise MLKEMError("Decapsulation key failed hash check")


def keygen(p: MLKEMParams = ML_KEM_768) -> tuple[bytes, bytes]:
    """Algorithm 19. Returns (encapsulation_key, decapsulation_key)."""
    return keygen_internal(p, secrets.token_bytes(32), secrets.token_bytes(32))


def encaps(ek: bytes, p: MLKEMParams = ML_KEM_768) -> tuple[bytes, bytes]:
    """Algorithm 20. Returns (shared_secret, ciphertext)."""
    check_encapsulation_key(p, ek)
    return encaps_internal(p, ek, secrets.token_bytes(32))


def decaps(dk: bytes, c: bytes, p: MLKEMParams = ML_KEM_768) -> bytes:
    """Algorithm 21. Returns the shared secret (implicit rejection on bad ciphertext)."""
    check_decapsulation_inputs(p, dk, c)
    return decaps_internal(p, dk, c)
