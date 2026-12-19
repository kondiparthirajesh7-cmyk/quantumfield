import { Atom, Building2, FlaskConical, GraduationCap, Home, Hourglass, Radar, Swords, type LucideIcon } from "lucide-react";

/** The connected journey: every module belongs to one stage. Order = suggested path, but any page can be opened directly. */
export type StageId = "discover" | "understand" | "experiment" | "assess" | "prioritise" | "act";

export interface Stage {
  id: StageId;
  label: string;
  /** What the stage gives you, in a few words. */
  goal: string;
}

export const STAGES: readonly Stage[] = [
  { id: "discover", label: "Discover", goal: "See which locks a quantum computer breaks" },
  { id: "understand", label: "Understand", goal: "Learn why today's data is already at risk" },
  { id: "experiment", label: "Experiment", goal: "Run real post-quantum encryption" },
  { id: "assess", label: "Assess", goal: "Check what you have learned" },
  { id: "prioritise", label: "Prioritise", goal: "Score a cryptographic inventory" },
  { id: "act", label: "Act", goal: "Get a migration action plan" },
];

export interface SitePage {
  href: string;
  /** Short label for the menu. */
  label: string;
  /** Page heading. */
  title: string;
  /** One plain-language sentence: what you can do here. */
  summary: string;
  /** Who the page is written for. */
  audience: "Everyone" | "Curious minds" | "Security teams";
  minutes: number;
  Icon: LucideIcon;
  accent: "cyan" | "fuchsia" | "rose" | "emerald" | "amber" | "sky";
  stage: StageId;
  /** Shown on the PREVIOUS page's "next step" card: why this page is the logical next move. */
  invite: string;
}

/** Single source of truth for navigation, the home hub, and next/previous links. Order = the journey. */
export const PAGES: readonly SitePage[] = [
  {
    href: "/simulator",
    label: "Threat Simulator",
    title: "Quantum Threat Simulator",
    summary: "Pick a lock (RSA, ECC, AES, ML-KEM) and an attacker, change the assumptions, and compare scenarios.",
    audience: "Everyone",
    minutes: 3,
    Icon: Swords,
    accent: "cyan",
    stage: "discover",
    invite: "Start by seeing which encryption a quantum computer could break, and which it can't.",
  },
  {
    href: "/sndl",
    label: "Harvest Now",
    title: "Store Now, Decrypt Later",
    summary: "See why data captured today can be read years later, and how much time you really have.",
    audience: "Everyone",
    minutes: 3,
    Icon: Hourglass,
    accent: "rose",
    stage: "understand",
    invite: "See why long-lived data needs earlier protection.",
  },
  {
    href: "/shor",
    label: "How Shor Works",
    title: "How a Quantum Computer Breaks RSA",
    summary: "A guided walkthrough from RSA basics to Shor's period finding, on small numbers you choose.",
    audience: "Curious minds",
    minutes: 5,
    Icon: Atom,
    accent: "fuchsia",
    stage: "understand",
    invite: "Look inside the attack: how period finding factors an RSA modulus.",
  },
  {
    href: "/pqc-lab",
    label: "PQC Lab",
    title: "Post-Quantum Encryption Lab",
    summary: "Send a secret message with real ML-KEM-768 (NIST FIPS 203) and AES-256-GCM, then try to tamper with it.",
    audience: "Curious minds",
    minutes: 3,
    Icon: FlaskConical,
    accent: "emerald",
    stage: "experiment",
    invite: "Experiment with a post-quantum key exchange.",
  },
  {
    href: "/quiz",
    label: "Readiness Quiz",
    title: "Quantum Readiness Quiz",
    summary: "Five quick questions with instant explanations, a breakdown of your strengths and gaps, and a shareable card.",
    audience: "Everyone",
    minutes: 3,
    Icon: GraduationCap,
    accent: "amber",
    stage: "assess",
    invite: "Test your quantum-security knowledge.",
  },
  {
    href: "/dashboard",
    label: "CBOM Dashboard",
    title: "Enterprise CBOM Dashboard",
    summary: "Upload a cryptographic inventory, map its columns, and get an explainable, prioritised risk assessment.",
    audience: "Security teams",
    minutes: 5,
    Icon: Building2,
    accent: "sky",
    stage: "prioritise",
    invite: "Assess a sample cryptographic inventory.",
  },
  {
    href: "/reveal",
    label: "Readiness Reveal",
    title: "The Quantum Readiness Reveal",
    summary: "Pick an organisation and watch its quantum exposure revealed step by step, ending in a migration action plan.",
    audience: "Security teams",
    minutes: 4,
    Icon: Radar,
    accent: "cyan",
    stage: "act",
    invite: "Generate your migration action plan.",
  },
] as const;

export const HOME_PAGE = { href: "/", label: "Home", Icon: Home } as const;

export function pageFor(href: string): SitePage {
  const page = PAGES.find((p) => p.href === href);
  if (!page) throw new Error(`Unknown page ${href}`);
  return page;
}

export function pagesIn(stage: StageId): SitePage[] {
  return PAGES.filter((p) => p.stage === stage);
}

export function neighbours(href: string): { prev: SitePage | null; next: SitePage | null } {
  const i = PAGES.findIndex((p) => p.href === href);
  return { prev: i > 0 ? PAGES[i - 1]! : null, next: i >= 0 && i < PAGES.length - 1 ? PAGES[i + 1]! : null };
}
