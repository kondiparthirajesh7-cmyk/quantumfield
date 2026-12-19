import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { PqcLab } from "@/components/pqc/PqcLab";

export const metadata: Metadata = { title: "Post-Quantum Encryption Lab" };

export default function PqcLabPage() {
  return (
    <PageShell
      href="/pqc-lab"
      intro={
        <p>
          This is the encryption that will replace today&apos;s, running <b>live</b> on our server. Your bank
          (Alice) and your phone (Bob) agree on a secret using <b>ML-KEM-768</b>, the NIST post-quantum standard, then
          use it to send a message. Afterwards, play the attacker and see the message get rejected.
        </p>
      }
      howTo={[
        "Step 1: Alice generates her keys.",
        "Step 2: Bob types a message and encrypts it.",
        "Step 3: choose a normal delivery or an attack, then decrypt.",
        "Compare the sizes with today's ECDH below.",
      ]}
    >
      <PqcLab />
    </PageShell>
  );
}
