"use client";

import { LabPipeline, type PipelineState } from "@/components/pqc/LabPipeline";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  LockKeyhole,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Landmark,
  Unlock,
  XCircle,
} from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import {
  ApiError,
  pqcDecapsulate,
  pqcEncapsulate,
  pqcKeygen,
  type DecapsulateResponse,
  type EncapsulateResponse,
  type KeyExchangeComparison,
  type KeygenResponse,
  type StepLatency,
} from "@/lib/api";
import { communityEnabled, fetchLabStats, recordLabRun, type LabOutcome, type LabStats } from "@/lib/community";

type Delivery = "normal" | "tamper" | "wrong-key";
type Busy = null | "keygen" | "encaps" | "decaps";

const DELIVERY_OPTIONS: { id: Delivery; label: string; hint: string }[] = [
  { id: "normal", label: "Normal delivery", hint: "The message arrives untouched." },
  { id: "tamper", label: "Attacker flips one bit", hint: "Someone on the network alters the encrypted message." },
  { id: "wrong-key", label: "Impostor's key", hint: "Someone else tries to open it with their own private key." },
];

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");

function flipFirstBit(b64: string): string {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  bytes[0] = (bytes[0] ?? 0) ^ 0x01;
  return btoa(String.fromCharCode(...bytes));
}

