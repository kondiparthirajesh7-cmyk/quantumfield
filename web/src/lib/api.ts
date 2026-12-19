/**
 * Typed client for the QuantumShield FastAPI backend (proxied at /api by next.config.mjs).
 * Types mirror quantumshield/schemas/{cbom,risk}.py.
 */

export type Sensitivity = "Public" | "Internal" | "Confidential" | "Restricted";
export type Criticality = "Low" | "Medium" | "High" | "Mission-Critical";
export type MigrationStatus = "Not Started" | "In Review" | "PoC Stage" | "Migrated";
export type Severity = "Critical" | "High" | "Medium" | "Low" | "Informational";
export type Priority = "P0" | "P1" | "P2" | "P3";
export type QuantumThreat =
  | "Shor-Broken"
  | "Grover-Weakened"
  | "Grover-Resilient"
  | "Classically-Broken"
  | "PQC-Native"
  | "Unknown";

export interface CBOMEntry {
  app_name: string;
  algorithm: string;
  use_case: string;
  data_sensitivity: Sensitivity;
  retention_years: number;
  migration_estimate_years: number;
  business_criticality: Criticality;
  owner_team: string;
  migration_status: MigrationStatus;
}

export interface RowError {
  line: number;
  column: string | null;
  value: string | null;
  message: string;
}

export interface ParseResult {
  entries: CBOMEntry[];
  errors: RowError[];
  warnings: string[];
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
}

export interface AlgorithmProfile {
  input: string;
  family: string;
  canonical_name: string;
  threat: QuantumThreat;
  algorithm_risk: "Critical" | "High" | "Medium" | "Low" | "Safe";
  classical_security_bits: number | null;
  post_quantum_security_bits: number | null;
  note: string;
}

export interface MoscaEvaluation {
  shelf_life_years: number;
  migration_years: number;
  crqc_years: number;
  inequality_holds: boolean;
  margin_years: number;
  latest_safe_start_year: number;
  sndl_exposed: boolean;
  forgery_exposed: boolean;
}

export interface RemediationAction {
  priority: Priority;
  action: string;
  rationale: string;
  target_algorithm: string | null;
  reference: string | null;
  due_by_year: number | null;
  steps: string[];
}

export interface AssetRisk {
  entry: CBOMEntry;
  algorithm_profile: AlgorithmProfile;
  security_property: "Confidentiality" | "Authenticity" | "Integrity";
  mosca: MoscaEvaluation;
  risk_score: number;
  severity: Severity;
  findings: string[];
  remediation: RemediationAction[];
}

export interface MigrationUrgency {
  tier: 1 | 2 | 3;
  label: string;
  horizon: string;
  budget_band: string;
  rationale: string;
  backlog_system_years: number;
}

export interface TeamSummary {
  owner_team: string;
  assets: number;
  critical: number;
  sndl_exposed: number;
  mean_risk_score: number;
}

export interface RiskReport {
  quantum_exposure_index: number;
  exposure_band: Severity;
  crqc_years: number;
  assessed_year: number;
  total_assets: number;
  severity_counts: Record<Severity, number>;
  threat_counts: Record<string, number>;
  sndl_exposed_assets: number;
  index_components: { weighted_mean_asset_score: number; critical_asset_ratio: number; formula: string };
  migration_urgency: MigrationUrgency;
  assets: AssetRisk[];
  teams: TeamSummary[];
  remediation_plan: RemediationAction[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly rowErrors: RowError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Normalise FastAPI's three error shapes into one ApiError. */
async function toApiError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // Non-JSON: typically the Next.js proxy failing to reach the backend.
  }
  if (res.status === 500 && body === null) {
    return new ApiError(
      "The QuantumShield engine is not running or hit an internal error. Check that the backend is started (`uvicorn quantumshield.api.app:app`) and try again.",
      res.status,
    );
  }
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return new ApiError(detail, res.status);
  if (Array.isArray(detail)) {
    const first = detail[0] as { msg?: string; loc?: unknown[] } | undefined;
    return new ApiError(first?.msg ? `${first.msg} (${(first.loc ?? []).join(".")})` : "Validation failed", res.status);
  }
  if (detail && typeof detail === "object") {
    const d = detail as { message?: string; errors?: RowError[] };
    return new ApiError(d.message ?? "Request failed", res.status, d.errors ?? []);
  }
  return new ApiError(`Request failed (HTTP ${res.status})`, res.status);
}

