# QuantumShield India: Hackathon Pitch Package

## 1. Two-minute pitch script

About 300 spoken words at a calm 150 wpm. **Bold** = say it with emphasis. *[Brackets]* = what's on screen.

---

### 0:00 – 0:20 · Hook: the SNDL reality
*[Home page hero: "The encryption protecting India's payments today has an expiry date."]*

> Every UPI payment, every Aadhaar eKYC, every loan file you sent today was encrypted with RSA or elliptic curves.
> Adversaries don't need to break it today. They just **record it** and wait.
> When a quantum computer arrives, everything they stored opens up. It's called **Store Now, Decrypt Later**, and the harvesting is already happening.

*[Open **Harvest Now** (`/sndl`), press ▶ and let it run from 2024 into the red window at 2035.]*

### 0:20 – 0:40 · The problem: nobody has a CBOM
> NIST finalised the post-quantum standards in 2024 and plans to disallow RSA and ECC by 2035.
> But ask a CISO a simple question: *where is RSA used in your bank?* Most can't answer.
> There's no **cryptographic bill of materials**. You can't migrate what you can't see, and these migrations take years.

### 0:40 – 1:15 · The solution: QuantumShield India (live)
*[Click dashboard → **Load Sample Dataset**.]*

> QuantumShield turns a spreadsheet into a quantum risk plan. Here's an 11-system bank.
> In under a second, every asset is scored with **Mosca's theorem**: if shelf life plus migration time exceeds the time to Q-Day, you're already exposed.
> Our Exposure Index is **52**, with **three systems** leaking under SNDL right now, including the core banking ledger.

*[Open **UPI Payment Gateway → actions**.]*

> And it doesn't stop at a score. It says exactly what to do: move this TLS endpoint to the hybrid **X25519MLKEM768** group, with the config line and the test command.

*[Drag the Q-Day slider from 7 to 15 years: SNDL count drops 3 → 1.]*

> Boards can stress-test their own timeline live.

### 1:15 – 1:40 · Technical depth: real FIPS 203
*[Open **PQC Lab** (`/pqc-lab`): Generate keys → Encrypt & send → Decrypt. Then pick "Attacker flips one bit" and decrypt again.]*

> Under the hood is a working **FIPS 203 ML-KEM-768** implementation. It matches an independent, NIST test-vector-validated library byte for byte.
> Alice generates keys, Bob encapsulates a secret, AES-256-GCM protects the message, and tampering is caught.
> You can see the real cost: **1,088-byte ciphertexts** versus 65 for ECDH. That's the price of quantum safety, measured live.

### 1:40 – 2:00 · Impact
> India's National Quantum Mission is building quantum capability. QuantumShield builds **quantum readiness**.
> For banks, PSUs and government departments, it's the first step every migration needs: **find it, score it, fix it**.
> Before the ciphertext being harvested today becomes tomorrow's breach.
> **QuantumShield India. Know your crypto before quantum does.**

---

## 2. Demo runbook

**Live site (no setup needed):** https://9rvmxyq7.insforge.site. Open it on any laptop or phone. Load
`/pqc-lab` and press **Generate keys** once a minute before you start, to wake the serverless API.
The local setup below is the backup if the venue Wi-Fi is down.

### Before you go on stage (T−10 min)
```bash
# Terminal 1: risk engine + PQC API
.venv/Scripts/python -m uvicorn quantumshield.api.app:app --port 8000
# Terminal 2: front end (proxies /api to :8000; override with QS_API_URL)
npm --prefix web run build && npm --prefix web run start
```
1. Open four browser tabs: `/`, `/sndl`, `/dashboard`, `/pqc-lab`. Check that the header shows **Live engine online** (green dot).
2. Click **Load Sample Dataset** once to warm up both servers, then reload `/dashboard` so the demo starts clean.
3. Set the SNDL timeline cursor back to 2024.
4. Zoom the browser to 110–125 % for projector legibility.

### Click path (matches the script)
| Time | Screen | Action |
|---|---|---|
| 0:10 | `/sndl` | Press ▶ on the timeline |
| 0:40 | `/dashboard` | **Load Sample Dataset** |
| 0:55 | Inventory | **UPI Payment Gateway → 2 actions** |
| 1:05 | Metrics | Drag the Q-Day slider 7 → 15 → back to 7 |
| 1:15 | `/pqc-lab` | Generate keys → Encrypt & send → Decrypt, then "Attacker flips one bit" → Decrypt (rejected) |

### If something breaks
- **Dashboard says "risk engine is unreachable"**: the backend isn't on port 8000. Restart Terminal 1, or set `QS_API_URL` and restart the front end.
- **Wi-Fi is down**: nothing needs the internet once both servers are running.
- **Projector cuts the right edge**: the dashboard is responsive down to 390 px, so zoom out.
- **Last resort**: run `pytest -q` in the terminal (79 tests passing) and walk through the printed readiness report (**Print report** → Save as PDF beforehand).

## 3. Likely judge questions (15-second answers)

**"Is the ML-KEM real or mocked?"**
Real. It's a pure-Python implementation of FIPS 203, cross-checked byte for byte against kyber-py for all three parameter sets. In production we'd swap in a constant-time library such as liboqs or AWS-LC behind the same interface.

**"Where does Z = 7 years come from?"**
It's an adjustable assumption, and that's the point. The slider lets each organisation plug in its own threat estimate. Mosca's inequality makes the consequence of that choice explicit.

**"Why does AES-256 show green?"**
Grover's algorithm only halves symmetric security, so AES-256 keeps about 128-bit strength. AES-128 drops to about 64 bits, which is why we flag it amber.

**"How does a bank get its CBOM?"**
Today, a CSV export from asset inventories and TLS scans. Next on the roadmap: automated discovery from certificate stores, TLS endpoint scanning and code SCA, all feeding the same engine.

**"Is the score explainable to an auditor?"**
Yes, it's fully deterministic. The index formula is printed on every report, every finding cites the Mosca inputs, and the same CSV always yields the same report.

## 4. Fact sheet (verified claims used in the pitch)
| Claim | Source |
|---|---|
| NIST published FIPS 203 / 204 / 205 in August 2024 | NIST CSRC |
| NIST plans to deprecate quantum-vulnerable algorithms by 2030 and disallow them by 2035 | NIST IR 8547 (initial public draft, Nov 2024) |
| RSA-2048 in ~8 hours with 20M noisy qubits; < 1M qubits in < 1 week | Gidney & Ekerå 2019; Gidney 2025 |
| X + Y > Z exposure rule | Mosca, IEEE Security & Privacy 2018 |
| ML-KEM-768 sizes: ek 1,184 B, ct 1,088 B, ss 32 B | FIPS 203 Table 3, measured live by our API |
| India's National Quantum Mission (approved April 2023) | Department of Science & Technology |
