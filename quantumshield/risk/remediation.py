"""Deterministic remediation rules: (asset, profile, mosca) -> ordered actions."""

from __future__ import annotations

from quantumshield.schemas.cbom import CBOMEntry
from quantumshield.schemas.risk import (
    AlgorithmProfile,
    MoscaEvaluation,
    QuantumThreat,
    RemediationAction,
    SecurityProperty,
)

_FIPS203 = "NIST FIPS 203 (ML-KEM)"
_FIPS204 = "NIST FIPS 204 (ML-DSA)"
_FIPS205 = "NIST FIPS 205 (SLH-DSA)"
_HIGH_ASSURANCE = {"Restricted"}
_PUBLIC_KEY_FAMILIES = {"RSA", "DH"}


def _is_transport(use_case: str) -> bool:
    uc = use_case.lower()
    return any(t in uc for t in ("transit", "tls", "key exchange", "vpn", "ipsec", "ssh", "session"))


def _kem_target(entry: CBOMEntry) -> str:
    # CNSA 2.0 mandates the category-5 parameter set for the most sensitive data.
    return "ML-KEM-1024" if entry.data_sensitivity in _HIGH_ASSURANCE else "ML-KEM-768"


def _dsa_target(entry: CBOMEntry) -> str:
    return "ML-DSA-87" if entry.data_sensitivity in _HIGH_ASSURANCE else "ML-DSA-65"