async function request<T>(input: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new ApiError("Network error: could not reach the QuantumShield API.", 0);
  }
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

export function parseCbom(file: File, signal?: AbortSignal): Promise<ParseResult> {
  const form = new FormData();
  form.append("file", file);
  return request<ParseResult>("/api/cbom/parse", { method: "POST", body: form, signal });
}

export function assessEntries(entries: CBOMEntry[], crqcYears: number, signal?: AbortSignal): Promise<RiskReport> {
  return request<RiskReport>("/api/risk/assess", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries, crqc_years: crqcYears }),
    signal,
  });
}

export async function fetchSampleCsv(): Promise<File> {
  const res = await fetch("/sample-cbom", { cache: "no-store" });
  if (!res.ok) throw new ApiError("Sample dataset is unavailable.", res.status);
  const text = await res.text();
  return new File([text], "cbom_sample.csv", { type: "text/csv" });
}

// ---------------------------------------------------------------- PQC lab
// Mirrors quantumshield/schemas/pipeline.py

export interface StepLatency {
  step: string;
  ms: number;
}

export interface SchemeProfile {
  scheme: string;
  standard: string;
  quantum_safe: boolean;
  public_key_bytes: number;
  ciphertext_bytes: number;
  shared_secret_bytes: number;
  keygen_ms: number;
  encapsulate_ms: number;
  decapsulate_ms: number;
}

export interface KeyExchangeComparison {
  classical: SchemeProfile;
  post_quantum: SchemeProfile;
  public_key_size_ratio: number;
  ciphertext_size_ratio: number;
  extra_bytes_on_wire: number;
  summary: string;
}

export interface KeygenResponse {
  algorithm: string;
  standard: string;
  kem_backend: string;
  public_key_b64: string;
  public_key_bytes: number;
  public_key_sha256: string;
  decapsulation_key_b64: string;
  decapsulation_key_format: string;
  decapsulation_key_bytes: number;
  expanded_decapsulation_key_bytes: number;
  latency: StepLatency[];
  comparison: KeyExchangeComparison;
  warning: string;
}

export interface EncapsulateResponse {
  kem_ciphertext_b64: string;
  kem_ciphertext_bytes: number;
  public_key_bytes: number;
  shared_secret_bytes: number;
  shared_secret_snippet: string;
  kdf: string;
  aead: string;
  nonce_b64: string;
  aead_ciphertext_b64: string;
  tag_b64: string;
  aad: string;
  plaintext_bytes: number;
  latency: StepLatency[];
  total_ms: number;
  comparison: KeyExchangeComparison;
}

export interface DecapsulateRequest {
  decapsulation_key_b64: string;
  kem_ciphertext_b64: string;
  nonce_b64: string;
  aead_ciphertext_b64: string;
  tag_b64: string;
  aad: string;
}

export interface DecapsulateResponse {
  plaintext: string;
  plaintext_bytes: number;
  integrity_verified: boolean;
  shared_secret_bytes: number;
  shared_secret_snippet: string;
  decapsulation_key_format: string;
  latency: StepLatency[];
  total_ms: number;
}

const jsonPost = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const pqcKeygen = () => request<KeygenResponse>("/api/pqc/keygen", { method: "POST" });

export const pqcEncapsulate = (publicKeyB64: string, plaintext: string) =>
  request<EncapsulateResponse>("/api/pqc/encapsulate", jsonPost({ public_key_b64: publicKeyB64, plaintext }));

export const pqcDecapsulate = (body: DecapsulateRequest) =>
  request<DecapsulateResponse>("/api/pqc/decapsulate", jsonPost(body));

export interface HealthStatus {
  status: string;
  version: string;
  kem_backend: string;
}

export const apiHealth = (signal?: AbortSignal) => request<HealthStatus>("/api/health", { signal, cache: "no-store" });
