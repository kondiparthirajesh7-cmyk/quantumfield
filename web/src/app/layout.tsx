import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { MotionShell } from "@/components/MotionShell";
import { Sidebar } from "@/components/layout/Sidebar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ThemeShell } from "@/components/layout/ThemeShell";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });
const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: { default: "QuantumShield India", template: "%s · QuantumShield India" },
  description:
    "See how quantum computers break today's encryption, try real post-quantum cryptography, test your knowledge, and assess your organisation's readiness.",
};

export const viewport: Viewport = {
  themeColor: "#03070F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${mono.variable} ${display.variable}`}>
      <body className="font-sans">
        <MotionShell>
          <ThemeShell>
            <Sidebar />
            {/* Content column; offset by the fixed 16rem command rail on lg+. */}
            <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-64">
              <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
                {children}
              </main>
              <SiteFooter />
            </div>
          </ThemeShell>
        </MotionShell>
      </body>
    </html>
  );
}
