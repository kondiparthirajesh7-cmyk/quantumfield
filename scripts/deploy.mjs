// Assemble one Vercel bundle (Next.js site + FastAPI as a Python function) and deploy it to
// InsForge hosting.
//   npm run deploy            -> build bundle and deploy
//   npm run deploy -- --dry   -> build bundle only (inspect .deploy-bundle/)
//
// Bundle layout:
//   .deploy-bundle/
//     (contents of web/)        Next.js app
//     api/index.py              FastAPI entry (deploy/api/index.py)
//     quantumshield/            backend package
//     samples/                  demo CSV used by /sample-cbom
//     requirements.txt          Python deps for the function
//     vercel.json               routes /api/* to the Python function
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, ".deploy-bundle");
const IS_WIN = process.platform === "win32";
const dryRun = process.argv.includes("--dry");

const SKIP = new Set(["node_modules", ".env.local", ".env", "__pycache__", ".pytest_cache", "tests"]);
const skip = (src) => {
  const name = path.basename(src);
  return SKIP.has(name) || name.startsWith(".next") || name.endsWith(".tsbuildinfo") || name.endsWith(".pyc");
};

function copy(from, to) {
  if (!existsSync(from)) throw new Error(`Missing ${path.relative(ROOT, from)}`);
  cpSync(from, to, { recursive: true, filter: (src) => !skip(src) });
}

console.log("Assembling .deploy-bundle/ ...");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
copy(path.join(ROOT, "web"), OUT);
copy(path.join(ROOT, "quantumshield"), path.join(OUT, "quantumshield"));
copy(path.join(ROOT, "samples"), path.join(OUT, "samples"));
copy(path.join(ROOT, "deploy", "api"), path.join(OUT, "api"));
copy(path.join(ROOT, "deploy", "vercel.json"), path.join(OUT, "vercel.json"));
copy(path.join(ROOT, "deploy", "requirements.txt"), path.join(OUT, "requirements.txt"));
console.log("Bundle ready.");

if (dryRun) process.exit(0);

console.log("Deploying to InsForge hosting (this takes 1-3 minutes) ...");
// --json gives one machine-readable result instead of a long spinner log.
const result = spawnSync("npx -y @insforge/cli deployments deploy .deploy-bundle --json", {
  cwd: ROOT,
  encoding: "utf-8",
  shell: true,
  maxBuffer: 16 * 1024 * 1024,
});
const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
const url = output.match(/https:\/\/[a-z0-9.-]+\.insforge\.site/i)?.[0];
if (result.status === 0 && url) {
  console.log(`Live at: ${url}`);
  process.exit(0);
}
console.error(output.trim() || "Deployment failed with no output.");
process.exit(result.status || 1);
