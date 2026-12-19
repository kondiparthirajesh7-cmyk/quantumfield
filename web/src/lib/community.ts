/**
 * Public, auth-free community data on InsForge (see migrations/ for the schema and access rules).
 *
 * Everything here runs with the PUBLIC anon key: visitors can only insert anonymous rows and read
 * aggregates or a shared report by its unguessable id. If the env vars are missing the features
 * quietly switch off, so the site still works without a database.
 */

import { createClient } from "@insforge/sdk";
import type { RiskReport } from "@/lib/api";

const BASE_URL = process.env.NEXT_PUBLIC_INSFORGE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_INSFORGE_ANON_KEY;

/** Matches the CHECK constraint on shared_reports.report (pg_column_size <= 512 KB). */
export const MAX_SHARED_REPORT_BYTES = 512 * 1024;

let client: ReturnType<typeof createClient> | null = null;

export function communityEnabled(): boolean {
  return Boolean(BASE_URL && ANON_KEY);
}

function db() {
  if (!BASE_URL || !ANON_KEY) throw new Error("Community features are not configured.");
  client ??= createClient({ baseUrl: BASE_URL, anonKey: ANON_KEY });
  return client.database;
}

function friendly(error: unknown, fallback: string): Error {
  const message = (error as { message?: string } | null)?.message ?? "";
  if (/too many submissions/i.test(message)) return new Error("Lots of activity right now. Please try again in a minute.");
  return new Error(message ? `${fallback} (${message})` : fallback);
}

// ---------------------------------------------------------------- quiz

export interface QuizStats {
  attempts: number;
  average_score: number;
  perfect_scores: number;
  last_24h: number;
  question_correct_rate: number[];
  tiers: Record<string, number>;
}

export async function recordQuizAttempt(attempt: { score: number; results: boolean[]; tier: string }): Promise<void> {
  const { error } = await db()
    .from("quiz_attempts")
    .insert([{ score: attempt.score, total: 5, results: attempt.results, tier: attempt.tier }]);
  if (error) throw friendly(error, "Could not record your result");
}

export async function fetchQuizStats(): Promise<QuizStats> {
  const { data, error } = await db().rpc("quiz_stats");
  if (error || !data) throw friendly(error, "Could not load community stats");
  return data as QuizStats;
}

// ---------------------------------------------------------------- PQC lab

export type LabOutcome = "verified" | "tamper_rejected" | "wrong_key_rejected";

export interface LabRun {
  outcome: LabOutcome;
  kem_backend: string;
  public_key_bytes: number;
  ciphertext_bytes: number;
  keygen_ms: number;
  encapsulate_ms: number;
  decapsulate_ms: number;
}

export interface LabStats {
  runs: number;
  verified: number;
  attacks_rejected: number;
  avg_keygen_ms: number;
  avg_encapsulate_ms: number;
  avg_decapsulate_ms: number;
  last_24h: number;
}

const clampMs = (ms: number) => Math.min(60_000, Math.max(0, Math.round(ms * 1000) / 1000));

export async function recordLabRun(run: LabRun): Promise<void> {
  const { error } = await db()
    .from("pqc_lab_runs")
    .insert([
      {
        ...run,
        kem_backend: run.kem_backend.slice(0, 100),
        keygen_ms: clampMs(run.keygen_ms),
        encapsulate_ms: clampMs(run.encapsulate_ms),
        decapsulate_ms: clampMs(run.decapsulate_ms),
      },
    ]);
  if (error) throw friendly(error, "Could not record the lab run");
}

export async function fetchLabStats(): Promise<LabStats> {
  const { data, error } = await db().rpc("pqc_lab_stats");
  if (error || !data) throw friendly(error, "Could not load lab stats");
  return data as LabStats;
}

// ---------------------------------------------------------------- shared dashboard reports

export interface SharedReport {
  id: string;
  source_name: string;
  crqc_years: number;
  created_at: string;
  report: RiskReport;
}

export function reportSizeBytes(report: RiskReport): number {
  return new TextEncoder().encode(JSON.stringify(report)).length;
}

/** Saves a snapshot and returns its id. The id is generated here, so it never needs reading back. */
export async function shareReport(report: RiskReport, sourceName: string): Promise<string> {
  if (reportSizeBytes(report) > MAX_SHARED_REPORT_BYTES) {
    throw new Error("This report is too large to share online (limit 512 KB). Use Print report or JSON instead.");
  }
  const id = crypto.randomUUID();
  const { error } = await db()
    .from("shared_reports")
    .insert([
      {
        id,
        source_name: sourceName.slice(0, 200) || "uploaded CBOM",
        crqc_years: report.crqc_years,
        total_assets: report.total_assets,
        exposure_index: report.quantum_exposure_index,
        report,
      },
    ]);
  if (error) throw friendly(error, "Could not share the report");
  return id;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchSharedReport(id: string): Promise<SharedReport | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error } = await db().rpc("get_shared_report", { report_id: id });
  if (error) throw friendly(error, "Could not load the shared report");
  return (data as SharedReport | null) ?? null;
}
