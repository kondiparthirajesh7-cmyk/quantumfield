import pytest

from quantumshield.risk.algorithms import classify_algorithm
from quantumshield.risk.engine import assess
from quantumshield.schemas.cbom import CBOMEntry
from quantumshield.schemas.risk import QuantumThreat


def entry(**overrides) -> CBOMEntry:
    base = dict(
        app_name="App", algorithm="RSA-2048", use_case="Key Exchange", data_sensitivity="Confidential",
        retention_years=10, migration_estimate_years=3, business_criticality="High",
        owner_team="Team", migration_status="Not Started",
    )
    return CBOMEntry(**(base | overrides))


@pytest.mark.parametrize(
    ("name", "threat", "risk"),
    [
        ("RSA-2048", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("RSA-4096", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("RSA-1024", QuantumThreat.CLASSICALLY_BROKEN, "Critical"),
        ("ECDH-P256", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("ECDSA", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("Ed25519", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("DSA", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("Diffie-Hellman", QuantumThreat.SHOR_BROKEN, "Critical"),
        ("AES-128", QuantumThreat.GROVER_WEAKENED, "High"),
        ("AES-256-GCM", QuantumThreat.GROVER_RESILIENT, "Low"),
        ("SHA-256", QuantumThreat.GROVER_RESILIENT, "Low"),
        ("SHA-1", QuantumThreat.CLASSICALLY_BROKEN, "Critical"),
        ("3DES", QuantumThreat.CLASSICALLY_BROKEN, "Critical"),
        ("ML-KEM-768", QuantumThreat.PQC_NATIVE, "Safe"),
        ("X25519MLKEM768", QuantumThreat.PQC_NATIVE, "Safe"),
        ("ML-DSA-65", QuantumThreat.PQC_NATIVE, "Safe"),
        ("SLH-DSA-SHA2-128s", QuantumThreat.PQC_NATIVE, "Safe"),
        ("FooCipher-9000", QuantumThreat.UNKNOWN, "Medium"),
    ],
)
def test_vulnerability_matrix(name, threat, risk):
    profile = classify_algorithm(name)
    assert profile.threat is threat
    assert profile.algorithm_risk == risk


def test_aes_grover_security_bits():
    assert classify_algorithm("AES-128").post_quantum_security_bits == 64
    assert classify_algorithm("AES-256").post_quantum_security_bits == 128


def test_mosca_sndl_flags_critical_and_emits_kem_replacement():
    report = assess([entry()], assessed_year=2026)
    asset = report.assets[0]
    assert asset.mosca.inequality_holds and asset.mosca.sndl_exposed
    assert asset.mosca.margin_years == 7 - 13
    assert asset.mosca.latest_safe_start_year == 2020
    assert asset.severity == "Critical" and asset.risk_score >= 85
    actions = [a.action for a in asset.remediation]
    assert any(a.startswith("Replace RSA-2048 with ML-KEM-768 for TLS session key exchange") for a in actions)
    assert asset.remediation[0].priority == "P0"


def test_restricted_data_targets_ml_kem_1024():
    report = assess([entry(data_sensitivity="Restricted")], assessed_year=2026)
    assert any(a.target_algorithm == "ML-KEM-1024" for a in report.assets[0].remediation)


def test_inequality_without_vulnerable_primitive_is_not_sndl():
    report = assess([entry(algorithm="AES-256", use_case="Data At Rest")], assessed_year=2026)
    asset = report.assets[0]
    assert asset.mosca.inequality_holds and not asset.mosca.sndl_exposed
    assert asset.severity in {"Low", "Informational"}


def test_broken_symmetric_cipher_is_retire_now_not_sndl():
    asset = assess([entry(algorithm="3DES", use_case="Data In Transit")], assessed_year=2026).assets[0]
    assert not asset.mosca.sndl_exposed
    assert asset.remediation[0].priority == "P0" and "Retire 3DES" in asset.remediation[0].action


def test_pqc_native_scores_zero():
    asset = assess([entry(algorithm="ML-KEM-768", migration_status="Migrated")], assessed_year=2026).assets[0]
    assert asset.risk_score == 0 and asset.severity == "Informational"


def test_signature_forgery_window():
    asset = assess(
        [entry(algorithm="ECDSA-P256", use_case="Digital Signature", retention_years=6, migration_estimate_years=4)],
        assessed_year=2026,
    ).assets[0]
    assert asset.mosca.forgery_exposed and not asset.mosca.sndl_exposed
    assert any(a.target_algorithm == "ML-DSA-65" for a in asset.remediation)


def test_longer_crqc_horizon_clears_sndl():
    report = assess([entry()], crqc_years=30, assessed_year=2026)
    assert not report.assets[0].mosca.sndl_exposed
    assert report.sndl_exposed_assets == 0


def test_migrated_but_vulnerable_is_flagged():
    asset = assess([entry(migration_status="Migrated")], assessed_year=2026).assets[0]
    assert any("Reconcile CBOM" in a.action for a in asset.remediation)


def test_report_is_deterministic_and_bounded():
    entries = [
        entry(),
        entry(app_name="B", algorithm="AES-128", use_case="Data At Rest", retention_years=2, migration_estimate_years=1),
        entry(app_name="C", algorithm="ML-KEM-768", business_criticality="Low"),
    ]
    r1 = assess(entries, assessed_year=2026)
    r2 = assess(list(reversed(entries)), assessed_year=2026)
    assert r1.model_dump() == r2.model_dump()
    assert 0 <= r1.quantum_exposure_index <= 100
    assert [a.risk_score for a in r1.assets] == sorted((a.risk_score for a in r1.assets), reverse=True)
    priorities = [a.priority for a in r1.remediation_plan]
    assert priorities == sorted(priorities)


def test_all_safe_inventory_has_low_index():
    report = assess([entry(algorithm="ML-KEM-768"), entry(app_name="X", algorithm="AES-256")], assessed_year=2026)
    assert report.quantum_exposure_index < 10


def test_migration_urgency_tiers():
    tier1 = assess([entry()], assessed_year=2026).migration_urgency
    assert tier1.tier == 1 and tier1.backlog_system_years == 3
    tier3 = assess([entry(algorithm="ML-KEM-768"), entry(app_name="X", algorithm="AES-256")], assessed_year=2026)
    assert tier3.migration_urgency.tier == 3 and tier3.migration_urgency.backlog_system_years == 0


def test_tls_remediation_includes_hybrid_playbook():
    asset = assess([entry(algorithm="ECDH-P256", use_case="Data In Transit")], assessed_year=2026).assets[0]
    tls = next(a for a in asset.remediation if "TLS session key exchange" in a.action)
    assert any("X25519MLKEM768" in step for step in tls.steps)


@pytest.mark.parametrize(
    ("name", "family", "canonical", "threat"),
    [
        # Cipher suites are judged by their key exchange; TLS 1.3 suites by their bulk cipher.
        ("TLS_AES_128_GCM_SHA256", "AES", "AES-128", QuantumThreat.GROVER_WEAKENED),
        ("TLS_RSA_WITH_AES_128_CBC_SHA", "RSA", "RSA-2048 key transport", QuantumThreat.SHOR_BROKEN),
        ("ECDHE-ECDSA-AES256-GCM-SHA384", "ECDH", "ECDHE", QuantumThreat.SHOR_BROKEN),
        ("DHE-RSA-AES256-GCM-SHA384", "DH", "DH-2048", QuantumThreat.SHOR_BROKEN),
        ("sha256WithRSAEncryption", "RSA", "RSA-2048", QuantumThreat.SHOR_BROKEN),
        ("ssh-rsa", "RSA", "RSA-2048", QuantumThreat.SHOR_BROKEN),
        ("RSASSA-PSS 3072", "RSA", "RSA-3072", QuantumThreat.SHOR_BROKEN),
        ("DH-1024", "DH", "DH-1024", QuantumThreat.CLASSICALLY_BROKEN),
        ("diffie-hellman-group1-sha1", "DH", "DH-768", QuantumThreat.CLASSICALLY_BROKEN),
        ("Curve25519", "ECDH", "ECDH-25519", QuantumThreat.SHOR_BROKEN),
        ("prime256v1", "ECDH", "ECDH-PRIME256V1", QuantumThreat.SHOR_BROKEN),
        ("RC4", "Legacy-Cipher", "RC4", QuantumThreat.CLASSICALLY_BROKEN),
        ("HSS/LMS", "PQC-Signature", "HSS/LMS", QuantumThreat.PQC_NATIVE),
        ("HMAC-SHA1", "SHA-2/SHA-3 HMAC", "HMAC-SHA1", QuantumThreat.GROVER_WEAKENED),
        ("Hybrid ECDH+Kyber", "ML-KEM", "Hybrid ECDH+Kyber", QuantumThreat.PQC_NATIVE),
    ],
)
def test_real_world_algorithm_names(name, family, canonical, threat):
    profile = classify_algorithm(name)
    assert (profile.family, profile.canonical_name, profile.threat) == (family, canonical, threat)


def test_use_case_hints_match_whole_words():
    # "Machine" must not be read as "MAC" (integrity), which would hide SNDL exposure.
    asset = assess([entry(use_case="Machine-to-machine key exchange")], assessed_year=2026).assets[0]
    assert asset.security_property.value == "Confidentiality" and asset.mosca.sndl_exposed


def test_weak_dh_gets_kem_replacement_not_aes():
    asset = assess([entry(algorithm="DH-1024", use_case="Data In Transit")], assessed_year=2026).assets[0]
    actions = " ".join(a.action for a in asset.remediation)
    assert "ML-KEM" in actions and "AES-256-GCM" not in actions


def test_legacy_cipher_is_retire_now_not_sndl():
    asset = assess([entry(algorithm="RC4", use_case="Data In Transit")], assessed_year=2026).assets[0]
    assert not asset.mosca.sndl_exposed
    assert any(a.action.startswith("Retire RC4") for a in asset.remediation)
