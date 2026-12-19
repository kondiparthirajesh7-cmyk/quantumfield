import Link from "next/link";
import { ShieldHalf } from "lucide-react";
import { PAGES } from "@/lib/siteNav";

export function SiteFooter() {
  return (
    <footer className="mt-20 px-3 pb-4 sm:px-4 print:hidden">
      <div className="surface mx-auto grid max-w-7xl gap-8 rounded-3xl px-6 py-10 text-sm text-qs-muted sm:px-8 md:grid-cols-[1fr_1fr_2fr]">
        <div>
          <p className="flex items-center gap-2 font-semibold text-qs-ink">
            <ShieldHalf className="h-5 w-5 text-qs-primary" aria-hidden />
            QuantumShield India
          </p>
          <p className="mt-2">Post-quantum readiness for everyone, from citizens to CISOs.</p>
          <p className="mt-2">Educational tool. Estimates reflect published research as of 2025.</p>
          <p className="mt-2">Open source under the MIT License.</p>
        </div>
        <nav aria-label="Footer">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-qs-ink">Explore</p>
          <ul className="space-y-1.5">
            {PAGES.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="rounded-md text-qs-muted transition-colors duration-200 hover:text-qs-primary">
                  {p.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-qs-ink">Sources</p>
          <p className="leading-relaxed">
            NIST FIPS 203/204/205 (2024); NIST IR 8547 (draft) on PQC transition timelines; Gidney &amp; Ekerå, “How to
            factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits” (2019); Gidney, “How to factor 2048 bit
            RSA integers with less than a million noisy qubits” (2025); Roetteler et al., “Quantum resource estimates for
            computing elliptic curve discrete logarithms” (2017); Mosca, “Cybersecurity in an era with quantum
            computers” (2018).
          </p>
        </div>
      </div>
    </footer>
  );
}
