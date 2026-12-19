"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Globe2, Loader2 } from "lucide-react";
import { communityEnabled, fetchQuizStats, recordQuizAttempt, type QuizStats } from "@/lib/community";
import { QUIZ } from "@/lib/quiz";

// Module-level so React StrictMode's double-mount (and re-renders) never record one attempt twice.
// Keeping the in-flight promise (not just a flag) lets a second mount wait for the save to finish
// before reading stats, so the reader's own attempt is always included.
const recordings = new Map<string, Promise<void>>();

interface Props {
  /** Unique per completed attempt; makes recording idempotent. */
  attemptId: string;
  score: number;
  results: boolean[];
  tier: string;
}

export function CommunityQuizStats({ attemptId, score, results, tier }: Props) {
  const [stats, setStats] = useState<QuizStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Primitive dependency: a new-but-equal array must not re-run the effect (and re-fetch) every render.
  const resultsKey = results.map((r) => (r ? "1" : "0")).join("");

  useEffect(() => {
    if (!communityEnabled()) return;
    let cancelled = false;
    (async () => {
      try {
        let saving = recordings.get(attemptId);
        if (!saving) {
          saving = recordQuizAttempt({ score, results: [...resultsKey].map((c) => c === "1"), tier });
          recordings.set(attemptId, saving);
        }
        await saving;
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not record your result.");
      }
      // Load stats even if recording failed (e.g. rate-limited), so the panel still shows something.
      try {
        const s = await fetchQuizStats();
        if (!cancelled) setStats(s);
      } catch (err) {
        if (!cancelled) setError((prev) => prev ?? (err instanceof Error ? err.message : "Could not load stats."));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId, score, resultsKey, tier]);

  if (!communityEnabled()) return null;

  return (
    <section aria-labelledby="community-quiz" className="mt-5 rounded-xl border border-qs-primary/30 bg-qs-primary-soft p-4">
      <h3 id="community-quiz" className="flex items-center gap-2 text-sm font-semibold text-qs-ink">
        <Globe2 className="h-4 w-4 text-qs-primary" aria-hidden /> How everyone else did
      </h3>
      {stats ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 space-y-3">
          <p className="text-sm text-qs-ink">
            <b className="text-qs-ink">{stats.attempts.toLocaleString("en-IN")}</b>{" "}
            {stats.attempts === 1 ? "person has" : "people have"} taken this quiz. The average
            score is <b className="text-qs-ink">{Number(stats.average_score).toFixed(1)}/5</b>
            {stats.attempts > 1
              ? score >= Number(stats.average_score)
                ? ". You scored at or above average."
                : ". Retake it to beat the average."
              : "."}
          </p>
          <ul className="space-y-1.5" aria-label="Share of people answering each question correctly">
            {QUIZ.map((q, i) => {
              const rate = Number(stats.question_correct_rate[i] ?? 0);
              return (
                <li key={q.id} className="text-xs">
                  <div className="flex justify-between text-qs-muted-strong">
                    <span>{q.topic}</span>
                    <span className="font-mono text-qs-ink">{Math.round(rate * 100)}% correct</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-qs-line">
                    <motion.div
                      className={`h-full rounded-full ${results[i] ? "bg-qs-teal" : "bg-rose-500"}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.round(rate * 100)}%` }}
                      transition={{ duration: 0.6, delay: i * 0.05 }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </motion.div>
      ) : error ? null : (
        <p className="mt-3 flex items-center gap-2 text-xs text-qs-muted-strong">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Loading community results…
        </p>
      )}
      {error ? <p className="mt-2 text-xs text-amber-300">{error}</p> : null}
      <p className="mt-3 text-[11px] text-qs-muted-strong">
        Only your score and which answers were right are saved, anonymously. Your name stays in your browser.
      </p>
    </section>
  );
}
