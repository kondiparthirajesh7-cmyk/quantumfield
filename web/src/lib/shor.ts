/**
 * Exact small-number simulation of Shor's period-finding circuit, for teaching.
 *
 * Register sizes are tiny (N ≤ 35, Q = 128), so the state vector and the QFT
 * output distribution can be computed directly instead of approximated.
 */

export const DEMO_MODULI = [15, 21, 33, 35] as const;
export type DemoModulus = (typeof DEMO_MODULI)[number];
export const REGISTER_SIZE = 128; // Q = 2^7 input-register amplitudes

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

export function modPow(base: number, exp: number, mod: number): number {
  let result = 1;
  let b = base % mod;
  let e = exp;
  while (e > 0) {
    if (e & 1) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1;
  }
  return result;
}

export function coprimeBases(n: number): number[] {
  const out: number[] = [];
  for (let a = 2; a < n - 1; a++) if (gcd(a, n) === 1) out.push(a);
  return out;
}

export function findPeriod(a: number, n: number): number {
  let value = a % n;
  for (let r = 1; r <= n; r++) {
    if (value === 1) return r;
    value = (value * a) % n;
  }
  throw new Error(`No period found for ${a} mod ${n}`);
}

export type BaseQuality =
  | { ok: true; factors: [number, number]; half: number; gcdMinus: number; gcdPlus: number }
  | { ok: false; reason: string };

/** Shor's classical post-processing: a usable base has even r and a^(r/2) ≢ −1 (mod N). */
export function evaluateBase(a: number, n: number, r: number): BaseQuality {
  if (r % 2 !== 0) return { ok: false, reason: `Period r = ${r} is odd, so a^(r/2) is not an integer. Pick another base.` };
  const half = modPow(a, r / 2, n);
  if (half === n - 1) {
    return { ok: false, reason: `a^(r/2) ≡ −1 (mod ${n}), which yields only trivial factors. Pick another base.` };
  }
  const p = gcd(half - 1, n);
  const q = gcd(half + 1, n);
  return { ok: true, factors: [Math.min(p, q), Math.max(p, q)], half, gcdMinus: p, gcdPlus: q };
}

/** f(x) = a^x mod N across the input register. */
export function modularSequence(a: number, n: number, length = REGISTER_SIZE): number[] {
  return Array.from({ length }, (_, x) => modPow(a, x, n));
}

/**
 * After measuring the output register and seeing `measured`, the input register
 * collapses to the x with f(x) = measured. Applying the QFT gives
 * P(k) = |Σ_x e^{2πi·x·k/Q}|² / (|S|·Q), peaked near multiples of Q/r.
 */
export function qftDistribution(sequence: number[], measured: number): number[] {
  const q = sequence.length;
  const support = sequence.flatMap((v, x) => (v === measured ? [x] : []));
  if (support.length === 0) return new Array<number>(q).fill(0);
  const norm = support.length * q;
  return Array.from({ length: q }, (_, k) => {
    let re = 0;
    let im = 0;
    for (const x of support) {
      const angle = (2 * Math.PI * x * k) / q;
      re += Math.cos(angle);
      im += Math.sin(angle);
    }
    return (re * re + im * im) / norm;
  });
}

/**
 * Classical step after measuring peak k: expand k/Q as a continued fraction and
 * test each convergent's denominator d (and its small multiples) for a^d ≡ 1 mod N.
 */
export function periodFromPeak(k: number, q: number, a: number, n: number): number | null {
  if (k === 0) return null;
  const denominators: number[] = [];
  let [num, den] = [k, q];
  let [kPrev, kCur] = [1, 0]; // q₋₂ = 1, q₋₁ = 0
  while (den !== 0) {
    const term = Math.floor(num / den);
    [kPrev, kCur] = [kCur, term * kCur + kPrev];
    if (kCur >= n) break;
    denominators.push(kCur);
    [num, den] = [den, num - term * den];
  }
  // Skip the trivial first convergent (denominator 1); try each d and a few small
  // multiples, since a peak at k ≈ j·Q/r with gcd(j, r) > 1 reveals only a divisor of r.
  // Every valid m is a multiple of r, so the smallest one found is the best estimate.
  let best: number | null = null;
  for (const d of denominators) {
    if (d === 1) continue;
    for (let m = d; m < n; m += d) {
      if (modPow(a, m, n) === 1 && (best === null || m < best)) best = m;
    }
  }
  return best;
}

/** Count of trial divisions a naive classical search needs for N (up to √N). */
export function trialDivisionSteps(n: number): { steps: number; divisor: number } {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return { steps: d - 1, divisor: d };
  return { steps: Math.floor(Math.sqrt(n)) - 1, divisor: n };
}
