import type { CBOMEntry } from "@/lib/api";

/*
 * In-memory hand-off of the last inventory scored on the dashboard, so the Readiness Reveal can use it
 * ("use my inventory"). Lives only in this tab's JavaScript memory: it survives client-side navigation,
 * disappears on refresh, and is never written to storage or sent anywhere.
 */
let last: { fileName: string; entries: CBOMEntry[] } | null = null;

export function setScoredInventory(fileName: string, entries: CBOMEntry[]) {
  last = { fileName, entries };
}

export function getScoredInventory() {
  return last;
}
