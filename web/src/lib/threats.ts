/**
 * Attack-cost model for the threat simulator.
 *
 * Classical and Grover / lattice attacks are work factors (log2 operations) from the public cryptanalytic
 * literature, converted to wall-clock time at an ADJUSTABLE attacker speed. Shor attacks are not op counts:
 * they use published end-to-end resource estimates, and the user picks which estimate to apply.
 * Every result carries a confidence label so speculation is never shown as fact.
 */

export type AttackerMode = "classical" | "quantum";
export type TargetId = "rsa2048" | "ecc256" | "aes256" | "mlkem768";
export type Verdict = "broken" | "weakened" | "secure";
export type Confidence = "established" | "estimate" | "assumption";

export const SECONDS_PER_YEAR = 31_557_600;

/** User-adjustable assumptions. Defaults reproduce the original simulator. */
export interface Assumptions {
  /** log10 of attacker operations per second (classical and quantum alike). 18 = exascale. */
  log10OpsPerSecond: number;
  /** Which published Shor resource estimate to use for RSA-2048. */
  shorEstimate: "gidney2019" | "gidney2025";
}

export const DEFAULT_ASSUMPTIONS: Assumptions = { log10OpsPerSecond: 18, shorEstimate: "gidney2019" };

export const SHOR_ESTIMATES = {
  gidney2019: {
    label: "Gidney & Ekerå (2019)",
    seconds: 8 * 3600,
    summary: "≈ 20 million noisy physical qubits running for about 8 hours",
  },
  gidney2025: {
    label: "Gidney (2025)",
    seconds: 7 * 24 * 3600,
    summary: "under 1 million noisy physical qubits, in under a week (upper bound shown)",
  },
} as const;

interface AttackSpec {
  algorithm: string;
  /** Work factor as log2(operations), for attacks that are op counts. */
  log2Ops?: number;
  /** For Shor: wall-clock comes from the chosen published estimate. */
  shor?: "rsa" | "ecc";
  securityBits: number;
  verdict: Verdict;
  confidence: Confidence;
  resources: string;
  detail: string;
}

export interface Target {
  id: TargetId;
  name: string;
  family: string;
  usedFor: string;
  hardProblem: string;
  standard: string;
  attacks: Record<AttackerMode, AttackSpec>;
}

/** An attack evaluated under a set of assumptions. */
export interface AttackResult extends AttackSpec {
  seconds: number;
  label: string;
  /** What the number rests on, in one line. */
  basis: string;
}

