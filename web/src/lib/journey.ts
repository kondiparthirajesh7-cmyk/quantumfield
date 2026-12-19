"use client";

import { useSyncExternalStore } from "react";

/*
 * Session-only journey progress: which modules this visitor has opened in this browser tab.
 * Stored in sessionStorage (cleared when the tab closes), never sent anywhere. Every read and write is
 * guarded: in a private window or with storage blocked, progress simply isn't remembered.
 */

const KEY = "qs-journey-visited";
const EMPTY: readonly string[] = [];
const listeners = new Set<() => void>();
let cache: readonly string[] | null = null;

function read(): readonly string[] {
  if (cache) return cache;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: readonly string[]) {
  cache = next;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: keep the in-memory copy for this page view.
  }
  listeners.forEach((l) => l());
}

export function markVisited(href: string) {
  const current = read();
  if (!current.includes(href)) write([...current, href]);
}

export function resetJourney() {
  write([]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Visited module hrefs for this session (empty during server render). */
export function useVisited(): readonly string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
