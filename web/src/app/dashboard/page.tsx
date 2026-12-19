import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { EnterpriseDashboard } from "@/components/dashboard/EnterpriseDashboard";

export const metadata: Metadata = {
  title: "Enterprise CBOM Dashboard",
  description: "Upload a cryptographic bill of materials and get a Mosca-based quantum exposure assessment with remediation steps.",
};

export default function DashboardPage() {
  return (
    <PageShell
      href="/dashboard"
      intro={
        <p>
          For security and IT teams. Upload a spreadsheet listing where your organisation uses encryption, called a
          Cryptographic Bill of Materials or <b>CBOM</b>. You&apos;ll see which systems a quantum computer could break,
          which data is already at risk of being harvested, and exactly what to fix first. No file handy? Use the
          sample dataset.
        </p>
      }
      howTo={[
        "Drop your CSV, or click Load Sample Dataset.",
        "Check the exposure score and urgency tier.",
        "Filter the table and open an asset's actions.",
        "Print the report or export JSON to share it.",
      ]}
    >
      <EnterpriseDashboard />
    </PageShell>
  );
}
