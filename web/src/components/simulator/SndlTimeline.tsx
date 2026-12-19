"use client";

import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  Banknote,
  FlaskConical,
  HeartPulse,
  IdCard,
  LockKeyhole,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  SlidersHorizontal,
  Unlock,
  type LucideIcon,
} from "lucide-react";

const AXIS_START = 2020;
const AXIS_END = 2060;

type Phase = "before" | "harvested" | "exposed" | "expired-safe" | "expired-leaked" | "pqc";

const pct = (year: number) => ((Math.min(Math.max(year, AXIS_START), AXIS_END) - AXIS_START) / (AXIS_END - AXIS_START)) * 100;

function phaseFor(year: number, encrypted: number, qDay: number, expiry: number, pqc: boolean): Phase {
  if (year < encrypted) return "before";
  if (pqc) return "pqc";
  if (year < qDay) return year >= expiry ? "expired-safe" : "harvested";
  if (qDay >= expiry) return "expired-safe";
  return year < expiry ? "exposed" : "expired-leaked";
}

const PHASE_COPY: Record<Phase, { title: string; body: string; tone: "zinc" | "cyan" | "rose" | "emerald" }> = {
  before: { title: "Not yet encrypted", body: "Move the cursor forward to watch the record being encrypted and sent.", tone: "zinc" },
  harvested: {
    title: "Harvested & stored",
    body: "An adversary has copied the RSA/ECDH-protected ciphertext off the wire. It looks safe today, but it is sitting in their archive waiting.",
    tone: "cyan",
  },
  exposed: {
    title: "Decrypted retroactively",
    body: "In this scenario a cryptographically relevant quantum computer runs Shor's algorithm on the recorded key exchange. Data that must still be secret is now readable.",
    tone: "rose",
  },
  "expired-leaked": {
    title: "Secrecy window breached",
    body: "The data has aged out, but it was readable to the adversary during the years it still mattered.",
    tone: "rose",
  },
  "expired-safe": {
    title: "Expired before Q-Day",
    body: "The data's confidentiality period ended before the hypothetical quantum computer arrived, so recorded ciphertext no longer matters.",
    tone: "emerald",
  },
  pqc: {
    title: "Protected by ML-KEM-768",
    body: "The session key was established with ML-KEM (FIPS 203). Recorded ciphertext is useless to Shor's algorithm, so there is no retroactive exposure.",
    tone: "emerald",
  },
};

const TONE: Record<"zinc" | "cyan" | "rose" | "emerald", string> = {
  zinc: "border-qs-line bg-qs-surface-2 text-qs-ink",
  cyan: "border-qs-primary/40 bg-qs-primary-soft text-qs-ink",
  rose: "border-rose-400/50 bg-rose-500/10 text-rose-100",
  emerald: "border-qs-teal/40 bg-qs-teal-soft text-qs-ink",
};

/** Example data types. Confidentiality periods are ILLUSTRATIVE assumptions, labelled as such in the UI. */
const PRESETS: { id: string; label: string; years: number; Icon: LucideIcon; why: string }[] = [
  { id: "medical", label: "Medical records", years: 30, Icon: HeartPulse, why: "Diagnoses and genetic data stay sensitive for a patient's lifetime." },
  { id: "banking", label: "Banking data", years: 10, Icon: Banknote, why: "Account and transaction records are commonly kept for years after the fact." },
  { id: "research", label: "Confidential research", years: 15, Icon: FlaskConical, why: "Unpublished designs and trade secrets keep their value for a long time." },
  { id: "identity", label: "Identity documents", years: 25, Icon: IdCard, why: "Identity numbers and biometrics rarely change, so a leak lasts for decades." },
];

type EventKind = "fact" | "plan" | "assumption" | "hypothetical";
const KIND_STYLE: Record<EventKind, { label: string; className: string }> = {
  fact: { label: "Fact", className: "border-qs-teal/40 text-qs-teal-ink" },
  plan: { label: "Draft plan", className: "border-amber-400/40 text-amber-300" },
  assumption: { label: "Your assumption", className: "border-qs-primary/40 text-qs-primary" },
  hypothetical: { label: "Hypothetical", className: "border-qs-lavender/40 text-qs-lavender-ink" },
};

interface TimelineEvent {
  id: string;
  year: number;
  title: string;
  kind: EventKind;
  body: string;
}

const DEFAULTS = { preset: "medical", encrypted: 2024, shelfLife: 30, qDay: 2035, migration: 5 };