export const TARGETS: readonly Target[] = [
  {
    id: "rsa2048",
    name: "RSA-2048",
    family: "Public-key · Integer factorisation",
    usedFor: "TLS certificates, VPN handshakes, code signing, Aadhaar eSign, UPI PKI",
    hardProblem: "Factor N = p × q, a 617-digit number",
    standard: "PKCS #1 / FIPS 186-5",
    attacks: {
      classical: {
        algorithm: "General Number Field Sieve (GNFS)",
        log2Ops: 112,
        securityBits: 112,
        verdict: "secure",
        confidence: "established",
        resources: "≈ 2¹¹² operations. Largest RSA key factored to date: RSA-250 (829 bits, 2020) after ~2,700 CPU core-years.",
        detail: "Sub-exponential, but every extra bit adds work. 2048-bit RSA is far beyond any classical supercomputer.",
      },
      quantum: {
        algorithm: "Shor's algorithm (quantum period finding)",
        shor: "rsa",
        securityBits: 0,
        verdict: "broken",
        confidence: "estimate",
        resources:
          "~20 million noisy physical qubits for 8 hours (Gidney & Ekerå, 2019), revised to under 1 million qubits in under a week (Gidney, 2025). No such machine exists today.",
        detail:
          "Shor turns factoring into finding the period of aˣ mod N, which a quantum Fourier transform does in polynomial time. A complete break, not a weakening.",
      },
    },
  },
  {
    id: "ecc256",
    name: "ECC-256 (P-256)",
    family: "Public-key · Elliptic-curve discrete log",
    usedFor: "ECDHE key exchange in TLS 1.3, ECDSA signatures, FIDO2 passkeys, mobile banking apps",
    hardProblem: "Recover k from Q = k·G on a 256-bit curve",
    standard: "FIPS 186-5 / SP 800-56A",
    attacks: {
      classical: {
        algorithm: "Pollard's rho",
        log2Ops: 128,
        securityBits: 128,
        verdict: "secure",
        confidence: "established",
        resources: "≈ 2¹²⁸ group operations; no sub-exponential classical attack is known for well-chosen curves.",
        detail: "Square-root generic attack only, which is why 256-bit curves match 3072-bit RSA classically.",
      },
      quantum: {
        algorithm: "Shor's algorithm for elliptic-curve discrete logs",
        shor: "ecc",
        securityBits: 0,
        verdict: "broken",
        confidence: "assumption",
        resources:
          "≈ 2,330 logical qubits (Roetteler et al., 2017), fewer than RSA-2048 needs. No published end-to-end wall-clock estimate exists.",
        detail:
          "The same period-finding idea applies to the elliptic-curve group. The time shown assumes ECC falls no slower than RSA-2048 under the same estimate, because its circuit is smaller.",
      },
    },
  },
  {
    id: "aes256",
    name: "AES-256",
    family: "Symmetric · Block cipher",
    usedFor: "Disk and database encryption, TLS record layer, backups, HSM key wrapping",
    hardProblem: "Search a 2²⁵⁶ keyspace",
    standard: "FIPS 197 / SP 800-38D",
    attacks: {
      classical: {
        algorithm: "Exhaustive key search",
        log2Ops: 256,
        securityBits: 256,
        verdict: "secure",
        confidence: "established",
        resources: "≈ 2²⁵⁶ trial encryptions. No practical shortcut exists after 25 years of public cryptanalysis.",
        detail: "Even every atom on Earth running as a computer would not dent this keyspace.",
      },
      quantum: {
        algorithm: "Grover's search",
        log2Ops: 128,
        securityBits: 128,
        verdict: "secure",
        confidence: "established",
        resources:
          "≈ 2¹²⁸ sequential Grover iterations, each a deep reversible AES circuit. Splitting across M machines only gains √M.",
        detail:
          "Grover gives only a quadratic speed-up: 256-bit security becomes about 128-bit, which is still infeasible. AES-128 drops to about 64-bit, which is why it should be upgraded.",
      },
    },
  },
  {
    id: "mlkem768",
    name: "ML-KEM-768",
    family: "Post-quantum · Module lattice KEM",
    usedFor: "Hybrid TLS 1.3 (X25519MLKEM768), VPN rekeying, long-lived data key wrapping",
    hardProblem: "Module Learning-With-Errors (MLWE) in dimension 768",
    standard: "NIST FIPS 203 (2024)",
    attacks: {
      classical: {
        algorithm: "Lattice reduction (BKZ with sieving)",
        log2Ops: 182,
        securityBits: 182,
        verdict: "secure",
        confidence: "established",
        resources: "≈ 2¹⁸² operations (core-SVP estimate), NIST security category 3, at least as hard as AES-192.",
        detail: "Designed so the best known attacks stay well above the 128-bit post-quantum target.",
      },
      quantum: {
        algorithm: "Quantum lattice sieving",
        log2Ops: 165,
        securityBits: 165,
        verdict: "secure",
        confidence: "established",
        resources: "≈ 2¹⁶⁵ operations. Shor's algorithm does not apply: lattice problems have no hidden period to find.",
        detail:
          "Quantum computers give only small, Grover-style gains against lattices. That is why NIST standardised ML-KEM to replace RSA and ECDH key exchange.",
      },
    },
  },
] as const;

const WORDS: [number, string][] = [
  [1e15, "quadrillion"],
  [1e12, "trillion"],
  [1e9, "billion"],
  [1e6, "million"],
  [1e3, "thousand"],
];