def build_actions(
    entry: CBOMEntry,
    profile: AlgorithmProfile,
    prop: SecurityProperty,
    mosca: MoscaEvaluation,
    severity: str,
) -> list[RemediationAction]:
    actions: list[RemediationAction] = []
    alg = profile.canonical_name
    app = entry.app_name
    base_priority = {"Critical": "P0", "High": "P1", "Medium": "P2"}.get(severity, "P3")
    due = mosca.latest_safe_start_year if mosca.inequality_holds else None

    if entry.migration_status == "Migrated" and profile.threat in {
        QuantumThreat.SHOR_BROKEN, QuantumThreat.CLASSICALLY_BROKEN, QuantumThreat.GROVER_WEAKENED
    }:
        actions.append(RemediationAction(
            priority="P1",
            action=f"Reconcile CBOM for {app}: status is 'Migrated' but the recorded algorithm is {alg}.",
            rationale="Either the inventory is stale or the migration left a legacy code path enabled.",
        ))

    if profile.threat is QuantumThreat.SHOR_BROKEN or (
        profile.threat is QuantumThreat.CLASSICALLY_BROKEN and profile.family in _PUBLIC_KEY_FAMILIES
    ):
        if prop is SecurityProperty.AUTHENTICITY:
            target = _dsa_target(entry)
            actions.append(RemediationAction(
                priority=base_priority,
                action=f"Replace {alg} with {target} for {entry.use_case.lower()} in {app}.",
                rationale="Shor's algorithm allows signature forgery once a CRQC exists; "
                "long-lived trust anchors must be re-issued before then.",
                target_algorithm=target, reference=_FIPS204, due_by_year=due,
                steps=[
                    f"List every key, certificate and verifier that relies on {alg} in {app}, including "
                    "pinned roots in mobile apps and firmware.",
                    f"Stand up a test PKI that issues {target} certificates, or composite ECDSA + ML-DSA "
                    "certificates (IETF LAMPS drafts) where legacy verifiers must keep working.",
                    f"Dual-sign releases and documents with {alg} and {target} until every verifier accepts {target}.",
                    f"Rotate trust anchors to {target}, then revoke and destroy the {alg} signing keys.",
                ],
            ))
            actions.append(RemediationAction(
                priority="P2",
                action=f"Use SLH-DSA-SHA2-128s for {app} root CA / firmware-signing keys with multi-decade validity.",
                rationale="Hash-based signatures rely only on hash security, the most conservative PQC assumption.",
                target_algorithm="SLH-DSA-SHA2-128s", reference=_FIPS205,
            ))
        else:
            target = _kem_target(entry)
            if _is_transport(entry.use_case):
                text = (f"Replace {alg} with {target} for TLS session key exchange in {app}; "
                        f"deploy hybrid X25519MLKEM768 during transition.")
                steps = [
                    f"Inventory every TLS endpoint for {app} (load balancers, API gateways, service mesh, "
                    "mobile SDKs) and confirm TLS 1.3 is enabled.",
                    "Replace the TLS 1.3 ECDHE key-exchange group with the hybrid X25519MLKEM768 group "
                    "(draft-ietf-tls-ecdhe-mlkem, codepoint 0x11EC), keeping X25519 as fallback. For example, "
                    "use OpenSSL 3.5+ `Groups = X25519MLKEM768:X25519`. It is on by default in Go 1.24+ and "
                    "current Chrome/Firefox.",
                    "Verify negotiation with `openssl s_client -groups X25519MLKEM768 -connect <host>:443`. "
                    "Watch for middleboxes that drop the larger (~1.2 KB) ClientHello.",
                    f"Once all clients negotiate the hybrid, plan the move to {target}-only where policy "
                    "(e.g. CNSA 2.0) requires it.",
                ]
            else:
                text = (f"Re-wrap {app} data-encryption keys: replace {alg} key transport with {target} "
                        f"+ AES-256-KW, then rotate DEKs.")
                steps = [
                    f"Enumerate the key-encryption keys (KEKs) and data-encryption keys (DEKs) for {app} "
                    f"in the KMS/HSM that are wrapped with {alg}.",
                    f"Provision a {target} KEK in an HSM/KMS that supports FIPS 203.",
                    "Re-wrap each DEK: decapsulate a fresh secret, derive the wrapping key, then wrap with "
                    "AES-256-KW (SP 800-38F).",
                    f"Re-encrypt archives whose retention runs past Q-Day, then destroy the old {alg} private keys.",
                ]
            actions.append(RemediationAction(
                priority=base_priority, action=text,
                rationale="Shor's algorithm completely breaks the key establishment; recorded ciphertext "
                "can be decrypted retroactively.",
                target_algorithm=target, reference=_FIPS203, due_by_year=due, steps=steps,
            ))

    if profile.threat is QuantumThreat.CLASSICALLY_BROKEN and profile.family not in _PUBLIC_KEY_FAMILIES:
        replacement = "SHA-256 / SHA3-256" if "Hash" in profile.family else "AES-256-GCM"
        actions.append(RemediationAction(
            priority="P0",
            action=f"Retire {alg} in {app} immediately; replace with {replacement}.",
            rationale="Already insecure against classical attackers, independent of quantum timelines.",
            target_algorithm=replacement, reference="NIST SP 800-131A Rev.2",
            steps=[
                f"Disable {alg} in every cipher-suite, protocol and library configuration used by {app}.",
                f"Scan configs, binaries and network captures for remaining {alg} use.",
                f"Re-encrypt or re-hash any stored data that still depends on {alg}.",
            ],
        ))

    if profile.threat is QuantumThreat.GROVER_WEAKENED:
        if profile.family == "AES":
            actions.append(RemediationAction(
                priority=base_priority,
                action=f"Upgrade {alg} to AES-256-GCM in {app} and re-encrypt stored data under new keys.",
                rationale=f"Grover's algorithm reduces {alg} to ~{profile.post_quantum_security_bits}-bit security.",
                target_algorithm="AES-256-GCM", reference="NIST SP 800-38D / CNSA 2.0", due_by_year=due,
                steps=[
                    f"Switch {app} encryption settings and TLS cipher preference to AES-256-GCM "
                    "(TLS_AES_256_GCM_SHA384 first).",
                    "Generate new 256-bit keys in the KMS/HSM and re-encrypt stored data in place.",
                    f"Confirm no {alg} keys remain, then retire them.",
                ],
            ))
        else:
            actions.append(RemediationAction(
                priority=base_priority,
                action=f"Move {app} from {alg} to SHA-384 or SHA3-256.",
                rationale="Output length leaves less than 128-bit post-quantum preimage margin.",
                target_algorithm="SHA-384",
            ))

    if profile.threat is QuantumThreat.UNKNOWN:
        actions.append(RemediationAction(
            priority="P1",
            action=f"Have a cryptographer identify '{profile.input}' used by {app} and update the CBOM.",
            rationale="Unclassified primitives cannot be risk-assessed; assumed vulnerable until reviewed.",
        ))

    if mosca.sndl_exposed:
        x, y, z = mosca.shelf_life_years, mosca.migration_years, mosca.crqc_years
        actions.insert(0, RemediationAction(
            priority="P0",
            action=f"Treat {app} traffic/data as already harvested: prioritise PQC key establishment and "
            f"re-encrypt archives (Mosca X+Y={x + y} > Z={z}).",
            rationale=f"Ciphertext produced until migration completes (+{y}y) must stay confidential until "
            f"+{x + y}y, i.e. {x + y - z} year(s) past the estimated CRQC arrival: Store-Now-Decrypt-Later.",
            target_algorithm=_kem_target(entry), reference=_FIPS203, due_by_year=due,
            steps=[
                f"Rank {app} data flows by how long they must stay secret; start with internet-facing channels.",
                "Enable hybrid PQC key exchange first. It stops new harvesting without migrating any data.",
                "Re-encrypt stored copies and backups under keys established with ML-KEM.",
            ],
        ))

    if mosca.forgery_exposed:
        actions.append(RemediationAction(
            priority="P1",
            action=f"Shorten the {app} signature migration (Y={entry.migration_estimate_years}y) below the CRQC "
            f"horizon (Z={mosca.crqc_years}y): enable crypto-agility and dual-sign with {_dsa_target(entry)}.",
            rationale="Migration will not finish before signatures become forgeable.",
            target_algorithm=_dsa_target(entry), reference=_FIPS204,
        ))

    needs_work = profile.threat not in {QuantumThreat.PQC_NATIVE, QuantumThreat.GROVER_RESILIENT}
    if needs_work and entry.migration_status == "Not Started" and severity in {"Critical", "High"}:
        actions.append(RemediationAction(
            priority="P1",
            action=f"Assign {entry.owner_team} to open a PQC migration PoC for {app} within 90 days.",
            rationale=f"{entry.business_criticality} system with {severity.lower()} quantum exposure has no "
            "migration underway.",
        ))

    return actions
