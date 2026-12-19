"use client";

import { useId, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronDown, KeyRound, Lock, Unlock, XCircle } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { PeriodFindingExplainer } from "@/components/simulator/PeriodFindingExplainer";
import { gcd, modPow } from "@/lib/shor";
import { SECONDS_PER_YEAR, formatDuration, superscript } from "@/lib/threats";

const CHAPTERS = [
  { id: "rsa-basics", title: "RSA in one minute" },
  { id: "hard-problem", title: "Why factoring is hard" },
  { id: "shor", title: "Shor's shortcut: period finding" },
  { id: "real-threat", title: "From toy numbers to RSA-2048" },
] as const;

/** Guided walkthrough: four chapters, each with an interactive demo and a comprehension check. */
export function ShorWalkthrough() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Chapters" className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col">
          {CHAPTERS.map((c, i) => (
            <li key={c.id} className="shrink-0">
              <a
                href={`#${c.id}`}
                className="flex items-center gap-2 rounded-lg border border-qs-line bg-qs-surface px-3 py-2 text-sm text-qs-muted-strong transition-colors hover:border-qs-primary/50 hover:text-qs-ink"
              >
                <span className="font-mono text-[11px] text-qs-primary">{String(i + 1).padStart(2, "0")}</span>
                {c.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-6">
        <Chapter index={0}>
          <RsaToy />
          <Deeper>
            Real RSA uses two random primes of about 1,024 bits each, so n has 2,048 bits (617 decimal digits). The public
            exponent is almost always 65,537. The maths is exactly what you see here, only with enormous numbers.
          </Deeper>
          <Check
            question="An attacker sees the public key (n and e). What would let them compute the private key d?"
            options={["A faster computer to run RSA", "The two prime factors p and q of n", "The encrypted message", "The value of e squared"]}
            correct={1}
            explanation="d is computed from (p − 1)(q − 1). Whoever can factor n into p and q can rebuild the private key. RSA's security is the difficulty of that factoring."
          />
        </Chapter>

        <Chapter index={1}>
          <FactoringCost />
          <Deeper>
            Trial division is the naive method. The best classical algorithm, the General Number Field Sieve, is much faster
            but still sub-exponential: for RSA-2048 it needs roughly 2¹¹² operations, far beyond any computer. The record so
            far is RSA-250, an 829-bit number, factored in 2020 after about 2,700 CPU core-years.
          </Deeper>
          <Check
            question="Why doesn't a faster classical computer simply solve the problem?"
            options={[
              "Because RSA keys are kept secret",
              "Each extra digit multiplies the work, so speed-ups are swamped by modest increases in key size",
              "Because classical computers cannot do modular arithmetic",
              "Because factoring is impossible",
            ]}
            correct={1}
            explanation="Factoring work grows explosively with the size of n. Adding a few hundred bits to the key outpaces any realistic hardware improvement."
          />
        </Chapter>

        <Chapter index={2}>
          <p className="mb-4 text-sm text-qs-muted-strong">
            Shor&apos;s algorithm doesn&apos;t search for factors. It finds the <b className="text-qs-ink">period r</b> of
            f(x) = aˣ mod N, and a period is something quantum interference finds very efficiently. Play the five stages, step
            backwards and forwards, or replay with another N. Every value is computed exactly.
          </p>
          <PeriodFindingExplainer />
          <Check
            question="What does the quantum part of Shor's algorithm actually find?"
            options={[
              "The prime factors directly",
              "The private key d",
              "The period r of aˣ mod N, which a classical gcd then turns into factors",
              "Every possible key at once",
            ]}
            correct={2}
            explanation="The quantum computer finds the period. Simple classical maths, gcd(a^(r/2) ± 1, N), then yields the factors. It is not 'trying every key at once'."
          />
        </Chapter>

        <Chapter index={3}>
          <div className="grid gap-3 md:grid-cols-3">
            <Fact label="This page" value="N ≤ 35" note="Exact simulation on a classical computer. Educational only." />
            <Fact label="Real RSA-2048" value="617 digits" note="Far beyond simulation; needs a fault-tolerant quantum computer." />
            <Fact
              label="Published estimate"
              value="< 1M qubits"
              note="Noisy physical qubits, under a week (Gidney, 2025). No such machine exists today."
            />
          </div>
          <p className="mt-4 text-sm text-qs-muted-strong">
            Shor&apos;s work grows only polynomially with the size of N, while the best classical attack grows sub-exponentially.
            That gap is why a large, error-corrected quantum computer would break RSA and elliptic-curve cryptography
            completely, rather than just weakening it. It is also why data recorded today matters: it can be decrypted once
            such a machine exists.
          </p>
          <Check
            question="Is RSA-2048 broken today?"
            options={[
              "Yes, quantum computers already break it",
              "No, but encrypted data recorded today could be decrypted once a large quantum computer exists",
              "No, and it never will be",
            ]}
            correct={1}
            explanation="No quantum computer can attack RSA-2048 today. The risk is to long-lived data harvested now and to signatures that must stay trustworthy for years."
          />
        </Chapter>
      </div>
    </div>
  );
}

function Chapter({ index, children }: { index: number; children: React.ReactNode }) {
  const c = CHAPTERS[index]!;
  return (
    <section id={c.id} className="scroll-mt-6" aria-labelledby={`${c.id}-title`}>
      <Panel title={`${String(index + 1).padStart(2, "0")} · ${c.title}`} path={`~/quantumshield/explain --chapter ${index + 1}`}>
        <h3 id={`${c.id}-title`} className="sr-only">
          {c.title}
        </h3>
        <div className="space-y-4">{children}</div>
      </Panel>
    </section>
  );
}

function Deeper({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="rounded-lg border border-qs-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-qs-ink"
      >
        <ChevronDown className={`h-4 w-4 text-qs-primary transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        Go deeper
      </button>
      {open ? (
        <p id={id} className="border-t border-qs-line px-3 py-2 text-sm text-qs-muted-strong">
          {children}
        </p>
      ) : null}
    </div>
  );
}

function Check({ question, options, correct, explanation }: { question: string; options: string[]; correct: number; explanation: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const name = useId();
  const right = picked === correct;
  return (
    <fieldset className="rounded-xl border border-qs-primary/30 bg-qs-primary-soft/40 p-4">
      <legend className="px-1 font-mono text-[11px] uppercase tracking-[0.16em] text-qs-primary">Quick check</legend>
      <p className="text-sm font-medium text-qs-ink">{question}</p>
      <div className="mt-3 grid gap-2">
        {options.map((o, i) => {
          const chosen = picked === i;
          const showRight = picked !== null && i === correct;
          return (
            <label
              key={o}
              className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                showRight
                  ? "border-qs-teal/60 bg-qs-teal-soft text-qs-ink"
                  : chosen
                    ? "border-rose-400/60 bg-rose-500/10 text-qs-ink"
                    : "border-qs-line bg-qs-surface text-qs-muted-strong hover:border-qs-line-strong"
              }`}
            >
              <input type="radio" name={name} checked={chosen} onChange={() => setPicked(i)} className="mt-1 accent-qs-primary" />
              {o}
            </label>
          );
        })}
      </div>
      <AnimatePresence>
        {picked !== null ? (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="status"
            className="mt-3 flex items-start gap-2 text-sm text-qs-ink"
          >
            {right ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-qs-teal" aria-hidden />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden />
            )}
            <span>
              <b>{right ? "Correct. " : "Not quite. "}</b>
              {explanation}
            </span>
          </motion.p>
        ) : null}
      </AnimatePresence>
    </fieldset>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
      <p className="hud-label">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold text-qs-ink">{value}</p>
      <p className="mt-1 text-xs text-qs-muted-strong">{note}</p>
    </div>
  );
}

