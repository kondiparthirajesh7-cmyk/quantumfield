# QuantumShield India

Post-quantum readiness for everyone, from citizens to CISOs. Learn how quantum computers threaten
today's encryption, try the new NIST standard (ML-KEM, FIPS 203) live, and turn a spreadsheet of your
systems into a scored migration plan.

**Live site:** https://quantumindia.insforge.site

## What's inside

| Page | What it does |
|---|---|
| Quantum Threat Simulator (`/simulator`) | Time-to-break for RSA, ECC, AES and ML-KEM against a classical vs a quantum attacker |
| Harvest Now, Decrypt Later (`/sndl`) | Timeline of data stolen today and decrypted once a quantum computer arrives |
| How Shor Works (`/shor`) | Step-by-step walkthrough of Shor's algorithm on small numbers |
| Readiness Quiz (`/quiz`) | Five plain-language questions and a shareable badge |
| Post-Quantum Encryption Lab (`/pqc-lab`) | Real ML-KEM-768 + AES-256-GCM key exchange, encryption and tamper detection |
| Enterprise CBOM Dashboard (`/dashboard`) | Upload a cryptographic bill of materials (CSV), map its columns, and get a Mosca-based risk score, urgency tier, fixes and a downloadable action plan |
| Quantum Readiness Reveal (`/reveal`) | Pick a fictional organisation (or your scored inventory) and reveal its exposure stage by stage on an explainable risk map, ending in an action plan |

## Run it locally

Requires Node.js 18+ and Python 3.11+. From the project root, once:

```bash
npm install --prefix web
python -m venv .venv
.venv\Scripts\pip install -e .[dev]
```

(On macOS/Linux use `.venv/bin/pip`.) Then start the website (port 3000) and the API (port 8000):

```bash
npm run dev
```

Run all tests (web + Python):

```bash
npm test
```

## Project layout

- `web/`: Next.js 14 website (TypeScript, Tailwind)
- `quantumshield/`: Python engine (FastAPI): CBOM parser, risk engine, ML-KEM implementation
- `tests/`: Python test suite
- `migrations/`: InsForge database schema for the anonymous community stats
- `deploy/`, `scripts/`: deployment bundle and helper scripts
- `docs/`: [design system](docs/DESIGN.md), [database](docs/DATABASE.md), [deployment](docs/DEPLOY.md), [pitch](docs/PITCH.md)

## License

QuantumShield India is open source under the [MIT License](LICENSE). You are free to use, modify and
self-host it, including inside your organisation so your inventory never leaves your network.