/** Human-readable duration with an honest "≈". */
export function formatDuration(seconds: number): string {
  if (seconds < 1) return "< 1 second";
  if (seconds < 120) return `≈ ${Math.round(seconds)} seconds`;
  if (seconds < 2 * 3600) return `≈ ${Math.round(seconds / 60)} minutes`;
  if (seconds < 2 * 86400) return `≈ ${Math.round(seconds / 3600)} hours`;
  if (seconds < 2 * SECONDS_PER_YEAR) return `≈ ${Math.round(seconds / 86400)} days`;
  const years = seconds / SECONDS_PER_YEAR;
  if (years >= 1e18) return `≈ 10${superscript(Math.floor(Math.log10(years)))} years`;
  for (const [n, word] of WORDS) if (years >= n) return `≈ ${Math.round(years / n)} ${word} years`;
  return `≈ ${Math.round(years)} years`;
}

export function evaluate(target: Target, mode: AttackerMode, a: Assumptions): AttackResult {
  const spec = target.attacks[mode];
  if (spec.shor) {
    const est = SHOR_ESTIMATES[a.shorEstimate];
    const base = a.shorEstimate === "gidney2025" ? "under a week" : formatDuration(est.seconds);
    return {
      ...spec,
      seconds: est.seconds,
      label: spec.shor === "ecc" ? `≤ RSA-2048 (${base.replace("≈ ", "")})` : base === "under a week" ? "< 1 week" : base,
      basis:
        spec.shor === "ecc"
          ? `Assumed no slower than RSA-2048 under ${est.label}. Attacker speed does not apply to Shor.`
          : `Published estimate: ${est.label}, ${est.summary}. Attacker speed does not apply to Shor.`,
    };
  }
  const seconds = 2 ** spec.log2Ops! / 10 ** a.log10OpsPerSecond;
  return {
    ...spec,
    seconds,
    label: formatDuration(seconds),
    basis: `2${superscript(spec.log2Ops!)} operations at 10${superscript(a.log10OpsPerSecond)} operations per second.`,
  };
}

export const TIMELINE_REFERENCES: readonly { label: string; seconds: number }[] = [
  { label: "1 hour", seconds: 3600 },
  { label: "Human lifetime", seconds: 80 * SECONDS_PER_YEAR },
  { label: "Age of universe", seconds: 13.8e9 * SECONDS_PER_YEAR },
];

export const LOG_AXIS_MAX = 66; // 10^66 s covers AES-256 classical even at the slowest attacker speed

export function logPosition(seconds: number): number {
  const log = Math.log10(Math.max(seconds, 1));
  return Math.min(100, Math.max(0, (log / LOG_AXIS_MAX) * 100));
}

export function superscript(n: number): string {
  const map: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
  return String(n)
    .split("")
    .map((d) => map[d] ?? d)
    .join("");
}

export const CONFIDENCE_LABEL: Record<Confidence, { text: string; className: string; help: string }> = {
  established: {
    text: "Established",
    className: "border-qs-teal/40 text-qs-teal-ink",
    help: "Work factor from public cryptanalysis; only the attacker speed is assumed.",
  },
  estimate: {
    text: "Published estimate",
    className: "border-amber-400/40 text-amber-300",
    help: "Resource estimate for hypothetical future hardware. No such quantum computer exists today.",
  },
  assumption: {
    text: "Assumption",
    className: "border-qs-lavender/40 text-qs-lavender-ink",
    help: "No published figure exists; the value shown is a stated assumption.",
  },
};

export function verdictStyle(verdict: Verdict): { text: string; ring: string; bg: string; label: string } {
  switch (verdict) {
    case "broken":
      return { text: "text-rose-300", ring: "ring-rose-400/30", bg: "bg-rose-500", label: "BROKEN" };
    case "weakened":
      return { text: "text-amber-300", ring: "ring-amber-400/30", bg: "bg-amber-400", label: "WEAKENED" };
    case "secure":
      return { text: "text-qs-teal-ink", ring: "ring-qs-teal/30", bg: "bg-qs-teal", label: "SECURE" };
  }
}
