import pytest

from quantumshield.crypto import mlkem
from quantumshield.crypto.kem import get_backend

ALL = [mlkem.ML_KEM_512, mlkem.ML_KEM_768, mlkem.ML_KEM_1024]


@pytest.mark.parametrize("params", ALL, ids=lambda p: p.name)
def test_round_trip_and_sizes(params):
    ek, dk = mlkem.keygen(params)
    assert (len(ek), len(dk)) == (params.ek_size, params.dk_size)
    ss, ct = mlkem.encaps(ek, params)
    assert len(ct) == params.ct_size and len(ss) == 32
    assert mlkem.decaps(dk, ct, params) == ss


def test_ml_kem_768_published_sizes():
    p = mlkem.ML_KEM_768
    assert (p.ek_size, p.dk_size, p.ct_size) == (1184, 2400, 1088)


def test_implicit_rejection_returns_pseudorandom_key():
    ek, dk = mlkem.keygen()
    ss, ct = mlkem.encaps(ek)
    tampered = bytes([ct[0] ^ 1]) + ct[1:]
    rejected = mlkem.decaps(dk, tampered)
    assert rejected != ss and len(rejected) == 32
    # Deterministic: same bad ciphertext -> same rejection key (J(z || c)).
    assert mlkem.decaps(dk, tampered) == rejected


def test_input_validation():
    ek, dk = mlkem.keygen()
    with pytest.raises(mlkem.MLKEMError, match="1184"):
        mlkem.encaps(ek[:-1])
    bad_ek = b"\xff" * 384 + ek[384:]  # coefficients >= q fail the modulus check
    with pytest.raises(mlkem.MLKEMError, match="modulus"):
        mlkem.encaps(bad_ek)
    _, ct = mlkem.encaps(ek)
    with pytest.raises(mlkem.MLKEMError, match="1088"):
        mlkem.decaps(dk, ct[:-1])
    corrupted_dk = dk[:1200] + bytes([dk[1200] ^ 1]) + dk[1201:]
    with pytest.raises(mlkem.MLKEMError, match="hash check"):
        mlkem.decaps(corrupted_dk, ct)


def test_deterministic_keygen():
    d, z = bytes(range(32)), bytes(range(32, 64))
    assert mlkem.keygen_internal(mlkem.ML_KEM_768, d, z) == mlkem.keygen_internal(mlkem.ML_KEM_768, d, z)


@pytest.mark.parametrize("params", ALL, ids=lambda p: p.name)
def test_interop_with_independent_implementation(params):
    """Byte-for-byte agreement with kyber-py, which is validated against the NIST FIPS 203 KATs."""
    ml_kem = pytest.importorskip("kyber_py.ml_kem")
    other = {"ML-KEM-512": ml_kem.ML_KEM_512, "ML-KEM-768": ml_kem.ML_KEM_768, "ML-KEM-1024": ml_kem.ML_KEM_1024}[
        params.name
    ]
    d, z, m = bytes([7]) * 32, bytes([9]) * 32, bytes([42]) * 32
    ek, dk = mlkem.keygen_internal(params, d, z)
    assert (ek, dk) == other._keygen_internal(d, z)
    ss, ct = mlkem.encaps_internal(params, ek, m)
    assert (ss, ct) == other._encaps_internal(ek, m)
    assert other.decaps(dk, ct) == ss


def test_selected_backend_passes_self_test():
    backend = get_backend()
    ek, dk = backend.keygen()
    ss, ct = backend.encaps(ek)
    assert backend.decaps(dk, ct) == ss
