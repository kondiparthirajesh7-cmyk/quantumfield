import base64

import pytest
from fastapi.testclient import TestClient

from quantumshield.api.app import create_app
from quantumshield.crypto import mlkem


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app()) as c:
        yield c


def _flip(b64: str, index: int = 0) -> str:
    raw = bytearray(base64.b64decode(b64))
    raw[index] ^= 0x01
    return base64.b64encode(bytes(raw)).decode()


def _keygen(client) -> dict:
    r = client.post("/api/pqc/keygen")
    assert r.status_code == 200, r.text
    return r.json()


def _encapsulate(client, public_key_b64: str, plaintext: str = "Settle INR 4.2 Cr to SBI nostro", **extra) -> dict:
    r = client.post("/api/pqc/encapsulate", json={"public_key_b64": public_key_b64, "plaintext": plaintext, **extra})
    assert r.status_code == 200, r.text
    return r.json()


def _decaps_body(keys: dict, enc: dict, **overrides) -> dict:
    body = {
        "decapsulation_key_b64": keys["decapsulation_key_b64"],
        "kem_ciphertext_b64": enc["kem_ciphertext_b64"],
        "nonce_b64": enc["nonce_b64"],
        "aead_ciphertext_b64": enc["aead_ciphertext_b64"],
        "tag_b64": enc["tag_b64"],
        "aad": enc["aad"],
    }
    return body | overrides


def test_full_pipeline_round_trip(client):
    keys = _keygen(client)
    assert keys["public_key_bytes"] == 1184
    assert keys["decapsulation_key_bytes"] == 64 and keys["expanded_decapsulation_key_bytes"] == 2400
    cmp_ = keys["comparison"]
    assert cmp_["classical"]["public_key_bytes"] == 65 and cmp_["classical"]["ciphertext_bytes"] == 65
    assert cmp_["post_quantum"]["public_key_bytes"] == 1184 and cmp_["post_quantum"]["ciphertext_bytes"] == 1088
    assert cmp_["extra_bytes_on_wire"] == (1184 + 1088) - (65 + 65)

    enc = _encapsulate(client, keys["public_key_b64"], aad="txn-42")
    assert enc["kem_ciphertext_bytes"] == 1088 and enc["shared_secret_bytes"] == 32
    assert {s["step"] for s in enc["latency"]} == {"bob_encapsulate", "bob_hkdf_sha256", "bob_aes256gcm_encrypt"}

    r = client.post("/api/pqc/decapsulate", json=_decaps_body(keys, enc))
    assert r.status_code == 200, r.text
    dec = r.json()
    assert dec["plaintext"] == "Settle INR 4.2 Cr to SBI nostro"
    assert dec["integrity_verified"] and dec["decapsulation_key_format"] == "seed"
    assert dec["shared_secret_snippet"] == enc["shared_secret_snippet"]
    assert len(enc["shared_secret_snippet"]) == 9  # 4 bytes hex + ellipsis, never the full secret


def test_expanded_decapsulation_key_is_accepted(client):
    keys = _keygen(client)
    seed = base64.b64decode(keys["decapsulation_key_b64"])
    _, dk = mlkem.keygen_internal(mlkem.ML_KEM_768, seed[:32], seed[32:])
    enc = _encapsulate(client, keys["public_key_b64"])
    body = _decaps_body(keys, enc, decapsulation_key_b64=base64.b64encode(dk).decode())
    r = client.post("/api/pqc/decapsulate", json=body)
    assert r.status_code == 200 and r.json()["decapsulation_key_format"] == "expanded"


def test_wrong_private_key_fails_authentication(client):
    alice, mallory = _keygen(client), _keygen(client)
    enc = _encapsulate(client, alice["public_key_b64"])
    r = client.post("/api/pqc/decapsulate", json=_decaps_body(mallory, enc))
    assert r.status_code == 400 and "implicit rejection" in r.json()["detail"]


@pytest.mark.parametrize("field", ["kem_ciphertext_b64", "aead_ciphertext_b64", "tag_b64", "nonce_b64"])
def test_tampering_is_detected(client, field):
    keys = _keygen(client)
    enc = _encapsulate(client, keys["public_key_b64"])
    r = client.post("/api/pqc/decapsulate", json=_decaps_body(keys, enc, **{field: _flip(enc[field])}))
    assert r.status_code == 400


def test_modified_aad_is_detected(client):
    keys = _keygen(client)
    enc = _encapsulate(client, keys["public_key_b64"], aad="amount=100")
    r = client.post("/api/pqc/decapsulate", json=_decaps_body(keys, enc, aad="amount=900"))
    assert r.status_code == 400


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"public_key_b64": "not base64!!", "plaintext": "x"}, 422),
        ({"public_key_b64": base64.b64encode(b"\x00" * 100).decode(), "plaintext": "x"}, 422),  # wrong length
        ({"public_key_b64": base64.b64encode(b"\xff" * 1184).decode(), "plaintext": "x"}, 422),  # modulus check
        ({"public_key_b64": base64.b64encode(b"\x00" * 1184).decode(), "plaintext": ""}, 422),
        ({"plaintext": "x"}, 422),
    ],
)
def test_encapsulate_rejects_bad_input(client, body, status):
    assert client.post("/api/pqc/encapsulate", json=body).status_code == status


def test_decapsulate_rejects_bad_key_length_and_ciphertext_length(client):
    keys = _keygen(client)
    enc = _encapsulate(client, keys["public_key_b64"])
    short_key = base64.b64encode(b"\x01" * 32).decode()
    r = client.post("/api/pqc/decapsulate", json=_decaps_body(keys, enc, decapsulation_key_b64=short_key))
    assert r.status_code == 422 and "64-byte seed" in r.json()["detail"]
    short_ct = base64.b64encode(base64.b64decode(enc["kem_ciphertext_b64"])[:-1]).decode()
    r = client.post("/api/pqc/decapsulate", json=_decaps_body(keys, enc, kem_ciphertext_b64=short_ct))
    assert r.status_code == 422 and "1088" in r.json()["detail"]


def test_oversize_plaintext_rejected(client):
    keys = _keygen(client)
    r = client.post(
        "/api/pqc/encapsulate", json={"public_key_b64": keys["public_key_b64"], "plaintext": "a" * (64 * 1024 + 1)}
    )
    assert r.status_code == 422


def test_compare_endpoint(client):
    body = client.get("/api/pqc/compare").json()
    assert body["classical"]["quantum_safe"] is False and body["post_quantum"]["quantum_safe"] is True
    assert body["public_key_size_ratio"] == round(1184 / 65, 2)
