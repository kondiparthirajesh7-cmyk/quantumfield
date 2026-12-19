import base64
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from quantumshield.api.app import create_app

SAMPLE = Path(__file__).resolve().parent.parent / "samples" / "cbom_sample.csv"


@pytest.fixture(scope="module")
def client():
    with TestClient(create_app()) as c:
        yield c


def test_health(client):
    for path in ("/health", "/api/health"):
        body = client.get(path).json()
        assert body["status"] == "ok" and body["kem_backend"]


def test_pqc_demo_default(client):
    r = client.get("/api/pqc/demo")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["alice_keys"]["public_key_bytes"] == 1184
    assert len(base64.b64decode(body["alice_keys"]["public_key_b64"])) == 1184
    assert "secret_key_b64" not in body["alice_keys"]
    enc = body["bob_encapsulation"]
    assert enc["ciphertext_bytes"] == 1088 and enc["secrets_match"]
    assert body["ml_kem_ciphertext_overhead_vs_rsa2048_bytes"] == 1088 - 256
    msg = body["message"]
    assert msg["integrity_verified"] and msg["tamper_detected"]
    assert msg["decrypted_plaintext"] == msg["plaintext"]
    assert len(base64.b64decode(msg["tag_b64"])) == 16
    assert {"alice_keygen", "bob_encapsulate", "alice_decapsulate", "bob_aes256gcm_encrypt"} <= set(
        body["benchmarks"]["steps"]
    )


def test_pqc_demo_post_custom_payload_with_secrets_and_rsa(client):
    r = client.post(
        "/api/pqc/demo",
        json={"plaintext": "नमस्ते quantum world", "iterations": 3, "compare_rsa": True, "reveal_secrets": True},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["message"]["decrypted_plaintext"] == "नमस्ते quantum world"
    assert len(base64.b64decode(body["alice_keys"]["secret_key_b64"])) == 2400
    assert len(base64.b64decode(body["bob_encapsulation"]["shared_secret_b64"])) == 32
    assert body["benchmarks"]["iterations"] == 3
    assert body["rsa_live"]["ciphertext_bytes"] == 256


def test_pqc_demo_rejects_excess_iterations(client):
    assert client.get("/api/pqc/demo", params={"iterations": 10_000}).status_code == 422


def test_parse_endpoint(client):
    r = client.post("/api/cbom/parse", files={"file": ("cbom.csv", SAMPLE.read_bytes(), "text/csv")})
    assert r.status_code == 200 and r.json()["valid_rows"] == 11


def test_parse_endpoint_malformed_csv(client):
    r = client.post("/api/cbom/parse", files={"file": ("x.csv", b"app_name,algorithm\nfoo,bar\n", "text/csv")})
    assert r.status_code == 422
    assert "Missing required column" in r.json()["detail"]["message"]


def test_assess_csv_endpoint(client):
    r = client.post(
        "/api/risk/assess-csv",
        files={"file": ("cbom.csv", SAMPLE.read_bytes(), "text/csv")},
        params={"crqc_years": 7},
    )
    assert r.status_code == 200, r.text
    report = r.json()
    assert report["total_assets"] == 11
    assert 0 <= report["quantum_exposure_index"] <= 100
    assert report["sndl_exposed_assets"] >= 1
    assert report["remediation_plan"][0]["priority"] == "P0"


def test_assess_json_endpoint_validation(client):
    assert client.post("/api/risk/assess", json={"entries": []}).status_code == 422
