import type { BadgeTier } from "@/lib/quiz";

export interface BadgeData {
  holder: string;
  score: number;
  total: number;
  tier: BadgeTier;
  topics: { topic: string; correct: boolean }[];
  issuedOn: Date;
  credentialId: string;
}

const WIDTH = 1200;
const HEIGHT = 630;

const ACCENTS: Record<BadgeTier["accent"], string> = {
  emerald: "#2DD4BF",
  cyan: "#60A5FA",
  amber: "#fcd34d",
  zinc: "#94A3B8",
};

export const MAX_HOLDER_LENGTH = 40;

/** Collapse whitespace and strip control characters so the name renders safely on the canvas. */
export function sanitizeHolder(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_HOLDER_LENGTH);
}

/** Short, non-guessable reference printed on the badge (not a security credential). */
export function makeCredentialId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return `QS-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function shieldPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const w = size * 0.8;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.lineTo(cx + w, cy - size * 0.6);
  ctx.lineTo(cx + w, cy + size * 0.05);
  ctx.quadraticCurveTo(cx + w, cy + size * 0.75, cx, cy + size);
  ctx.quadraticCurveTo(cx - w, cy + size * 0.75, cx - w, cy + size * 0.05);
  ctx.lineTo(cx - w, cy - size * 0.6);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startSize: number, weight: string, family: string) {
  const minSize = 16;
  let size = startSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size = Math.max(minSize, size - 2);
    ctx.font = `${weight} ${size}px ${family}`;
  }
}

/** Draw the shareable 1200×630 badge (Open Graph size) onto a canvas. */
export interface BadgeFonts {
  sans: string;
  mono: string;
}

export function renderBadge(canvas: HTMLCanvasElement, data: BadgeData, fonts?: Partial<BadgeFonts>): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const accent = ACCENTS[data.tier.accent];
  const mono = `${fonts?.mono ? `${fonts.mono}, ` : ""}ui-monospace, SFMono-Regular, Menlo, monospace`;
  const sans = `${fonts?.sans ? `${fonts.sans}, ` : ""}ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;

  // Background
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, "#0B1220");
  bg.addColorStop(1, "#0F172A");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = "rgba(148,163,184,0.07)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= HEIGHT; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }

  const glow = ctx.createRadialGradient(980, 120, 0, 980, 120, 520);
  glow.addColorStop(0, `${accent}33`);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, WIDTH - 48, HEIGHT - 48);

  // Header
  ctx.fillStyle = "#64748B";
  ctx.font = `500 20px ${mono}`;
  ctx.fillText("QUANTUMSHIELD INDIA  //  DIGITAL SAFETY & QUANTUM READINESS", 64, 84);

  // Shield emblem
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 40;
  shieldPath(ctx, 960, 300, 150);
  ctx.fillStyle = "#0B1220";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.textAlign = "center";
  ctx.font = `700 96px ${mono}`;
  ctx.fillText(`${data.score}/${data.total}`, 960, 320);
  ctx.font = `500 20px ${mono}`;
  ctx.fillStyle = "#94A3B8";
  ctx.fillText("SCORE", 960, 360);
  ctx.textAlign = "left";

  // Holder and tier
  ctx.fillStyle = "#94A3B8";
  ctx.font = `400 24px ${sans}`;
  ctx.fillText("Awarded to", 64, 170);
  ctx.fillStyle = "#F8FAFC";
  fitText(ctx, data.holder || "Anonymous Defender", 680, 60, "700", sans);
  ctx.fillText(data.holder || "Anonymous Defender", 64, 236);

  ctx.fillStyle = accent;
  fitText(ctx, data.tier.name.toUpperCase(), 680, 40, "700", mono);
  ctx.fillText(data.tier.name.toUpperCase(), 64, 300);
  ctx.fillStyle = "#CBD5E1";
  ctx.font = `400 24px ${sans}`;
  ctx.fillText(data.tier.tagline, 64, 342);

  // Topics
  data.topics.forEach((t, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 64 + col * 360;
    const y = 410 + row * 44;
    ctx.fillStyle = t.correct ? "#2DD4BF" : "#fb7185";
    ctx.font = `700 22px ${mono}`;
    ctx.fillText(t.correct ? "[✓]" : "[✗]", x, y);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = `400 22px ${sans}`;
    ctx.fillText(t.topic, x + 58, y);
  });

  // Footer
  ctx.fillStyle = "#475569";
  ctx.font = `400 18px ${mono}`;
  const issued = data.issuedOn.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  ctx.fillText(`EDUCATIONAL QUIZ RESULT · NOT A CERTIFICATION   ·   ${issued.toUpperCase()}`, 64, HEIGHT - 56);
}

export function badgeFileName(data: BadgeData): string {
  const slug = (data.holder || "defender").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "defender";
  return `quantumshield-badge-${slug}.png`;
}

export function shareText(data: BadgeData): string {
  return (
    `I earned the "${data.tier.name}" badge (${data.score}/${data.total}) on the QuantumShield India ` +
    `Digital Safety & Quantum Readiness quiz. Is your organisation ready for post-quantum cryptography?`
  );
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode badge image"))), "image/png");
  });
}
