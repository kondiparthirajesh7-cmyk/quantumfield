import Link from "next/link";
import { ArrowRight, Radar, ShieldCheck, Swords, type LucideIcon } from "lucide-react";
import { ButtonLink, Glass } from "@/components/ui/Glass";
import { QuantumNetwork } from "@/components/home/QuantumNetwork";
import { ReferencePanel } from "@/components/home/ReferencePanel";
import { JourneyMap } from "@/components/layout/Journey";
import { pageFor } from "@/lib/siteNav";

interface DiscoveryPath {
  code: string;
  title: string;
  body: string;
  Icon: LucideIcon;
  tone: string;
  start: string;
  cta: string;
  modules: string[];
}

// Three ways in; each one opens a working module straight away.
const PATHS: DiscoveryPath[] = [
  {
    code: "PATH A",
    title: "Explore the threat",
    body: "Attack RSA, ECC, AES and ML-KEM with a classical or quantum attacker, then watch harvested data get decrypted years later.",
    Icon: Swords,
    tone: "text-qs-primary border-qs-primary/40 bg-qs-primary-soft",
    start: "/simulator",
    cta: "Start the threat simulator",
    modules: ["/simulator", "/sndl", "/shor"],
  },
  {
    code: "PATH B",
    title: "Test the protection",
    body: "Run a real ML-KEM-768 key exchange with AES-256-GCM, then flip a bit or use the wrong key and watch the attack fail.",
    Icon: ShieldCheck,
    tone: "text-qs-teal border-qs-teal/40 bg-qs-teal-soft",
    start: "/pqc-lab",
    cta: "Open the encryption lab",
    modules: ["/pqc-lab", "/quiz"],
  },
  {
    code: "PATH C",
    title: "Assess real-world risk",
    body: "Reveal an organisation's quantum exposure asset by asset, then score your own cryptographic inventory.",
    Icon: Radar,
    tone: "text-qs-lavender border-qs-lavender/40 bg-qs-lavender-soft",
    start: "/reveal",
    cta: "Run the readiness reveal",
    modules: ["/reveal", "/dashboard"],
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      {/* ------------------------------------------------------------ hero */}
      <section aria-labelledby="hero-title" className="pt-6 sm:pt-10">
        <Glass strength="strong" className="relative overflow-hidden px-6 py-10 sm:px-10 sm:py-12 lg:px-12">
          <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-qs-primary/10 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-40 right-10 h-80 w-80 rounded-full bg-qs-lavender/10 blur-3xl" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <div>
              <p className="hud-label">
                <span className="text-qs-primary">QuantumShield India</span> · post-quantum readiness lab
              </p>
              <h1
                id="hero-title"
                className="mt-5 text-4xl font-bold uppercase leading-[1.02] tracking-tight text-qs-ink sm:text-5xl xl:text-6xl"
              >
                The quantum shift is coming.
                <span className="mt-2 block text-qs-primary">Is your encryption ready?</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-qs-muted">
                Explore tomorrow&apos;s cryptographic threats, experiment with post-quantum protection, and discover what
                needs to change before quantum computing changes cybersecurity.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink href="/simulator" size="lg" className="uppercase tracking-[0.06em]">
                  Enter the Quantum Lab <ArrowRight className="h-5 w-5" aria-hidden />
                </ButtonLink>
                <ButtonLink href="/reveal" variant="secondary" size="lg" className="uppercase tracking-[0.06em]">
                  Assess my exposure
                </ButtonLink>
              </div>
              <p className="mt-6 font-mono text-xs text-qs-muted">No sign-up · works on your phone · open source (MIT)</p>
            </div>
            <QuantumNetwork />
          </div>
        </Glass>
        <div className="mt-4">
          <ReferencePanel />
        </div>
      </section>

      {/* ------------------------------------------------------------ discovery paths */}
      <section aria-labelledby="paths-title" className="mt-16">
        <p className="hud-label">Choose your way in</p>
        <h2 id="paths-title" className="mt-2 text-3xl font-semibold tracking-tight text-qs-ink">
          Three discovery paths
        </h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {PATHS.map((path) => (
            <li key={path.code}>
              <Glass as="article" interactive className="relative flex h-full flex-col p-6">
                <div className="flex items-center justify-between">
                  <span className={`grid h-11 w-11 place-items-center rounded-xl border ${path.tone}`} aria-hidden>
                    <path.Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-[11px] tracking-[0.16em] text-qs-muted">{path.code}</span>
                </div>
                <h3 className="mt-5 text-xl font-semibold uppercase tracking-[0.04em] text-qs-ink">{path.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-qs-muted">{path.body}</p>
                <p className="mt-4 flex flex-wrap gap-1.5">
                  {path.modules.map((href) => (
                    <Link
                      key={href}
                      href={href}
                      className="relative z-10 rounded-md border border-qs-line bg-qs-surface-2 px-2 py-1 font-mono text-[11px] text-qs-muted transition-colors hover:border-qs-primary/50 hover:text-qs-ink"
                    >
                      {pageFor(href).label}
                    </Link>
                  ))}
                </p>
                <Link
                  href={path.start}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-qs-primary after:absolute after:inset-0 after:rounded-2xl hover:text-qs-primary-hover"
                >
                  {path.cta} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Glass>
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------------------ journey */}
      <section aria-labelledby="journey-title" className="mt-16">
        <p className="hud-label">The full journey</p>
        <h2 id="journey-title" className="mt-2 text-3xl font-semibold tracking-tight text-qs-ink">
          From threat to action in six stages
        </h2>
        <p className="mt-2 max-w-2xl text-qs-muted">
          Follow it in order or jump straight to any module. Your progress is remembered for this browser tab only.
        </p>
        <div className="mt-6">
          <JourneyMap />
        </div>
      </section>
    </div>
  );
}
