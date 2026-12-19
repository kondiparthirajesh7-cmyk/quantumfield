import { readFile } from "node:fs/promises";
import path from "node:path";

// Single source of truth for the demo inventory: the repository's samples/ folder, which the
// backend test-suite also uses. Locally it sits next to web/; the deploy bundle copies it inside.
const CANDIDATES = [
  path.join(process.cwd(), "samples", "cbom_sample.csv"),
  path.join(process.cwd(), "..", "samples", "cbom_sample.csv"),
];

export const dynamic = "force-dynamic";

export async function GET() {
  for (const candidate of CANDIDATES) {
    try {
      const csv = await readFile(candidate, "utf-8");
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'inline; filename="cbom_sample.csv"',
          "Cache-Control": "no-store",
        },
      });
    } catch {
      // try the next location
    }
  }
  return new Response("Sample dataset not found on the server.", { status: 404 });
}
