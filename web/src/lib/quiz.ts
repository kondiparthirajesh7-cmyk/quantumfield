export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  topic: string;
  prompt: string;
  scenario?: string;
  options: QuizOption[];
  correct: string;
  explanation: string;
  /** Shown when a specific wrong option is picked, to correct that misconception. */
  misconceptions: Partial<Record<string, string>>;
  takeaway: string;
}

export const QUIZ: readonly QuizQuestion[] = [
  {
    id: "phishing-mfa",
    topic: "Phishing vs MFA",
    scenario:
      "You receive an SMS: “Your net-banking KYC expires today. Update now at secure-kyc-update.in”. The page looks exactly like your bank's and asks for your password.",
    prompt: "If you had entered your password, which control would most reliably stop the attacker from logging in?",
    options: [
      { id: "a", text: "A long, complex password with symbols" },
      { id: "b", text: "A one-time code sent by SMS" },
      { id: "c", text: "A passkey or FIDO2 security key bound to the bank's real website" },
      { id: "d", text: "Changing your password every month" },
    ],
    correct: "c",
    explanation:
      "Passkeys (FIDO2/WebAuthn) are tied to the genuine site's domain, so a look-alike page cannot trigger them and there is nothing to type into a fake form. That makes them phishing-resistant.",
    misconceptions: {
      a: "Password strength doesn't matter once you have typed it into the attacker's page. They now have it, however long it is.",
      b: "SMS OTPs help, but real-time phishing kits ask for the OTP too and relay it to the bank within seconds. SIM-swap fraud can also redirect codes.",
      d: "Rotation doesn't stop an attacker who uses the stolen password immediately, which is what phishing kits do.",
    },
    takeaway: "Prefer passkeys or hardware keys. Never enter credentials from a link in an SMS. Type the bank's address yourself.",
  },
  {
    id: "aes-survives",
    topic: "Why AES-256 survives",
    prompt: "Why is AES-256 still considered safe against large quantum computers?",
    options: [
      { id: "a", text: "Quantum computers cannot run symmetric-key algorithms" },
      { id: "b", text: "Grover's algorithm only gives a square-root speed-up, so 256-bit keys keep about 128-bit security" },
      { id: "c", text: "AES-256 is built on lattice problems like ML-KEM" },
      { id: "d", text: "Its design is kept secret by NIST" },
    ],
    correct: "b",
    explanation:
      "The best quantum attack on a block cipher is Grover's search. It needs about √(2²⁵⁶) = 2¹²⁸ sequential steps and parallelises poorly. 128-bit security remains far beyond reach, so AES-256 stays safe. AES-128 drops to about 64 bits and should be upgraded.",
    misconceptions: {
      a: "Quantum computers can attack AES using Grover's algorithm. The point is that the speed-up is too small to matter for 256-bit keys.",
      c: "AES is a substitution-permutation network, not a lattice scheme. Its safety comes from key length, not a different maths problem.",
      d: "AES is fully public (FIPS 197) and has survived 25 years of open cryptanalysis. Security never relies on secrecy of the design.",
    },
    takeaway: "Symmetric crypto needs bigger keys, not replacement: use AES-256 for long-lived data.",
  },
  {
    id: "rsa-fails",
    topic: "Why RSA-2048 fails",
    prompt: "What actually lets a quantum computer break RSA-2048?",
    options: [
      { id: "a", text: "It tries every possible private key at the same time" },
      { id: "b", text: "Grover's algorithm halves the key to 1024 bits" },
      { id: "c", text: "Shor's algorithm finds the period of aˣ mod N, which reveals N's prime factors in polynomial time" },
      { id: "d", text: "RSA keys are stored unencrypted on servers" },
    ],
    correct: "c",
    explanation:
      "Shor's algorithm converts factoring into period finding. A quantum Fourier transform makes the hidden period interfere into sharp peaks, and from the period a simple gcd yields p and q. This is a complete break, which is why NIST plans to disallow RSA and ECC by 2035 (NIST IR 8547).",
    misconceptions: {
      a: "That's a popular myth. Measuring a superposition gives one random answer. Shor works because interference amplifies the period, not because it 'tries everything'.",
      b: "Grover applies to brute-force search. RSA falls to Shor's algorithm, which is a total break rather than a halving.",
      d: "Key storage is an operational issue. Even perfectly protected RSA keys can be derived from the public key by Shor's algorithm.",
    },
    takeaway: "RSA and ECC must be replaced by ML-KEM (FIPS 203) and ML-DSA (FIPS 204), not just made longer.",
  },
  {
    id: "sndl",
    topic: "Store Now, Decrypt Later",
    scenario:
      "A hospital sends patient records over TLS secured with ECDH today. The records must stay confidential for 20 years.",
    prompt: "Why is this a quantum risk now, even though no large quantum computer exists yet?",
    options: [
      { id: "a", text: "It isn't. Quantum risk only begins when a quantum computer is built" },
      { id: "b", text: "Attackers can record the encrypted traffic today and decrypt it once a quantum computer arrives" },
      { id: "c", text: "Quantum computers can decrypt data while it is in transit" },
      { id: "d", text: "TLS stops working after 2030" },
    ],
    correct: "b",
    explanation:
      "Adversaries are harvesting encrypted traffic now. When a cryptographically relevant quantum computer arrives, they can break the recorded ECDH key exchange and read the records. Mosca's rule: if shelf life (20 yrs) + migration time > years until Q-Day, the data is already exposed.",
    misconceptions: {
      a: "Data stolen today keeps its value. The exposure starts at the moment of capture, not at Q-Day.",
      c: "The threat isn't live interception. It's recording now and decrypting years later.",
      d: "TLS itself isn't expiring. TLS 1.3 already supports hybrid post-quantum key exchange that closes this gap.",
    },
    takeaway: "Prioritise post-quantum key exchange for data that must stay secret for years: health, financial, identity, and government records.",
  },
  {
    id: "hybrid",
    topic: "Hybrid PQC certificates",
    prompt:
      "Browsers and banks are rolling out hybrid schemes such as X25519MLKEM768 key exchange and composite ECDSA + ML-DSA certificates. What does “hybrid” buy you?",
    options: [
      { id: "a", text: "Faster handshakes than classical cryptography alone" },
      { id: "b", text: "Security holds as long as either the classical or the post-quantum algorithm remains unbroken" },
      { id: "c", text: "It lets old devices skip certificate validation" },
      { id: "d", text: "Nothing. It exists only for regulatory compliance" },
    ],
    correct: "b",
    explanation:
      "A hybrid combines a battle-tested classical algorithm with a new post-quantum one. An attacker must break both: a quantum computer defeats the classical half but not ML-KEM/ML-DSA. A future flaw found in the young PQC scheme still leaves the classical half standing.",
    misconceptions: {
      a: "Hybrids are slightly larger and slower: ML-KEM adds about 2 KB per handshake. The benefit is security, not speed.",
      c: "Hybrids never weaken validation. Clients that don't understand the PQC part fall back safely, and those that do verify both.",
      d: "It is a deliberate hedge used by Google Chrome, Cloudflare and Apple iMessage PQ3 during the transition.",
    },
    takeaway: "Adopt hybrid TLS now. It's quantum-safe today and doesn't bet everything on brand-new algorithms.",
  },
] as const;

