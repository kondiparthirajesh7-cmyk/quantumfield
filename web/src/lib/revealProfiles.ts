import { Building2, GraduationCap, HeartPulse, Landmark, type LucideIcon } from "lucide-react";
import type { CBOMEntry } from "@/lib/api";

/**
 * Hypothetical organisations for the Quantum Readiness Reveal. Every name and number is FICTIONAL and
 * illustrative: realistic patterns, no real organisation's data. Each inventory is scored live by the
 * same risk engine as the CBOM Dashboard.
 */
export interface RevealProfile {
  id: string;
  name: string;
  sector: string;
  blurb: string;
  Icon: LucideIcon;
  entries: CBOMEntry[];
}

const e = (
  app_name: string,
  algorithm: string,
  use_case: string,
  data_sensitivity: CBOMEntry["data_sensitivity"],
  retention_years: number,
  migration_estimate_years: number,
  business_criticality: CBOMEntry["business_criticality"],
  owner_team: string,
  migration_status: CBOMEntry["migration_status"],
): CBOMEntry => ({
  app_name,
  algorithm,
  use_case,
  data_sensitivity,
  retention_years,
  migration_estimate_years,
  business_criticality,
  owner_team,
  migration_status,
});

export const REVEAL_PROFILES: readonly RevealProfile[] = [
  {
    id: "bank",
    name: "Sahyadri Cooperative Bank",
    sector: "Regional bank",
    blurb: "Payments, internet banking and a decades-old document archive.",
    Icon: Landmark,
    entries: [
      e("Core Banking Ledger", "RSA-2048", "Key Exchange", "Restricted", 10, 4, "Mission-Critical", "Core Platform", "Not Started"),
      e("UPI Payment Switch", "ECDH-P256", "Data In Transit", "Confidential", 7, 3, "Mission-Critical", "Payments", "In Review"),
      e("Internet Banking Login", "ECDSA-P256", "Digital Signature", "Confidential", 5, 3, "High", "Digital Channels", "PoC Stage"),
      e("Loan Document Archive", "RSA-4096", "Data At Rest", "Confidential", 20, 5, "High", "Lending", "Not Started"),
      e("Branch VPN", "ECDHE-P256", "Key Exchange", "Confidential", 5, 2, "High", "Network Ops", "Not Started"),
      e("Card Data Vault", "AES-256", "Data At Rest", "Restricted", 7, 1, "Mission-Critical", "Cards", "Migrated"),
      e("Legacy ATM Switch", "3DES", "Data In Transit", "Confidential", 5, 4, "High", "Payments", "Not Started"),
      e("Treasury Link", "ML-KEM-768", "Key Exchange", "Restricted", 10, 0, "Mission-Critical", "Treasury", "Migrated"),
    ],
  },
  {
    id: "hospital",
    name: "Kaveri Health Network",
    sector: "Hospital group",
    blurb: "Patient records that must stay private for decades.",
    Icon: HeartPulse,
    entries: [
      e("Patient Record Exchange", "ECDHE-P256", "Data In Transit", "Restricted", 30, 4, "Mission-Critical", "Clinical IT", "Not Started"),
      e("Imaging Archive", "AES-256", "Data At Rest", "Restricted", 30, 2, "High", "Radiology", "Migrated"),
      e("Lab Results API", "RSA-2048", "Key Exchange", "Restricted", 25, 3, "High", "Diagnostics", "Not Started"),
      e("Telemedicine Video", "ECDH-P256", "Data In Transit", "Confidential", 10, 2, "Medium", "Digital Health", "In Review"),
      e("Staff Single Sign-On", "RSA-2048", "Digital Signature", "Internal", 3, 2, "High", "Identity", "Not Started"),
      e("Device Firmware Signing", "ECDSA-P256", "Digital Signature", "Internal", 10, 5, "High", "Biomedical Eng", "Not Started"),
      e("Billing Backups", "AES-128", "Data At Rest", "Confidential", 8, 1, "Medium", "Finance IT", "Not Started"),
    ],
  },
  {
    id: "university",
    name: "Deccan Institute of Research",
    sector: "University research lab",
    blurb: "Unpublished research and a post-quantum pilot already running.",
    Icon: GraduationCap,
    entries: [
      e("Research Data Share", "RSA-2048", "Key Exchange", "Confidential", 15, 2, "High", "Research IT", "Not Started"),
      e("Grant Portal", "ECDHE-P256", "Data In Transit", "Internal", 5, 1, "Medium", "Admin IT", "In Review"),
      e("Thesis Repository", "AES-256", "Data At Rest", "Internal", 10, 1, "Medium", "Library", "Migrated"),
      e("Email Signing", "RSA-2048", "Digital Signature", "Internal", 5, 2, "Medium", "Campus IT", "Not Started"),
      e("Defence Project Vault", "AES-128", "Data At Rest", "Restricted", 20, 2, "Mission-Critical", "Secure Projects", "Not Started"),
      e("Lab VPN Pilot", "ML-KEM-768", "Key Exchange", "Confidential", 15, 0, "High", "Research IT", "PoC Stage"),
    ],
  },
  {
    id: "egov",
    name: "State e-Services Portal",
    sector: "Government services",
    blurb: "Citizen identity, signed documents and inter-department APIs.",
    Icon: Building2,
    entries: [
      e("Citizen Portal", "ECDHE-P256", "Data In Transit", "Confidential", 10, 3, "Mission-Critical", "e-Gov Platform", "In Review"),
      e("Document eSign", "RSA-2048", "Digital Signature", "Restricted", 20, 4, "Mission-Critical", "Trust Services", "Not Started"),
      e("Identity Database", "AES-256", "Data At Rest", "Restricted", 25, 2, "Mission-Critical", "Identity", "Migrated"),
      e("Inter-Department API", "RSA-3072", "Key Exchange", "Restricted", 15, 3, "High", "Integration", "Not Started"),
      e("Land Records Archive", "RSA-2048", "Data At Rest", "Restricted", 30, 5, "High", "Revenue IT", "Not Started"),
      e("Public Notices Site", "ECDHE-P256", "Data In Transit", "Public", 0, 1, "Low", "Communications", "Not Started"),
    ],
  },
];