export function SndlTimeline() {
  const [preset, setPreset] = useState<string>(DEFAULTS.preset);
  const [encrypted, setEncrypted] = useState(DEFAULTS.encrypted);
  const [shelfLife, setShelfLife] = useState(DEFAULTS.shelfLife);
  const [qDay, setQDay] = useState(DEFAULTS.qDay);
  const [migration, setMigration] = useState(DEFAULTS.migration);
  const [year, setYear] = useState(2024);
  const [pqc, setPqc] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [eventId, setEventId] = useState<string | null>(null);
  // The visitor's real current year, computed in the browser (the page itself is prerendered).
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(new Date().getFullYear()), []);

  const expiry = encrypted + shelfLife;
  const exposedYears = pqc ? 0 : Math.max(0, expiry - Math.max(qDay, encrypted));
  const phase = phaseFor(year, encrypted, qDay, expiry, pqc);
  const copy = PHASE_COPY[phase];
  const exposed = phase === "exposed" || phase === "expired-leaked";

  // Mosca: data captured now stays secret for X years and migration takes Y years. It is safe only if
  // X + Y <= Z (years until Q-Day), i.e. migration must START by Q-Day - X - Y.
  const startBy = qDay - shelfLife - migration;
  const thisYear = now ?? DEFAULTS.encrypted;
  const late = startBy < thisYear;

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setYear((y) => {
        if (y >= AXIS_END) {
          setPlaying(false);
          return y;
        }
        return y + 1;
      });
    }, 300);
    return () => window.clearInterval(id);
  }, [playing]);

  const exposureStart = Math.max(qDay, encrypted);
  const showExposure = !pqc && exposedYears > 0;

  const events: TimelineEvent[] = [
    {
      id: "fips",
      year: 2024,
      kind: "fact",
      title: "NIST publishes FIPS 203, 204, 205",
      body: "The first post-quantum standards (ML-KEM, ML-DSA, SLH-DSA) were published in August 2024. Migration can start today.",
    },
    {
      id: "deprecate",
      year: 2030,
      kind: "plan",
      title: "RSA & ECC deprecated (NIST draft)",
      body: "NIST IR 8547 (initial public draft, Nov 2024) proposes deprecating 112-bit quantum-vulnerable algorithms by 2030.",
    },
    {
      id: "disallow",
      year: 2035,
      kind: "plan",
      title: "RSA & ECC disallowed (NIST draft)",
      body: "The same draft proposes disallowing quantum-vulnerable public-key algorithms by 2035.",
    },
    {
      id: "encrypt",
      year: encrypted,
      kind: "assumption",
      title: `Data sent in ${encrypted}`,
      body: "You set when this data is sent. Anything protected by RSA or ECDH key exchange can be copied and stored by an adversary.",
    },
    {
      id: "expiry",
      year: expiry,
      kind: "assumption",
      title: `Must stay secret until ${expiry}`,
      body: `Your confidentiality period: ${shelfLife} years. Mosca calls this X, the shelf life.`,
    },
    {
      id: "qday",
      year: qDay,
      kind: "hypothetical",
      title: `Quantum computer arrives in ${qDay}`,
      body: "Nobody knows when a cryptographically relevant quantum computer will exist. This is a scenario, not a prediction. Mosca calls the years until then Z.",
    },
  ];
  const event = events.find((e) => e.id === eventId) ?? null;

  const choosePreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPreset(id);
    setShelfLife(p.years);
  };
  const reset = () => {
    setPreset(DEFAULTS.preset);
    setEncrypted(DEFAULTS.encrypted);
    setShelfLife(DEFAULTS.shelfLife);
    setQDay(DEFAULTS.qDay);
    setMigration(DEFAULTS.migration);
    setYear(2024);
    setPqc(false);
    setPlaying(false);
    setEventId(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="hud-label">1 · What kind of data?</p>
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 rounded-md border border-qs-line px-2 py-1 font-mono text-[11px] text-qs-ink hover:border-qs-primary/50 hover:text-qs-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
          </button>
        </div>
        <div role="radiogroup" aria-label="Example data" className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {PRESETS.map((p) => {
            const active = p.id === preset;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => choosePreset(p.id)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  active ? "border-qs-primary/60 bg-qs-primary-soft shadow-glow-cyan" : "border-qs-line bg-qs-surface-2 hover:border-qs-line-strong"
                }`}
              >
                <p.Icon className={`h-4 w-4 ${active ? "text-qs-primary" : "text-qs-muted"}`} aria-hidden />
                <span className="mt-2 block text-sm font-semibold text-qs-ink">{p.label}</span>
                <span className="mt-0.5 block font-mono text-[11px] text-qs-muted-strong">≈ {p.years} yrs secret (illustrative)</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-qs-muted">
          {PRESETS.find((p) => p.id === preset)?.why ?? "Custom confidentiality period."} Periods are illustrative examples, not legal
          retention rules. Adjust them below.
        </p>
      </div>

      <div>
        <p className="hud-label mb-3 flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /> 2 · Your assumptions
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Slider label="Data sent in" value={encrypted} min={2020} max={2030} onChange={setEncrypted} suffix="" />
          <Slider
            label="Must stay secret for (X)"
            value={shelfLife}
            min={1}
            max={40}
            onChange={(v) => {
              setShelfLife(v);
              setPreset("custom");
            }}
            suffix=" yrs"
          />
          <Slider label="Migration takes (Y)" value={migration} min={1} max={15} onChange={setMigration} suffix=" yrs" />
          <Slider label="Quantum computer arrives (hypothetical)" value={qDay} min={2028} max={2055} onChange={setQDay} suffix="" accent="violet" />
        </div>
      </div>

      <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
        <p className="hud-label mb-14">3 · Watch the data packet travel</p>
        <div className="relative h-16">
          <div className="absolute inset-x-0 top-7 h-2 rounded-full bg-qs-line-strong" />
          <motion.div
            className="absolute top-7 h-2 rounded-full bg-qs-primary/70"
            animate={{ left: `${pct(encrypted)}%`, width: `${pct(expiry) - pct(encrypted)}%` }}
            transition={{ type: "spring", stiffness: 140, damping: 22 }}
          />
          <AnimatePresence>
            {showExposure ? (
              <motion.div
                className="absolute top-6 h-4 rounded-full bg-rose-500/80"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, left: `${pct(exposureStart)}%`, width: `${pct(expiry) - pct(exposureStart)}%` }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 140, damping: 22 }}
              />
            ) : null}
          </AnimatePresence>

          <Marker year={encrypted} label={`Sent ${encrypted}`} icon={<LockKeyhole className="h-3.5 w-3.5" />} tone="cyan" />
          <Marker year={qDay} label={`Q-Day ${qDay}?`} icon={<Unlock className="h-3.5 w-3.5" />} tone="violet" below />
          <Marker year={expiry} label={`Secret until ${expiry}`} icon={<Archive className="h-3.5 w-3.5" />} tone="zinc" />

          <motion.div
            className="absolute top-2 z-10 h-12 w-0.5 bg-qs-primary shadow-[0_0_12px_rgba(34,211,238,0.7)]"
            animate={{ left: `${pct(year)}%` }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
          >
            <span
              className={`absolute -top-10 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                exposed ? "bg-rose-500 text-white" : pqc && year >= encrypted ? "bg-qs-teal text-qs-on-primary" : "bg-qs-primary text-qs-on-primary"
              }`}
            >
              {exposed ? <Unlock className="h-3 w-3" aria-hidden /> : <LockKeyhole className="h-3 w-3" aria-hidden />}
              {year}
            </span>
          </motion.div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!playing && year >= AXIS_END) setYear(encrypted);
              setPlaying((p) => !p);
            }}
            aria-label={playing ? "Pause timeline" : "Play timeline"}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-qs-primary/50 bg-qs-primary-soft text-qs-primary hover:bg-qs-primary/20"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <label className="sr-only" htmlFor="sndl-year">
            Current year
          </label>
          <input
            id="sndl-year"
            type="range"
            className="qs-range"
            min={AXIS_START}
            max={AXIS_END}
            value={year}
            onChange={(e) => {
              setPlaying(false);
              setYear(Number(e.target.value));
            }}
          />
        </div>
        <div className="mt-1 flex justify-between pl-12 font-mono text-[10px] text-qs-muted">
          {[2020, 2030, 2040, 2050, 2060].map((y) => (
            <span key={y}>{y}</span>
          ))}
        </div>

        <div className="mt-5 border-t border-qs-line pt-4">
          <p className="hud-label mb-2">Timeline events · select one</p>
          <div className="flex flex-wrap gap-2">
            {events
              .slice()
              .sort((a, b) => a.year - b.year)
              .map((e) => (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={eventId === e.id}
                  onClick={() => {
                    setEventId((cur) => (cur === e.id ? null : e.id));
                    setPlaying(false);
                    setYear(e.year);
                  }}
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                    eventId === e.id
                      ? "border-qs-primary/60 bg-qs-primary-soft text-qs-ink"
                      : "border-qs-line bg-qs-surface text-qs-muted-strong hover:border-qs-line-strong"
                  }`}
                >
                  <span className="font-mono text-qs-ink">{e.year}</span>
                  <span className={`rounded border px-1 font-mono text-[9.5px] uppercase tracking-[0.1em] ${KIND_STYLE[e.kind].className}`}>
                    {KIND_STYLE[e.kind].label}
                  </span>
                  <span className="hidden sm:inline">{e.title}</span>
                </button>
              ))}
          </div>
          <AnimatePresence mode="wait">
            {event ? (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-3 rounded-lg border border-qs-line bg-qs-surface p-3 text-sm"
                aria-live="polite"
              >
                <p className="font-semibold text-qs-ink">
                  {event.year} · {event.title}
                </p>
                <p className="mt-1 text-qs-muted-strong">{event.body}</p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={phase}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className={`rounded-xl border p-4 ${TONE[copy.tone]}`}
            role="status"
            aria-live="polite"
          >
            <p className="hud-label">status @ {year}</p>
            <p className="mt-1 text-lg font-semibold">{copy.title}</p>
            <p className="mt-1 text-sm">{copy.body}</p>
          </motion.div>
        </AnimatePresence>

        <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="hud-label">Retroactive exposure</p>
              <p className={`mt-1 font-mono text-3xl ${exposedYears > 0 ? "text-rose-300" : "text-qs-teal-ink"}`}>
                {exposedYears} <span className="text-base text-qs-muted">years</span>
              </p>
            </div>
            {exposedYears > 0 ? <ShieldX className="h-10 w-10 text-rose-300" aria-hidden /> : <ShieldCheck className="h-10 w-10 text-qs-teal-ink" aria-hidden />}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pqc}
            onClick={() => setPqc((v) => !v)}
            className="mt-4 flex w-full items-center justify-between rounded-lg border border-qs-line px-3 py-2 text-left text-sm hover:border-qs-teal/50"
          >
            <span>
              Key exchange: <span className="font-mono">{pqc ? "ML-KEM-768" : "RSA-2048 / ECDH"}</span>
            </span>
            <span className={`relative h-5 w-9 rounded-full transition-colors ${pqc ? "bg-qs-teal" : "bg-slate-600"}`}>
              <motion.span
                className="absolute top-0.5 h-4 w-4 rounded-full bg-white"
                animate={{ left: pqc ? 18 : 2 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
              />
            </span>
          </button>
        </div>

        <div className={`rounded-xl border p-4 ${late ? "border-rose-400/50 bg-rose-500/10" : "border-qs-teal/40 bg-qs-teal-soft"}`}>
          <p className="hud-label">Migration urgency (Mosca)</p>
          <p className={`mt-1 text-lg font-semibold ${late ? "text-rose-200" : "text-qs-teal-ink"}`}>
            {late ? `Already late by ${thisYear - startBy} year${thisYear - startBy === 1 ? "" : "s"}` : `Start migrating by ${startBy}`}
          </p>
          <p className="mt-1 font-mono text-xs text-qs-muted-strong">
            X {shelfLife} + Y {migration} = {shelfLife + migration} yrs vs Z = {qDay - thisYear} yrs to Q-Day
          </p>
          <p className="mt-2 text-xs text-qs-muted-strong">
            {late
              ? "Data sent today would still need to be secret when this hypothetical quantum computer arrives. Prioritise hybrid ML-KEM key exchange now."
              : "Data sent today expires before this hypothetical quantum computer arrives, as long as migration starts in time."}
          </p>
        </div>
      </div>
    </div>
  );
}

function Marker({ year, label, icon, tone, below }: { year: number; label: string; icon: React.ReactNode; tone: "cyan" | "violet" | "zinc"; below?: boolean }) {
  const color = tone === "cyan" ? "text-qs-primary" : tone === "violet" ? "text-qs-lavender-ink" : "text-qs-ink";
  return (
    <motion.div
      className={`absolute flex -translate-x-1/2 flex-col items-center ${below ? "top-9" : "-top-4"}`}
      animate={{ left: `${pct(year)}%` }}
      transition={{ type: "spring", stiffness: 140, damping: 22 }}
    >
      {below ? <span className="h-3 w-px bg-qs-lavender/60" /> : null}
      <span className={`flex items-center gap-1 whitespace-nowrap font-mono text-[10px] ${color}`}>
        {icon}
        <span className="hidden sm:inline">{label}</span>
        <span className="sm:hidden">{year}</span>
      </span>
      {!below ? <span className="h-3 w-px bg-slate-500" /> : null}
    </motion.div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  onChange,
  suffix,
  accent = "cyan",
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  suffix: string;
  accent?: "cyan" | "violet";
}) {
  const id = useId();
  return (
    <div className="rounded-xl border border-qs-line bg-qs-surface-2 p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs text-qs-muted-strong">
          {label}
        </label>
        <span className={`font-mono text-sm ${accent === "violet" ? "text-qs-lavender-ink" : "text-qs-primary"}`}>
          {value}
          {suffix}
        </span>
      </div>
      <input id={id} type="range" className="qs-range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
