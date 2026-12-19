# Community database (InsForge)

QuantumShield India is open source and has **no login**. The website talks to an
[InsForge](https://insforge.dev) Postgres database directly from the browser using the project's
**public anon key**, so every rule below is written assuming anyone on the internet can call the
database. Schema and rules live in [`migrations/`](../migrations).

## What is stored

| Table | Written when | Contents | Who can read it |
|---|---|---|---|
| `quiz_attempts` | A quiz is finished | Score, which answers were right, tier. **No name.** | Nobody directly; aggregates via `quiz_stats()` |
| `pqc_lab_runs` | A PQC Lab decryption finishes or is rejected | Outcome and ML-KEM timings. **No message or keys.** | Nobody directly; aggregates via `pqc_lab_stats()` |
| `shared_reports` | Someone clicks **Share** on the dashboard and confirms the warning | A snapshot of that risk report | Only via `get_shared_report(id)` with the exact link id; reports cannot be listed |

## How it is locked down

- **Insert-only.** The `anon` role may `INSERT`, and only into the columns listed in the
  migration (it cannot set `id` on stats tables or `created_at` anywhere). There are no
  `SELECT`, `UPDATE` or `DELETE` grants or policies, so raw rows cannot be read, edited or removed.
- **Validated rows.** `CHECK` constraints bound every value: the score must match the answers,
  tiers and outcomes come from fixed lists, timings are within 0–60 s, and reports are ≤ 512 KB.
- **Reads through functions.** `quiz_stats()`, `pqc_lab_stats()` and `get_shared_report(uuid)` are
  `SECURITY DEFINER` with an empty `search_path`, return only aggregates or one report by id, and
  are the only things `anon` may execute.
- **Rate cap.** A trigger refuses inserts beyond 120 per minute (quiz and lab tables) and 20 per
  minute (shared reports) across all visitors.
- **No accounts.** Sign-up is disabled in [`insforge.toml`](../insforge.toml).

The InsForge advisor still lists the stats functions as "SECURITY DEFINER callable by anon" and
the insert policies as permissive. Both are by design for a public, login-free site; its suggested
fix (`user_id = auth.uid()`) needs logins.

## Setup

1. Link the project: `npx -y @insforge/cli link --project-id <id>`
2. Apply the schema: `npx -y @insforge/cli db migrations up --all`
3. Put the public settings in `web/.env.local` (git-ignored):
   ```
   NEXT_PUBLIC_INSFORGE_URL=https://<app-key>.<region>.insforge.app
   NEXT_PUBLIC_INSFORGE_ANON_KEY=<value of: npx -y @insforge/cli secrets get ANON_KEY>
   ```
   Never put the admin `api_key` from `.insforge/project.json` in the website.

Without these variables the site still works; the community panels and the Share button are hidden.

## Verify

```bash
npm run verify:db
```

This runs [`scripts/verify_db.py`](../scripts/verify_db.py), which uses only the public key to
confirm 22 rules: allowed inserts succeed, invalid rows are refused, raw rows cannot be read,
updated or deleted, reports cannot be listed or overwritten, and sign-up is disabled. It leaves
test rows behind (quiz/lab rows, plus reports named `verify-script.csv`); remove them with
`npx -y @insforge/cli db query` if needed.
