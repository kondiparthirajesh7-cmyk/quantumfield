"""Vercel Python serverless entry point: serves the QuantumShield FastAPI app at /api/*.

The deploy bundle (scripts/deploy.mjs) places the `quantumshield` package at the bundle root,
next to this `api/` folder. Every route in the app is already prefixed with /api, so the
original request path is handled unchanged.
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from quantumshield.api.app import app  # noqa: E402  (path set up above)

__all__ = ["app"]