export function PqcLab() {
  const [keys, setKeys] = useState<KeygenResponse | null>(null);
  const [message, setMessage] = useState("Pay ₹2,500 to Asha · UPI ref 4721");
  const [enc, setEnc] = useState<EncapsulateResponse | null>(null);
  const [delivery, setDelivery] = useState<Delivery>("normal");
  const [dec, setDec] = useState<DecapsulateResponse | null>(null);
  const [rejected, setRejected] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<{ step: Busy; text: string } | null>(null);
  const [labStats, setLabStats] = useState<LabStats | null>(null);

  useEffect(() => {
    if (!communityEnabled()) return;
    fetchLabStats().then(setLabStats).catch(() => setLabStats(null));
  }, []);

  /** Store this run's anonymous timings, then refresh the community stats. Never blocks the lab. */
  const shareRun = (outcome: LabOutcome, decapsulateMs: number) => {
    if (!communityEnabled() || !keys || !enc) return;
    const ms = (items: StepLatency[], step: string) => items.find((s) => s.step === step)?.ms ?? 0;
    recordLabRun({
      outcome,
      kem_backend: keys.kem_backend,
      public_key_bytes: keys.public_key_bytes,
      ciphertext_bytes: enc.kem_ciphertext_bytes,
      keygen_ms: ms(keys.latency, "alice_keygen"),
      encapsulate_ms: ms(enc.latency, "bob_encapsulate"),
      decapsulate_ms: decapsulateMs,
    })
      .then(fetchLabStats)
      .then(setLabStats)
      .catch(() => undefined); // community stats are a bonus; the lab result already stands
  };

  const resetFrom = (step: "keys" | "enc" | "dec") => {
    if (step === "keys") setEnc(null);
    if (step === "keys" || step === "enc") {
      setDec(null);
      setRejected(null);
    }
    if (step === "dec") {
      setDec(null);
      setRejected(null);
    }
    setError(null);
  };

  const generate = async () => {
    setBusy("keygen");
    resetFrom("keys");
    try {
      setKeys(await pqcKeygen());
    } catch (err) {
      setError({ step: "keygen", text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const encrypt = async () => {
    if (!keys) return;
    setBusy("encaps");
    resetFrom("enc");
    try {
      setEnc(await pqcEncapsulate(keys.public_key_b64, message));
    } catch (err) {
      setError({ step: "encaps", text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const decrypt = async () => {
    if (!keys || !enc) return;
    setBusy("decaps");
    resetFrom("dec");
    try {
      const privateKey = delivery === "wrong-key" ? (await pqcKeygen()).decapsulation_key_b64 : keys.decapsulation_key_b64;
      const result = await pqcDecapsulate({
        decapsulation_key_b64: privateKey,
        kem_ciphertext_b64: enc.kem_ciphertext_b64,
        nonce_b64: enc.nonce_b64,
        aead_ciphertext_b64: delivery === "tamper" ? flipFirstBit(enc.aead_ciphertext_b64) : enc.aead_ciphertext_b64,
        tag_b64: enc.tag_b64,
        aad: enc.aad,
      });
      setDec(result);
      shareRun("verified", result.latency.find((s) => s.step === "alice_decapsulate")?.ms ?? 0);
    } catch (err) {
      // A 400 here is the security feature working: the server refused a tampered or mis-keyed message.
      if (err instanceof ApiError && err.status === 400) {
        setRejected(err.message);
        shareRun(delivery === "tamper" ? "tamper_rejected" : "wrong_key_rejected", 0);
      }
      else setError({ step: "decaps", text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const resetAll = () => {
    setKeys(null);
    resetFrom("keys");
    setDelivery("normal");
  };

  const pipeline: PipelineState = rejected ? "rejected" : dec ? "verified" : enc ? "sealed" : keys ? "keys" : "idle";

  return (
    <div className="space-y-6">
      <LabPipeline state={pipeline} busy={busy !== null} />
      <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Step 1 */}
        <StepCard
          n={1}
          who="Alice"
          role="your bank"
          Icon={Landmark}
          title="Create a key pair"
          blurb="Alice makes a public key (like an open padlock anyone can use) and keeps a private key to herself."
          done={!!keys}
        >
          <ActionButton onClick={generate} busy={busy === "keygen"} disabled={busy !== null} Icon={KeyRound}>
            {keys ? "Make new keys" : "Generate keys"}
          </ActionButton>
          <StepError show={error?.step === "keygen"} text={error?.text} />
          <AnimatePresence>
            {keys ? (
              <Result key={keys.public_key_sha256}>
                <Stat label="Public key" value={`${keys.public_key_bytes.toLocaleString()} bytes`} />
                <Stat label="Private key (seed)" value={`${keys.decapsulation_key_bytes} bytes`} note="never shared" />
                <Latency items={keys.latency} />
                <RawValue label="Public key" value={keys.public_key_b64} />
              </Result>
            ) : null}
          </AnimatePresence>
        </StepCard>

        <FlowArrow active={!!keys} label="public key" />

        {/* Step 2 */}
        <StepCard
          n={2}
          who="Bob"
          role="your phone"
          Icon={Smartphone}
          title="Lock a message"
          blurb="Bob uses Alice's public key to create a shared secret (ML-KEM), then encrypts his message with it (AES-256)."
          done={!!enc}
          disabled={!keys}
        >
          <label htmlFor="pqc-message" className="text-xs text-qs-muted">
            Bob&apos;s message
          </label>
          <textarea
            id="pqc-message"
            value={message}
            maxLength={500}
            rows={2}
            onChange={(e) => {
              setMessage(e.target.value);
              if (enc) resetFrom("enc");
            }}
            disabled={!keys || busy !== null}
            className="mt-1 w-full resize-none rounded-lg border border-qs-line bg-qs-surface-2 px-3 py-2 text-sm text-qs-ink disabled:opacity-50"
          />
          <ActionButton
            onClick={encrypt}
            busy={busy === "encaps"}
            disabled={!keys || busy !== null || message.trim() === ""}
            Icon={LockKeyhole}
          >
            Encrypt &amp; send
          </ActionButton>
          <StepError show={error?.step === "encaps"} text={error?.text} />
          <AnimatePresence>
            {enc ? (
              <Result key={enc.kem_ciphertext_b64.slice(0, 16)}>
                <Stat label="Key capsule (ML-KEM)" value={`${enc.kem_ciphertext_bytes.toLocaleString()} bytes`} />
                <Stat label="Shared secret" value={enc.shared_secret_snippet} mono note="first 4 bytes" />
                <Stat label="Encrypted message" value={`${atob(enc.aead_ciphertext_b64).length} bytes + 16-byte seal`} />
                <Latency items={enc.latency} />
                <RawValue label="Encrypted message" value={enc.aead_ciphertext_b64} />
              </Result>
            ) : null}
          </AnimatePresence>
        </StepCard>

        <FlowArrow active={!!enc} label="capsule + message" />

        {/* Step 3 */}
        <StepCard
          n={3}
          who="Alice"
          role="your bank"
          Icon={Landmark}
          title="Unlock & verify"
          blurb="Alice opens the capsule with her private key, gets the same secret, and decrypts. Any change is detected."
          done={!!dec}
          disabled={!enc}
        >
          <fieldset disabled={!enc || busy !== null} className="space-y-1.5 disabled:opacity-50">
            <legend className="mb-1 text-xs text-qs-muted">How does the message arrive?</legend>
            {DELIVERY_OPTIONS.map((o) => (
              <label
                key={o.id}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                  delivery === o.id ? "border-qs-primary/50 bg-qs-primary-soft" : "border-qs-line hover:border-qs-line"
                }`}
              >
                <input
                  type="radio"
                  name="delivery"
                  value={o.id}
                  checked={delivery === o.id}
                  onChange={() => {
                    setDelivery(o.id);
                    resetFrom("dec");
                  }}
                  className="mt-1 accent-qs-primary"
                />
                <span>
                  <span className="block text-qs-ink">{o.label}</span>
                  <span className={`block text-xs ${delivery === o.id ? "text-qs-muted-strong" : "text-qs-muted"}`}>{o.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <ActionButton onClick={decrypt} busy={busy === "decaps"} disabled={!enc || busy !== null} Icon={Unlock}>
            Decrypt
          </ActionButton>
          <StepError show={error?.step === "decaps"} text={error?.text} />
          <AnimatePresence mode="wait">
            {dec && enc ? (
              <Result key="ok">
                <p className="flex items-center gap-2 text-sm font-semibold text-qs-teal-ink">
                  <CheckCircle2 className="h-4 w-4" /> Message verified &amp; decrypted
                </p>
                <p className="rounded-lg bg-qs-surface-2 px-3 py-2 text-sm text-qs-ink ring-1 ring-qs-teal/30">“{dec.plaintext}”</p>
                <Stat
                  label="Alice's secret"
                  value={dec.shared_secret_snippet}
                  mono
                  note={dec.shared_secret_snippet === enc.shared_secret_snippet ? "matches Bob's ✓" : "differs from Bob's"}
                />
                <Latency items={dec.latency} />
              </Result>
            ) : rejected ? (
              <Result key="rejected">
                <p className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                  <ShieldAlert className="h-4 w-4" /> Rejected. Attack detected.
                </p>
                <p className="text-sm text-qs-ink">
                  {delivery === "tamper"
                    ? "A single flipped bit broke the AES-GCM seal, so Alice refuses the message instead of reading altered data."
                    : "The impostor's key produced a different secret, so the seal doesn't match and nothing is revealed."}
                </p>
                <p className="text-xs text-qs-muted">{rejected}</p>
              </Result>
            ) : null}
          </AnimatePresence>
        </StepCard>
      </div>

      {keys ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={resetAll}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-qs-line px-3 py-1.5 text-xs text-qs-ink hover:border-qs-line disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Start over
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Old vs new key exchange" path="~/quantumshield/pqc --compare">
          {keys ? (
            <Comparison data={enc?.comparison ?? keys.comparison} />
          ) : (
            <p className="text-sm text-qs-muted">Generate keys in step 1 to compare today&apos;s ECDH with ML-KEM on this server.</p>
          )}
        </Panel>
        <Panel title="What just happened?" path="~/quantumshield/pqc --explain">
          <ul className="space-y-3 text-sm text-qs-ink">
            <li>
              <b className="text-qs-ink">ML-KEM-768</b> (NIST FIPS 203) replaces RSA/ECDH key exchange. It relies on
              lattice maths, which Shor&apos;s algorithm cannot break.
            </li>
            <li>
              <b className="text-qs-ink">AES-256-GCM</b> encrypts the actual message and adds a seal that detects
              any change.
            </li>
            <li>
              The cost is size: the capsule is about <b className="text-qs-ink">1 KB</b> instead of 65 bytes, a small
              price for staying safe after quantum computers arrive.
            </li>
            {labStats && labStats.runs > 0 ? (
              <li className="rounded-lg bg-qs-surface-2 p-3 text-xs text-qs-muted ring-1 ring-qs-primary/30">
                <b className="text-qs-primary">Community:</b> {labStats.runs.toLocaleString("en-IN")} lab{" "}
                {labStats.runs === 1 ? "run" : "runs"} so far, {labStats.attacks_rejected.toLocaleString("en-IN")}{" "}
                {labStats.attacks_rejected === 1 ? "attack" : "attacks"} caught. Average ML-KEM times: key generation{" "}
                {Number(labStats.avg_keygen_ms).toFixed(1)} ms, encapsulation {Number(labStats.avg_encapsulate_ms).toFixed(1)} ms,
                decapsulation {Number(labStats.avg_decapsulate_ms).toFixed(1)} ms.
                <span className="mt-1 block text-qs-muted">Only anonymous timings and the outcome are saved, never your message or keys.</span>
              </li>
            ) : null}
            {keys ? <li className="text-xs text-qs-muted">Engine: {keys.kem_backend}. {keys.warning}</li> : null}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function StepCard({
  n,
  who,
  role,
  Icon,
  title,
  blurb,
  done,
  disabled,
  children,
}: {
  n: number;
  who: string;
  role: string;
  Icon: typeof Landmark;
  title: string;
  blurb: string;
  done: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={`pqc-step-${n}`}
      className={`flex flex-col gap-3 rounded-2xl border p-5 transition-colors ${
        done ? "border-qs-teal/50 bg-qs-surface" : disabled ? "border-qs-line bg-qs-bg" : "border-qs-primary/30 bg-qs-bg"
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-mono text-sm font-semibold ${
            done ? "bg-qs-teal text-qs-on-primary" : disabled ? "bg-qs-line text-qs-muted" : "bg-qs-primary text-qs-on-primary"
          }`}
        >
          {done ? <CheckCircle2 className="h-5 w-5" /> : n}
        </span>
        <div className="min-w-0">
          <h2 id={`pqc-step-${n}`} className="font-semibold text-qs-ink">
            {title}
          </h2>
          <p className="flex items-center gap-1 text-xs text-qs-muted">
            <Icon className="h-3.5 w-3.5" aria-hidden /> {who} · {role}
          </p>
        </div>
      </div>
      <p className="text-sm text-qs-muted">{blurb}</p>
      {children}
    </section>
  );
}

function FlowArrow({ active, label }: { active: boolean; label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 lg:flex-col" aria-hidden>
      <ArrowRight className={`h-5 w-5 rotate-90 transition-colors lg:rotate-0 ${active ? "text-qs-primary" : "text-qs-muted"}`} />
      <span className={`text-[10px] font-semibold uppercase tracking-[0.12em] lg:[writing-mode:vertical-rl] ${active ? "text-qs-primary" : "text-qs-muted"}`}>
        {label}
      </span>
    </div>
  );
}

function ActionButton({
  onClick,
  busy,
  disabled,
  Icon,
  children,
}: {
  onClick: () => void;
  busy: boolean;
  disabled: boolean;
  Icon: typeof KeyRound;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-qs-primary px-4 py-2.5 text-sm font-semibold text-qs-on-primary transition-colors hover:bg-qs-primary-hover disabled:cursor-not-allowed disabled:bg-qs-line disabled:text-qs-muted"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}

function Result({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="space-y-2 rounded-xl border border-qs-line bg-qs-surface-2 p-3"
    >
      {children}
    </motion.div>
  );
}

function Stat({ label, value, note, mono }: { label: string; value: string; note?: string; mono?: boolean }) {
  return (
    <p className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-qs-muted">{label}</span>
      <span className="text-right">
        <span className={`text-qs-ink ${mono ? "font-mono" : ""}`}>{value}</span>
        {note ? <span className="block text-[11px] text-qs-muted">{note}</span> : null}
      </span>
    </p>
  );
}

const STEP_NAMES: Record<string, string> = {
  alice_keygen: "key generation",
  bob_encapsulate: "ML-KEM encapsulate",
  bob_hkdf_sha256: "key derivation",
  bob_aes256gcm_encrypt: "AES-256 encrypt",
  alice_load_decapsulation_key: "load private key",
  alice_decapsulate: "ML-KEM decapsulate",
  alice_hkdf_sha256: "key derivation",
  alice_aes256gcm_decrypt_verify: "AES-256 decrypt + verify",
};

function Latency({ items }: { items: StepLatency[] }) {
  return (
    <ul className="space-y-0.5 border-t border-qs-line pt-2 font-mono text-[11px] text-qs-muted">
      {items.map((s) => (
        <li key={s.step} className="flex justify-between">
          <span>{STEP_NAMES[s.step] ?? s.step}</span>
          <span className="text-qs-ink">{s.ms.toFixed(2)} ms</span>
        </li>
      ))}
    </ul>
  );
}

function RawValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <details className="group text-xs">
      <summary className="cursor-pointer text-qs-muted hover:text-qs-ink">Show raw {label.toLowerCase()} (base64)</summary>
      <div className="mt-2 rounded-lg bg-qs-bg p-2">
        <p className="max-h-24 overflow-y-auto break-all font-mono text-[10px] text-qs-muted">{value}</p>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            } catch {
              setCopied(false);
            }
          }}
          className="mt-2 inline-flex items-center gap-1 text-qs-primary hover:text-qs-primary"
        >
          <Copy className="h-3 w-3" /> {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </details>
  );
}

function StepError({ show, text }: { show: boolean; text?: string }) {
  if (!show || !text) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-300 ring-1 ring-rose-400/30">
      <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {text}
    </p>
  );
}

function Comparison({ data }: { data: KeyExchangeComparison }) {
  const rows = [
    { label: "Public key", classical: data.classical.public_key_bytes, pq: data.post_quantum.public_key_bytes },
    { label: "Ciphertext / capsule", classical: data.classical.ciphertext_bytes, pq: data.post_quantum.ciphertext_bytes },
    { label: "Shared secret", classical: data.classical.shared_secret_bytes, pq: data.post_quantum.shared_secret_bytes },
  ];
  const max = Math.max(...rows.map((r) => Math.max(r.classical, r.pq)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 text-qs-ink">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> {data.classical.scheme} (quantum-breakable)
        </span>
        <span className="inline-flex items-center gap-1.5 text-qs-ink">
          <span className="h-2.5 w-2.5 rounded-sm bg-qs-teal" /> {data.post_quantum.scheme} (quantum-safe)
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.label}>
          <p className="mb-1 text-xs text-qs-muted">{r.label}</p>
          {[
            { v: r.classical, c: "bg-rose-500" },
            { v: r.pq, c: "bg-qs-teal" },
          ].map((b, i) => (
            <div key={i} className="mb-1 flex items-center gap-2">
              <div className="h-3 flex-1 overflow-hidden rounded-full bg-qs-line">
                <motion.div
                  className={`h-full rounded-full ${b.c}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max((b.v / max) * 100, 1)}%` }}
                  transition={{ duration: 0.7 }}
                />
              </div>
              <span className="w-20 text-right font-mono text-xs text-qs-ink">{b.v.toLocaleString()} B</span>
            </div>
          ))}
        </div>
      ))}
      <p className="text-sm text-qs-muted">{data.summary}</p>
    </div>
  );
}
