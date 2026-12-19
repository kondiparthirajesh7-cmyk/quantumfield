"use client";

import { useSyncExternalStore } from "react";
import { apiHealth } from "@/lib/api";

type State = "checking" | "online" | "offline";
const POLL_MS = 30_000;

/*
 * One shared health poller for every badge on the page. The layout shows the badge in up to three
 * places (desktop sidebar, mobile top bar, open drawer); they all subscribe to this single store, so
 * the site makes one /api/health request per interval, not one per badge.
 */
let state: State = "checking";
const listeners = new Set<() => void>();
let timer: number | undefined;
let controller: AbortController | undefined;

function setState(next: State) {
  if (next === state) return;
  state = next;
  listeners.forEach((l) => l());
}

async function check() {
  controller?.abort();
  controller = new AbortController();
  const mine = controller;
  try {
    await apiHealth(mine.signal);
    setState("online");
  } catch {
    if (!mine.signal.aborted) setState("offline");
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    void check();
    timer = window.setInterval(check, POLL_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      controller?.abort();
    }
  };
}

/** The shared live-engine status (one poll for the whole page). */
export function useEngineStatus(): State {
  return useSyncExternalStore(subscribe, () => state, () => "checking" as State);
}

const STYLE: Record<State, { dot: string; text: string }> = {
  checking: { dot: "bg-qs-sidebar-muted", text: "Connecting…" },
  online: { dot: "bg-teal-400", text: "Live engine online" },
  offline: { dot: "bg-rose-400", text: "Engine offline" },
};

/** Live-engine indicator for the dark sidebar. Status is given as text, not only by the dot colour. */
export function ApiStatus({ compact = false }: { compact?: boolean }) {
  const current = useEngineStatus();
  const style = STYLE[current];

  return (
    <span
      role="status"
      title={current === "offline" ? "Start the backend: uvicorn quantumshield.api.app:app" : style.text}
      className={`flex items-center gap-2 rounded-full border border-white/10 bg-white/5 text-xs text-qs-sidebar-muted ${
        compact ? "px-2 py-1" : "px-3 py-1.5"
      }`}
    >
      <span className="relative flex h-2 w-2">
        {current === "online" ? (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-60 motion-reduce:hidden" />
        ) : null}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${style.dot}`} />
      </span>
      <span className={compact ? "sr-only sm:not-sr-only" : ""}>{style.text}</span>
    </span>
  );
}
