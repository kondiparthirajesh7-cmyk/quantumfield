import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { ShorWalkthrough } from "@/components/simulator/ShorWalkthrough";

export const metadata: Metadata = { title: "How Shor's Algorithm Breaks RSA" };

export default function ShorPage() {
  return (
    <PageShell
      href="/shor"
      intro={
        <p>
          RSA is safe because finding the two prime numbers behind a huge number is extremely slow. Shor&apos;s algorithm
          skips the search: it finds a <b>repeating pattern</b>, and quantum interference makes that pattern pop out. Work
          through four short chapters on small numbers. Every value is calculated exactly, and nothing here breaks a real key.
        </p>
      }
      howTo={[
        "Build a tiny RSA key and encrypt a number with it.",
        "Drag the size of n to see why classical factoring fails.",
        "Play Shor's five stages; replay with another N.",
        "Answer the quick check at the end of each chapter.",
      ]}
    >
      <ShorWalkthrough />
    </PageShell>
  );
}
