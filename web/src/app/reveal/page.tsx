import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { ReadinessReveal } from "@/components/reveal/ReadinessReveal";

export const metadata: Metadata = { title: "The Quantum Readiness Reveal" };

export default function RevealPage() {
  return (
    <PageShell
      href="/reveal"
      intro={
        <p>
          Pick an organisation and watch its quantum exposure revealed in five stages: what it protects, which algorithms are
          vulnerable, which data needs earlier attention, where to start, and what to do next. Every result comes from the same
          documented risk engine as the CBOM Dashboard. Select any dot to see the exact evidence behind its priority.
        </p>
      }
      howTo={[
        "Choose a fictional organisation, or the inventory you scored on the dashboard.",
        "Press ▶ to play the reveal, or step through the five stages.",
        "Select any system on the risk map to inspect its evidence.",
        "Change the assumed quantum date, then download the action plan.",
      ]}
    >
      <ReadinessReveal />
    </PageShell>
  );
}
