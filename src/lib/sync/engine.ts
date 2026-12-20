import type { Mutations } from "./mutations";
import { createMutations } from "./mutations";
import { createOutbox } from "./outbox";
import { createPull } from "./pull";
import { createRealtime } from "./realtime";
import type { Client, SyncDeps, SyncStatusEvent, SyncTable } from "./types";
import type { GymDB } from "../db";

type Listener = (e: SyncStatusEvent) => void;

export const PULL_RETRY_MS = [5_000, 15_000, 60_000, 300_000] as const;
const FOREGROUND_REPULL_MS = 60_000;

export interface SyncEngine {
  start(): Promise<void>;
  stop(): Promise<void>;
  drain(): Promise<{ pushed: number; failed: number }>;
  pull(): Promise<void>;
  pendingCount(): Promise<number>;
  mutations: Mutations;
  on(listener: Listener): () => void;
  db: GymDB;
  client: Client;
}

export function createSyncEngine(deps: SyncDeps): SyncEngine {
  const { client, db, log } = deps;
  const retryMs = deps.pullRetryMs ?? PULL_RETRY_MS;
  const listeners = new Set<Listener>();
  const emit = (e: SyncStatusEvent) => listeners.forEach((fn) => fn(e));

  const outbox = createOutbox({ client, db, log });
  const pullEngine = createPull({ client, db, log });
  const mutations = createMutations({
    db,
    now: deps.now,
    onChange: () => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void runDrain();
      }
    },
  });
  const realtime = createRealtime({ client, db, log });

  let running = false;
  let onlineHandler: (() => void) | null = null;

  async function runDrain() {
    const pending = await outbox.pendingCount();
    if (pending === 0) {
      emit({ kind: "idle" });
      return;
    }
    emit({ kind: "pushing", pending });
    try {
      await outbox.drain();
    } catch (err) {
      emit({ kind: "error", message: (err as Error).message });
      return;
    }
    const left = await outbox.pendingCount();
    emit(left === 0 ? { kind: "idle" } : { kind: "pushing", pending: left });
  }

  async function runPull() {
    emit({ kind: "pulling" });
    try {
      await pullEngine.pull();
    } catch (err) {
      emit({ kind: "error", message: (err as Error).message });
      throw err;
    }
    emit({ kind: "idle" });
  }

  // The first pull is what fills a fresh (or freshly cleared) device, so a
  // failure can't be the end of it: retry with backoff while sync is running.
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryAttempt = 0;

  function clearRetry() {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  }

  let inFlight: Promise<void> | null = null;
  let lastPulledAt = 0;

  function pullWithRetry(): Promise<void> {
    if (inFlight) return inFlight;
    clearRetry();
    inFlight = (async () => {
      try {
        await runPull();
        retryAttempt = 0;
        lastPulledAt = Date.now();
      } catch {
        if (!running) return;
        const delay = retryMs[Math.min(retryAttempt, retryMs.length - 1)];
        retryAttempt += 1;
        retryTimer = setTimeout(() => void pullWithRetry(), delay);
      }
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  async function resync() {
    await pullWithRetry();
    await runDrain();
  }

  let visibilityHandler: (() => void) | null = null;

  async function start() {
    if (running) return;
    running = true;
    realtime.start((_t: SyncTable) => {
      void runDrain();
    });
    await outbox.requeueErrors();
    if (typeof window !== "undefined") {
      onlineHandler = () => void resync();
      window.addEventListener("online", onlineHandler);
    }
    if (typeof document !== "undefined") {
      visibilityHandler = () => {
        if (document.visibilityState !== "visible") return;
        if (Date.now() - lastPulledAt < FOREGROUND_REPULL_MS) return;
        void resync();
      };
      document.addEventListener("visibilitychange", visibilityHandler);
    }
    await resync();
  }

  async function stop() {
    if (!running) return;
    running = false;
    clearRetry();
    retryAttempt = 0;
    lastPulledAt = 0;
    if (onlineHandler && typeof window !== "undefined") {
      window.removeEventListener("online", onlineHandler);
      onlineHandler = null;
    }
    if (visibilityHandler && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
    }
    await realtime.stop();
  }

  return {
    start,
    stop,
    drain: () => outbox.drain(),
    pull: runPull,
    pendingCount: () => outbox.pendingCount(),
    mutations,
    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    db,
    client,
  };
}

export type { SyncStatusEvent, Logger } from "./types";
