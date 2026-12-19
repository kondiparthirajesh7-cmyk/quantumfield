import { Banknote, FileSignature, HeartPulse, KeyRound, Network, PackageCheck, type LucideIcon } from "lucide-react";

/**
 * Systems shown on the homepage network. Statements describe what such systems TYPICALLY use; they are
 * general, educational descriptions, not claims about any specific provider's deployment.
 */
export interface NetworkNode {
  id: string;
  label: string;
  Icon: LucideIcon;
  today: string;
  risk: string;
  /** Kind of quantum exposure: recorded data decrypted later, or signatures forged. */
  exposure: "harvest" | "forgery";
  fix: string;
  learnHref: string;
  learnLabel: string;
}

export const NETWORK_NODES: readonly NetworkNode[] = [
  {
    id: "payments",
    label: "UPI & payments",
    Icon: Banknote,
    today: "Payment apps talk to banks over TLS, typically with ECDHE key exchange and RSA or ECDSA certificates.",
    risk: "Encrypted sessions recorded today could be decrypted once a cryptographically relevant quantum computer exists.",
    exposure: "harvest",
    fix: "Hybrid X25519MLKEM768 key exchange now; ML-DSA certificates (FIPS 204) as the ecosystem adopts them.",
    learnHref: "/sndl",
    learnLabel: "See harvest-now, decrypt-later",
  },
  {
    id: "banking",
    label: "Bank logins",
    Icon: KeyRound,
    today: "Passwords travel over TLS; passkeys sign each login with ECDSA P-256.",
    risk: "Shor's algorithm breaks ECDSA, so signatures used for logins and certificates could be forged.",
    exposure: "forgery",
    fix: "Post-quantum signatures (ML-DSA) for certificates and authenticators as standards land.",
    learnHref: "/simulator",
    learnLabel: "Compare ECC with ML-KEM in the simulator",
  },
  {
    id: "health",
    label: "Health records",
    Icon: HeartPulse,
    today: "Stored with AES-256; exchanged between hospitals and labs over TLS with ECDHE.",
    risk: "AES-256 at rest stays safe, but records sent today can be harvested, and they must stay private for decades.",
    exposure: "harvest",
    fix: "Keep AES-256 at rest; move transport to hybrid ML-KEM key exchange first.",
    learnHref: "/sndl",
    learnLabel: "Try a medical-records timeline",
  },
  {
    id: "identity",
    label: "Identity & eSign",
    Icon: FileSignature,
    today: "Digital signatures on documents and identity assertions, typically RSA-2048.",
    risk: "A large quantum computer factors RSA moduli, so signatures could be forged after the fact.",
    exposure: "forgery",
    fix: "ML-DSA (FIPS 204) or hash-based SLH-DSA (FIPS 205) signatures.",
    learnHref: "/shor",
    learnLabel: "See how Shor's algorithm breaks RSA",
  },
  {
    id: "vpn",
    label: "VPN & remote work",
    Icon: Network,
    today: "IPsec or WireGuard tunnels agree keys with (elliptic-curve) Diffie-Hellman.",
    risk: "Tunnel traffic can be captured today and decrypted later.",
    exposure: "harvest",
    fix: "Hybrid post-quantum key exchange (ML-KEM) on the tunnel.",
    learnHref: "/pqc-lab",
    learnLabel: "Run an ML-KEM key exchange",
  },
  {
    id: "updates",
    label: "Software updates",
    Icon: PackageCheck,
    today: "Updates are code-signed, typically with RSA or ECDSA, so devices trust only genuine releases.",
    risk: "Forged signatures could push malicious updates that devices accept as genuine.",
    exposure: "forgery",
    fix: "ML-DSA or SLH-DSA code signing, with long-lived roots of trust migrated first.",
    learnHref: "/reveal",
    learnLabel: "See which assets to fix first",
  },
];
