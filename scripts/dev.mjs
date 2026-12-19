// One-command launcher: starts the FastAPI backend (port 8000) and the Next.js website (port 3000).
//   npm run dev            -> both (skips any that are already running)
//   npm run dev:api        -> backend only
//   npm test               -> also runs the Python test-suite via `--pytest`
//   npm run verify:db      -> checks the InsForge database as an anonymous visitor
// Ctrl+C stops everything this script started.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const IS_WIN = process.platform === "win32";
const API_PORT = Number(process.env.QS_API_PORT ?? 8000);
const WEB_PORT = Number(process.env.PORT ?? 3000);
const args = new Set(process.argv.slice(2));

const color = { api: "\x1b[36m", web: "\x1b[32m", info: "\x1b[33m", reset: "\x1b[0m" };
const say = (tag, msg) => console.log(`${color[tag] ?? ""}[${tag}]${color.reset} ${msg}`);

function findPython() {
  const venv = IS_WIN ? path.join(ROOT, ".venv", "Scripts", "python.exe") : path.join(ROOT, ".venv", "bin", "python");
  if (existsSync(venv)) return venv;
  for (const candidate of IS_WIN ? ["python", "py"] : ["python3", "python"]) {
    if (spawnSync(candidate, ["--version"], { stdio: "ignore" }).status === 0) return candidate;
  }
  return null;
}

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.setTimeout(1000, () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const children = [];

function run(tag, command, commandArgs, options) {
  // Windows needs a shell to resolve `npm` (npm.cmd). Pass one pre-joined command line in that case:
  // our arguments are fixed literals, and Node deprecates shell + separate args.
  const viaShell = IS_WIN && !path.isAbsolute(command);
  const env = { ...process.env, ...options.env };
  const child = viaShell
    ? spawn([command, ...commandArgs].join(" "), { ...options, shell: true, env })
    : spawn(command, commandArgs, { ...options, env });
  children.push(child);
  const pipe = (stream) => {
    let buffer = "";
    stream.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) if (line.trim()) say(tag, line);
    });
  };
  pipe(child.stdout);
  pipe(child.stderr);
  child.on("exit", (code) => {
    // One server stopping must not take the other down: the website still works without the API
    // (the simulator, Shor, SNDL and quiz pages), and the API stays usable without the website.
    say(tag, code ? `stopped unexpectedly (exit code ${code}). Restart with: npm run dev:${tag}` : "stopped");
    if (children.every((c) => c.exitCode !== null || c.signalCode !== null)) process.exit(code ?? 0);
  });
  return child;
}

function shutdown(code = 0) {
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue;
    // On Windows, kill the whole process tree (npm -> next -> node workers).
    if (IS_WIN) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGINT");
  }
  process.exit(code);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const python = findPython();

if (args.has("--verify-db")) {
  if (!python) {
    console.error("Python not found. Create the venv first (see README).");
    process.exit(1);
  }
  const result = spawnSync(python, [path.join("scripts", "verify_db.py")], { cwd: ROOT, stdio: "inherit" });
  process.exit(result.status ?? 1);
}

if (args.has("--pytest")) {
  if (!python) {
    console.error("Python not found. Create the venv: python -m venv .venv && .venv\\Scripts\\pip install -e .[dev]");
    process.exit(1);
  }
  const result = spawnSync(python, ["-m", "pytest", "-q"], { cwd: ROOT, stdio: "inherit" });
  process.exit(result.status ?? 1);
}

// --- Backend ---
if (await portInUse(API_PORT)) {
  say("info", `Backend already running on port ${API_PORT}, reusing it.`);
} else if (!python) {
  say("info", "Python not found, so the backend can't start. Dashboard and PQC Lab need it.");
  say("info", "Fix: python -m venv .venv  then  .venv\\Scripts\\pip install -e .[dev]");
} else {
  say("api", `starting on http://localhost:${API_PORT} (docs: /docs)`);
  // Only watch the backend package: watching the repo root also reloads on web/ and scripts/ edits.
  run("api", python, ["-m", "uvicorn", "quantumshield.api.app:app", "--reload", "--reload-dir", "quantumshield", "--port", String(API_PORT)], { cwd: ROOT });
}

// --- Website ---
if (!args.has("--api-only")) {
  if (!existsSync(path.join(WEB, "node_modules"))) {
    say("info", "Installing website dependencies (first run only)...");
    const install = spawnSync("npm", ["install", "--no-audit", "--no-fund"], { cwd: WEB, stdio: "inherit", shell: IS_WIN });
    if (install.status !== 0) process.exit(install.status ?? 1);
  }
  if (await portInUse(WEB_PORT)) {
    say("info", `Website already running: open http://localhost:${WEB_PORT}`);
  } else {
    say("web", `starting on http://localhost:${WEB_PORT}`);
    run("web", "npm", ["run", "dev", "--", "-p", String(WEB_PORT)], {
      cwd: WEB,
      env: { QS_API_URL: process.env.QS_API_URL ?? `http://127.0.0.1:${API_PORT}` },
    });
  }
}

if (children.length === 0) {
  say("info", "Nothing to start: everything is already running.");
  process.exit(0);
}
say("info", `Open http://localhost:${WEB_PORT} in your browser. Press Ctrl+C to stop.`);
