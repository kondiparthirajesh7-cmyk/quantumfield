import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { AwarenessQuiz } from "@/components/quiz/AwarenessQuiz";

export const metadata: Metadata = { title: "Quantum Readiness Quiz" };

export default function QuizPage() {
  return (
    <PageShell
      href="/quiz"
      intro={
        <p>
          Five short questions on staying safe online today and staying safe after quantum computers arrive. You get
          an explanation after every answer, and a badge you can download or share at the end. Only your anonymous
          score is shared, for the community stats; your name never leaves your browser.
        </p>
      }
      howTo={["Read the question.", "Tap an answer (or press 1–4).", "Read why it's right or wrong.", "Download your badge."]}
    >
      <AwarenessQuiz />
    </PageShell>
  );
}
