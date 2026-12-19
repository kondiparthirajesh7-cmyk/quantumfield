import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { Panel } from "@/components/ui/Panel";
import { SndlTimeline } from "@/components/simulator/SndlTimeline";

export const metadata: Metadata = { title: "Store Now, Decrypt Later" };

export default function SndlPage() {
  return (
    <PageShell
      href="/sndl"
      intro={
        <p>
          Attackers don&apos;t need a quantum computer today. They can <b>copy encrypted data now</b> and wait. Whether that
          matters depends on how long your data must stay secret, how long migration takes, and when a quantum computer
          might arrive, which nobody knows. Set those three numbers and see your own urgency.
        </p>
      }
      howTo={[
        "Pick the kind of data, or set how long it must stay secret.",
        "Set how long migration takes and a hypothetical quantum-computer year.",
        "Press ▶ to send the data packet down the timeline, or select an event.",
        "Switch the key exchange to ML-KEM and watch the exposure disappear.",
      ]}
    >
      <Panel title="Store now, decrypt later" path="~/quantumshield/sndl --timeline">
        <SndlTimeline />
      </Panel>
    </PageShell>
  );
}