export interface BadgeTier {
  name: string;
  tagline: string;
  minScore: number;
  accent: "emerald" | "cyan" | "amber" | "zinc";
}

export const BADGE_TIERS: readonly BadgeTier[] = [
  { name: "Quantum-Ready Guardian", tagline: "Flawless. You could brief the CISO.", minScore: 5, accent: "emerald" },
  { name: "Quantum-Aware Defender", tagline: "Strong grasp of phishing and post-quantum risk.", minScore: 4, accent: "cyan" },
  { name: "Cyber-Safe Learner", tagline: "Solid foundations, with a few concepts to revisit.", minScore: 3, accent: "amber" },
  { name: "Quantum Explorer", tagline: "You've started the journey. Retake to level up.", minScore: 0, accent: "zinc" },
];

export function tierFor(score: number): BadgeTier {
  return BADGE_TIERS.find((t) => score >= t.minScore) ?? BADGE_TIERS[BADGE_TIERS.length - 1]!;
}

/** Where to learn more about each question's topic (shown for gaps in the results). */
export const TOPIC_MODULE: Record<string, { href: string; label: string }> = {
  "aes-survives": { href: "/simulator", label: "Compare AES-256 with RSA in the Threat Simulator" },
  "rsa-fails": { href: "/shor", label: "Walk through Shor's algorithm" },
  sndl: { href: "/sndl", label: "Try the Harvest Now timeline" },
  hybrid: { href: "/pqc-lab", label: "Run a post-quantum key exchange in the PQC Lab" },
};

