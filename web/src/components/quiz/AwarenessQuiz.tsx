"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Copy,
  Download,
  Lightbulb,
  RotateCcw,
  Share2,
  XCircle,
} from "lucide-react";
import { Panel, SectionLabel } from "@/components/ui/Panel";
import { CommunityQuizStats } from "@/components/community/CommunityQuizStats";
import { QUIZ, TOPIC_MODULE, tierFor } from "@/lib/quiz";
import Link from "next/link";
import {
  MAX_HOLDER_LENGTH,
  badgeFileName,
  canvasToBlob,
  makeCredentialId,
  renderBadge,
  sanitizeHolder,
  shareText,
  type BadgeData,
} from "@/lib/badge";

type Answers = Record<string, string>;

const TIER_TEXT: Record<string, string> = {
  emerald: "text-qs-teal-ink",
  cyan: "text-qs-primary",
  amber: "text-amber-300",
  zinc: "text-qs-ink",
};

export function AwarenessQuiz() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [credentialId, setCredentialId] = useState<string | null>(null);
  const finished = step >= QUIZ.length;
  const score = QUIZ.filter((q) => answers[q.id] === q.correct).length;

  const select = useCallback(
    (questionId: string, optionId: string) => {
      setAnswers((prev) => (prev[questionId] ? prev : { ...prev, [questionId]: optionId }));
    },
    [],
  );

  // Advance only from the card that asked: a second click on an exiting card's
  // button (during its exit animation) must not skip the following question.
  const next = useCallback((fromIndex: number) => {
    setStep((s) => {
      if (s !== fromIndex) return s;
      const nextStep = Math.min(s + 1, QUIZ.length);
      if (nextStep === QUIZ.length) setCredentialId((id) => id ?? makeCredentialId());
      return nextStep;
    });
  }, []);

  const restart = () => {
    setAnswers({});
    setCredentialId(null);
    setStep(0);
  };

  return (
    <Panel
      title="Awareness quiz"
      path="~/quantumshield/quiz --interactive"
      actions={
        <span className="font-mono text-[11px] text-qs-muted">
          {finished ? "complete" : `${step + 1}/${QUIZ.length}`}
        </span>
      }
    >
      <SectionLabel>Test your digital safety & quantum readiness</SectionLabel>

      {/* Progress */}
      <ol className="mb-6 grid grid-cols-5 gap-2" aria-label="Quiz progress">
        {QUIZ.map((q, i) => {
          const answer = answers[q.id];
          const state = answer ? (answer === q.correct ? "right" : "wrong") : i === step ? "current" : "todo";
          return (
            <li key={q.id}>
              <span
                className={`block h-1.5 rounded-full transition-colors ${
                  state === "right"
                    ? "bg-qs-teal"
                    : state === "wrong"
                      ? "bg-rose-500"
                      : state === "current"
                        ? "bg-qs-primary"
                        : "bg-qs-line"
                }`}
              />
              <span className="mt-1.5 hidden truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-qs-muted md:block">
                {q.topic}
              </span>
              <span className="sr-only">
                Question {i + 1}: {q.topic}, {state === "todo" ? "not answered" : state === "current" ? "current" : state === "right" ? "correct" : "incorrect"}
              </span>
            </li>
          );
        })}
      </ol>

      <AnimatePresence mode="wait">
        {finished ? (
          <motion.div
            key="summary"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
          >
            <QuizSummary answers={answers} score={score} credentialId={credentialId ?? "QS-PENDING"} onRestart={restart} />
          </motion.div>
        ) : (
          <motion.div
            key={QUIZ[step]?.id}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <QuestionCard index={step} answers={answers} onSelect={select} onNext={next} />
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}

function QuestionCard({
  index,
  answers,
  onSelect,
  onNext,
}: {
  index: number;
  answers: Answers;
  onSelect: (questionId: string, optionId: string) => void;
  onNext: (fromIndex: number) => void;
}) {
  const question = QUIZ[index];
  const nextRef = useRef<HTMLButtonElement>(null);
  const picked = question ? answers[question.id] : undefined;

  // Number keys pick an option; Enter advances once answered.
  useEffect(() => {
    if (!question) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const n = Number(e.key);
      if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts (Ctrl+1 = first tab) alone
      if (!picked && n >= 1 && n <= question.options.length) {
        const option = question.options[n - 1];
        if (option) onSelect(question.id, option.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [question, picked, onSelect]);

  useEffect(() => {
    if (picked) nextRef.current?.focus({ preventScroll: true });
  }, [picked]);

  if (!question) return null;
  const isCorrect = picked === question.correct;
  const misconception = picked && !isCorrect ? question.misconceptions[picked] : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-qs-primary">
          Q{index + 1} · {question.topic}
        </p>
        {question.scenario ? (
          <p className="mt-3 rounded-lg border-l-2 border-amber-400/50 bg-amber-400/10 px-3 py-2 text-sm text-qs-ink">
            {question.scenario}
          </p>
        ) : null}
        <h3 className="mt-3 text-lg font-semibold leading-snug text-qs-ink sm:text-xl">{question.prompt}</h3>

        <div role="radiogroup" aria-label={question.prompt} className="mt-5 space-y-2.5">
          {question.options.map((opt, i) => {
            const chosen = picked === opt.id;
            const reveal = Boolean(picked);
            const correct = opt.id === question.correct;
            const tone = !reveal
              ? "border-qs-line bg-qs-surface-2 hover:border-qs-primary/50 hover:bg-qs-primary-soft"
              : correct
                ? "border-qs-teal/50 bg-qs-teal-soft"
                : chosen
                  ? "border-rose-400/50 bg-rose-500/10"
                  : "border-qs-line bg-qs-surface-2 opacity-60";
            return (
              <motion.button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={reveal}
                onClick={() => onSelect(question.id, opt.id)}
                whileTap={reveal ? undefined : { scale: 0.985 }}
                animate={chosen && !correct ? { x: [0, -6, 6, -3, 3, 0] } : { x: 0 }}
                transition={{ duration: 0.35 }}
                className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors disabled:cursor-default ${tone}`}
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded font-mono text-[11px] text-qs-muted ring-1 ring-qs-line">
                  {i + 1}
                </span>
                <span className="flex-1 text-qs-ink">{opt.text}</span>
                {reveal && correct ? <CheckCircle2 className="h-5 w-5 shrink-0 text-qs-teal-ink" aria-label="Correct answer" /> : null}
                {reveal && chosen && !correct ? <XCircle className="h-5 w-5 shrink-0 text-rose-300" aria-label="Your answer" /> : null}
              </motion.button>
            );
          })}
        </div>
        {!picked ? <p className="mt-3 font-mono text-[11px] text-qs-muted">tip: press 1–4 to answer</p> : null}
      </div>

      <div className="lg:pt-8">
        <AnimatePresence mode="wait">
          {picked ? (
            <motion.div
              key="feedback"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              className={`rounded-xl border p-5 ${isCorrect ? "border-qs-teal/30 bg-qs-teal-soft" : "border-rose-400/30 bg-rose-500/10"}`}
              role="status"
              aria-live="polite"
            >
              <p className={`flex items-center gap-2 font-mono text-sm font-semibold ${isCorrect ? "text-qs-teal-ink" : "text-rose-300"}`}>
                {isCorrect ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                {isCorrect ? "Correct" : "Not quite"}
              </p>
              {misconception ? <p className="mt-3 text-sm text-rose-300">{misconception}</p> : null}
              <p className="mt-3 text-sm leading-relaxed text-qs-ink">{question.explanation}</p>
              <p className="mt-4 flex gap-2 rounded-lg bg-qs-surface-2 p-3 text-sm text-qs-ink">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-qs-primary" aria-hidden />
                {question.takeaway}
              </p>
              <button
                ref={nextRef}
                type="button"
                onClick={() => onNext(index)}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-qs-primary px-4 py-2 text-sm font-semibold text-qs-on-primary transition-colors hover:bg-qs-primary-hover"
              >
                {index === QUIZ.length - 1 ? "See my badge" : "Next question"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="waiting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="hidden h-full min-h-[12rem] items-center justify-center rounded-xl border border-dashed border-qs-line p-6 text-center font-mono text-xs text-qs-muted lg:flex"
            >
              awaiting input<span className="ml-1 animate-blink text-qs-primary">▌</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function readFontFamilies(): { sans?: string; mono?: string } {
  const styles = getComputedStyle(document.documentElement);
  return {
    sans: styles.getPropertyValue("--font-sans").trim() || undefined,
    mono: styles.getPropertyValue("--font-mono").trim() || undefined,
  };
}

function QuizSummary({
  answers,
  score,
  credentialId,
  onRestart,
}: {
  answers: Answers;
  score: number;
  credentialId: string;
  onRestart: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [holderInput, setHolderInput] = useState("");
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [issuedOn] = useState(() => new Date());
  const tier = tierFor(score);
  const holder = sanitizeHolder(holderInput);
  const results = useMemo(() => QUIZ.map((q) => answers[q.id] === q.correct), [answers]);

  const badge: BadgeData = useMemo(
    () => ({
      holder,
      score,
      total: QUIZ.length,
      tier,
      topics: QUIZ.map((q) => ({ topic: q.topic, correct: answers[q.id] === q.correct })),
      issuedOn,
      credentialId,
    }),
    [holder, score, tier, answers, issuedOn, credentialId],
  );

  useEffect(() => {
    let cancelled = false;
    const draw = async () => {
      await document.fonts?.ready;
      if (cancelled || !canvasRef.current) return;
      try {
        renderBadge(canvasRef.current, badge, readFontFamilies());
      } catch {
        setStatus({ tone: "error", text: "Your browser couldn't draw the badge preview." });
      }
    };
    void draw();
    return () => {
      cancelled = true;
    };
  }, [badge]);

  const flash = (tone: "ok" | "error", text: string) => {
    setStatus({ tone, text });
    window.setTimeout(() => setStatus((s) => (s?.text === text ? null : s)), 3500);
  };

  const download = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = badgeFileName(badge);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      flash("ok", "Badge downloaded.");
    } catch {
      flash("error", "Download failed. Try a different browser.");
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText(badge)} ${window.location.href}`);
      flash("ok", "Share text copied to clipboard.");
    } catch {
      flash("error", "Clipboard access was blocked.");
    }
  };

  const share = async () => {
    const text = shareText(badge);
    try {
      if (canvasRef.current && typeof navigator.canShare === "function") {
        const blob = await canvasToBlob(canvasRef.current);
        const file = new File([blob], badgeFileName(badge), { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: "QuantumShield Readiness Badge", text, files: [file] });
          return;
        }
      }
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "QuantumShield Readiness Badge", text, url: window.location.href });
        return;
      }
      await copyText();
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return; // user closed the share sheet
      await copyText();
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div>
        <div className="flex items-center gap-3">
          <Award className={`h-10 w-10 ${TIER_TEXT[tier.accent]}`} aria-hidden />
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-qs-muted">Your result</p>
            <p className={`text-2xl font-semibold ${TIER_TEXT[tier.accent]}`}>{tier.name}</p>
          </div>
        </div>
        <p className="mt-2 text-sm text-qs-muted">
          {score} of {QUIZ.length} correct. {tier.tagline}
        </p>

        <QuizBreakdown answers={answers} />

        <CommunityQuizStats attemptId={credentialId} score={score} results={results} tier={tier.name} />
      </div>

      <div>
        <label htmlFor="badge-holder" className="text-xs font-semibold uppercase tracking-[0.12em] text-qs-muted">
          Name on badge
        </label>
        <input
          id="badge-holder"
          type="text"
          value={holderInput}
          maxLength={MAX_HOLDER_LENGTH}
          onChange={(e) => setHolderInput(e.target.value)}
          placeholder="e.g. Priya Sharma, SOC Analyst"
          autoComplete="name"
          className="mt-2 w-full rounded-lg border border-qs-line bg-qs-surface-2 px-3 py-2 text-sm text-qs-ink placeholder:text-qs-muted focus:border-qs-primary/50"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, duration: 0.4 }}
          className="mt-4 overflow-hidden rounded-xl ring-1 ring-qs-line"
        >
          <canvas
            ref={canvasRef}
            width={1200}
            height={630}
            className="block h-auto w-full"
            role="img"
            aria-label={`Badge: ${tier.name}, ${score} of ${QUIZ.length}${holder ? `, awarded to ${holder}` : ""}`}
          />
        </motion.div>

        <div className="mt-4 flex flex-wrap gap-2">
          <ActionButton onClick={download} primary>
            <Download className="h-4 w-4" /> Download PNG
          </ActionButton>
          <ActionButton onClick={share}>
            <Share2 className="h-4 w-4" /> Share
          </ActionButton>
          <ActionButton onClick={copyText}>
            <Copy className="h-4 w-4" /> Copy text
          </ActionButton>
          <ActionButton onClick={onRestart}>
            <RotateCcw className="h-4 w-4" /> Retake
          </ActionButton>
        </div>
        <AnimatePresence>
          {status ? (
            <motion.p
              key={status.text}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="status"
              className={`mt-3 font-mono text-xs ${status.tone === "ok" ? "text-qs-teal-ink" : "text-rose-300"}`}
            >
              {status.text}
            </motion.p>
          ) : null}
        </AnimatePresence>
        <p className="mt-3 text-xs text-qs-muted">
          Your badge and your name stay in your browser. Only your anonymous score is shared for community stats.
        </p>
      </div>
    </div>
  );
}

function ActionButton({
  onClick,
  primary,
  children,
}: {
  onClick: () => void;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
        primary
          ? "bg-qs-primary text-qs-on-primary shadow-btn-primary hover:bg-qs-primary-hover"
          : "border border-qs-line text-qs-ink hover:border-qs-primary/50 hover:text-qs-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** Strengths and gaps by topic, with one personalised next step. */
function QuizBreakdown({ answers }: { answers: Answers }) {
  const strengths = QUIZ.filter((q) => answers[q.id] === q.correct);
  const gaps = QUIZ.filter((q) => answers[q.id] !== q.correct);
  const firstGap = gaps.find((q) => TOPIC_MODULE[q.id]);
  const next = firstGap
    ? TOPIC_MODULE[firstGap.id]!
    : { href: "/dashboard", label: "Assess a sample cryptographic inventory" };
  return (
    <div className="mt-5 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-qs-teal/30 bg-qs-teal-soft/50 p-3">
          <p className="hud-label text-qs-teal-ink">Strengths ({strengths.length})</p>
          <ul className="mt-2 space-y-1.5">
            {strengths.length ? (
              strengths.map((q) => (
                <li key={q.id} className="flex items-start gap-2 text-sm text-qs-ink">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-qs-teal" aria-label="Correct" />
                  {q.topic}
                </li>
              ))
            ) : (
              <li className="text-sm text-qs-muted-strong">None yet: every expert started here.</li>
            )}
          </ul>
        </div>
        <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3">
          <p className="hud-label text-rose-300">To revisit ({gaps.length})</p>
          <ul className="mt-2 space-y-2">
            {gaps.length ? (
              gaps.map((q) => (
                <li key={q.id} className="text-sm text-qs-ink">
                  <span className="flex items-start gap-2">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-label="Incorrect" />
                    {q.topic}
                  </span>
                  <span className="mt-0.5 block pl-6 text-xs text-qs-muted-strong">{q.takeaway}</span>
                </li>
              ))
            ) : (
              <li className="text-sm text-qs-muted-strong">No gaps: all five topics answered correctly.</li>
            )}
          </ul>
        </div>
      </div>
      <Link
        href={next.href}
        className="flex items-center justify-between gap-3 rounded-xl border border-qs-primary/40 bg-qs-primary-soft px-4 py-3 text-sm transition-colors hover:border-qs-primary"
      >
        <span>
          <span className="hud-label block text-qs-primary">Recommended for you</span>
          <span className="mt-0.5 block font-semibold text-qs-ink">{next.label}</span>
        </span>
        <span aria-hidden className="text-qs-primary">→</span>
      </Link>
      <p className="text-xs text-qs-muted">
        Your level reflects these five answers only. It is a learning aid, not a professional certification.
      </p>
    </div>
  );
}