// ---------------------------------------------------------------- RSA toy

const SMALL_PRIMES = [5, 7, 11, 13, 17, 19, 23, 29];
const EXPONENTS = [3, 5, 7, 11, 13, 17, 19, 23];

function modInverse(a: number, m: number): number {
  let [oldR, r] = [a, m];
  let [oldS, s] = [1, 0];
  while (r !== 0) {
    const q = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  return ((oldS % m) + m) % m;
}

function RsaToy() {
  const [p, setP] = useState(11);
  const [q, setQ] = useState(17);
  const [m, setM] = useState(42);
  const ids = { p: useId(), q: useId(), m: useId() };

  const k = useMemo(() => {
    const n = p * q;
    const phi = (p - 1) * (q - 1);
    const e = EXPONENTS.find((x) => gcd(x, phi) === 1) ?? 3;
    const d = modInverse(e, phi);
    const msg = Math.min(Math.max(2, m), n - 1);
    const c = modPow(msg, e, n);
    const back = modPow(c, d, n);
    return { n, phi, e, d, msg, c, back };
  }, [p, q, m]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-qs-muted-strong">
        RSA hides a message inside modular arithmetic. Pick two small primes and a message. Everything below is computed
        live, with exactly the same formulas real RSA uses.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <PrimeSelect id={ids.p} label="Prime p" value={p} other={q} onChange={setP} />
        <PrimeSelect id={ids.q} label="Prime q" value={q} other={p} onChange={setQ} />
        <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-3">
          <div className="flex items-baseline justify-between">
            <label htmlFor={ids.m} className="text-xs text-qs-muted-strong">
              Message m (a number)
            </label>
            <span className="font-mono text-sm text-qs-primary">{k.msg}</span>
          </div>
          <input id={ids.m} type="range" className="qs-range mt-3" min={2} max={k.n - 1} value={k.msg} onChange={(e) => setM(Number(e.target.value))} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-qs-primary/40 bg-qs-primary-soft/50 p-4">
          <p className="hud-label flex items-center gap-1.5 text-qs-primary">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Public key (everyone sees)
          </p>
          <p className="mt-2 font-mono text-sm text-qs-ink">
            n = p × q = {p} × {q} = <b>{k.n}</b>
          </p>
          <p className="font-mono text-sm text-qs-ink">e = {k.e}</p>
          <p className="mt-3 font-mono text-sm text-qs-ink">
            encrypt: c = m<sup>e</sup> mod n = {k.msg}
            <sup>{k.e}</sup> mod {k.n} = <b className="text-qs-primary">{k.c}</b>
          </p>
        </div>
        <div className="rounded-xl border border-qs-lavender/40 bg-qs-lavender-soft/50 p-4">
          <p className="hud-label flex items-center gap-1.5 text-qs-lavender-ink">
            <KeyRound className="h-3.5 w-3.5" aria-hidden /> Private key (only the owner)
          </p>
          <p className="mt-2 font-mono text-sm text-qs-ink">
            φ = (p−1)(q−1) = {k.phi} · d = e<sup>−1</sup> mod φ = <b>{k.d}</b>
          </p>
          <p className="mt-3 font-mono text-sm text-qs-ink">
            decrypt: c<sup>d</sup> mod n = {k.c}
            <sup>{k.d}</sup> mod {k.n} = <b className="text-qs-teal-ink">{k.back}</b>
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-qs-muted-strong">
            <Unlock className="h-3.5 w-3.5" aria-hidden /> {k.back === k.msg ? "Recovered the original message." : "Mismatch."} Computing d needed p and q.
          </p>
        </div>
      </div>
    </div>
  );
}

function PrimeSelect({ id, label, value, other, onChange }: { id: string; label: string; value: number; other: number; onChange: (v: number) => void }) {
  return (
    <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-3">
      <p id={id} className="text-xs text-qs-muted-strong">
        {label}
      </p>
      <div role="radiogroup" aria-labelledby={id} className="mt-2 flex flex-wrap gap-1">
        {SMALL_PRIMES.map((x) => (
          <button
            key={x}
            type="button"
            role="radio"
            aria-checked={value === x}
            disabled={x === other}
            onClick={() => onChange(x)}
            className={`min-w-[2.25rem] rounded-md border px-1.5 py-1 font-mono text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
              value === x ? "border-qs-primary bg-qs-primary text-qs-on-primary" : "border-qs-line bg-qs-surface text-qs-ink hover:border-qs-line-strong"
            }`}
          >
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- factoring cost

const OPS_PER_SECOND = 1e18;

function FactoringCost() {
  const [digits, setDigits] = useState(40);
  const id = useId();
  // Trial division tries divisors up to √n, i.e. about 10^(digits/2) of them (an upper bound; half are even).
  const log10Divisions = digits / 2;
  // Work in log space: 10^310 overflows a JavaScript number.
  const log10Seconds = log10Divisions - Math.log10(OPS_PER_SECOND);
  const log10Years = log10Seconds - Math.log10(SECONDS_PER_YEAR);
  const label = log10Years < 15 ? formatDuration(10 ** log10Seconds) : `≈ 10${superscript(Math.floor(log10Years))} years`;
  const feasible = log10Years < 2;
  return (
    <div className="space-y-3">
      <p className="text-sm text-qs-muted-strong">
        The obvious attack is to try dividing n by every number up to √n. Drag the size of n and watch the work explode. Each
        division is counted as one operation on an exascale machine (10¹⁸ per second).
      </p>
      <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
        <div className="flex items-baseline justify-between">
          <label htmlFor={id} className="text-sm text-qs-ink">
            Size of n
          </label>
          <span className="font-mono text-sm text-qs-primary">{digits} digits</span>
        </div>
        <input id={id} type="range" className="qs-range mt-3" min={10} max={620} step={10} value={digits} onChange={(e) => setDigits(Number(e.target.value))} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="hud-label">Trial divisions needed</p>
            <p className="mt-1 font-mono text-xl text-qs-ink">≈ 10{superscript(Math.round(log10Divisions))}</p>
          </div>
          <div>
            <p className="hud-label">Time at 10¹⁸ divisions/s</p>
            <p className={`mt-1 font-mono text-xl ${feasible ? "text-amber-300" : "text-qs-teal-ink"}`}>{label}</p>
          </div>
        </div>
        <p className="mt-3 font-mono text-[11px] text-qs-muted">
          {digits >= 610 ? "≈ RSA-2048 size (617 digits). " : ""}Naive method only: an upper bound that overstates the work compared with
          the best real algorithm.
        </p>
      </div>
    </div>
  );
}
