import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { QuantumThreatSimulator } from "@/components/simulator/QuantumThreatSimulator";

export const metadata: Metadata = { title: "Quantum Threat Simulator" };

export default function SimulatorPage() {
  return (
    <PageShell
      href="/simulator"
      intro={
        <p>
          Encryption is like a lock on your data. Some locks that would take today&apos;s computers <b>millions of years</b> to
          break could, by published estimates, be opened by a future quantum computer in <b>hours to days</b>. Others stay
          safe. Experiment, change the assumptions, and see why.
        </p>
      }
      howTo={[
        "Choose an attacker: today's supercomputer or a hypothetical future quantum computer.",
        "Pick a lock: RSA and ECC protect logins and payments; AES-256 and ML-KEM are the safe ones.",
        "Open 'Change assumptions' to set the attacker's speed or pick a published Shor estimate.",
        "Pin a scenario, change a setting, and compare the two side by side.",
      ]}
    >
      <QuantumThreatSimulator />
    </PageShell>
  );
}
