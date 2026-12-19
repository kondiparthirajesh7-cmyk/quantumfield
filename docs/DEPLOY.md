# Deployment

**Live site:** https://9rvmxyq7.insforge.site

Everything runs as one deployment on InsForge hosting (Vercel), on the free plan:

| Part | Runs as | Path |
|---|---|---|
| Website (Next.js) | Vercel Next.js app | `/`, `/simulator`, `/dashboard`, … |
| Risk engine + PQC API (FastAPI) | Vercel Python serverless function ([`deploy/api/index.py`](../deploy/api/index.py)) | `/api/*` |
| Community database | InsForge Postgres ([DATABASE.md](DATABASE.md)) | called from the browser |

[`deploy/vercel.json`](../deploy/vercel.json) routes `/api/*` to the Python function. Locally, the
same paths are proxied to `uvicorn` by [`web/next.config.mjs`](../web/next.config.mjs); that proxy is
switched off on Vercel.

## Redeploy

From the repo root:

```bash
npm run deploy
```

[`scripts/deploy.mjs`](../scripts/deploy.mjs) assembles `.deploy-bundle/` (the `web/` app, the
`quantumshield/` package, `samples/`, and the files in `deploy/`) and uploads it. To inspect the
bundle without deploying, run `npm run deploy -- --dry`.

The website's public settings are stored on InsForge as persistent deployment variables, so they
apply to every deploy:

```bash
npx -y @insforge/cli deployments env list
```

`NEXT_PUBLIC_INSFORGE_URL` and `NEXT_PUBLIC_INSFORGE_ANON_KEY` are public by design. Never add
the admin `api_key` from `.insforge/project.json` as a deployment variable.

## Notes

- The first `/api` request after a quiet period can take a few seconds while the Python function
  starts (a serverless cold start).
- Python dependencies for the function are in [`deploy/requirements.txt`](../deploy/requirements.txt).
  Keep them in step with `pyproject.toml`.
- Status of past deploys: `npx -y @insforge/cli deployments list`.
