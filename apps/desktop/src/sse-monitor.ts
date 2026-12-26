import {
  type ParsedSseFrame,
  type SseFrameAccumulator,
  createSseFrameAccumulator,
  isLiveSnapshot,
  parseOfflineAnchor,
  parseSpacedQueue,
  parseSprintSnapshot,
} from "./sse-parser.js";
import type { DesktopLiveState } from "./types.js";

export { type ParsedSseFrame, type SseFrameAccumulator, createSseFrameAccumulator };

export async function fetchDesktopLiveState(
  baseUrl: string,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<DesktopLiveState> {
  const normalizedBase = baseUrl.replace(/\/+$/u, "");
  const [snapRes, todayRes, profileRes, spacedRes] = await Promise.all([
    fetchFn(`${normalizedBase}/api/events/snapshot`, { signal }),
    fetchFn(`${normalizedBase}/api/today`, { signal }),
    fetchFn(`${normalizedBase}/api/profile`, { signal }),
    fetchFn(`${normalizedBase}/api/posts?status=spaced_queue`, { signal }),
  ]);

  if (!snapRes.ok) {
    throw new Error(`Snapshot fetch failed with HTTP ${String(snapRes.status)}`);
  }

  const snapshotJson: unknown = await snapRes.json();
  if (!isLiveSnapshot(snapshotJson)) {
    throw new Error("Invalid snapshot payload from local server");
  }

  const [todayJson, profileJson, spacedJson] = await Promise.all([
    todayRes.ok ? todayRes.json().catch(() => null) : Promise.resolve(null),
    profileRes.ok ? profileRes.json().catch(() => null) : Promise.resolve(null),
    spacedRes.ok ? spacedRes.json().catch(() => null) : Promise.resolve(null),
  ]);

  return {
    snapshot: snapshotJson,
    sprint: parseSprintSnapshot(todayJson),
    offlineAnchor: parseOfflineAnchor(profileJson),
    spacedQueue: parseSpacedQueue(spacedJson),
  };
}

export interface LocalServerMonitorOptions {
  readonly baseUrl: string;
  readonly fetchFn?: typeof fetch;
  readonly reconnectDelayMs?: number;
  readonly onState: (state: DesktopLiveState) => void;
  readonly onConnectionChange?: (connected: boolean) => void;
  readonly onError?: (error: unknown) => void;
}

export interface LocalServerMonitor {
  start(): void;
  refreshNow(): Promise<DesktopLiveState | null>;
  stop(): void;
}

const REFRESH_TRIGGER_EVENTS = new Set([
  "connected",
  "audition.update",
  "breakout.alert",
  "reply_cap.updated",
  "xapi.toggle_changed",
  "db.changed",
]);

function waitWithAbort(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function pumpSseReader(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder,
  accumulator: SseFrameAccumulator,
  signal: AbortSignal,
  onTrigger: () => Promise<void>,
): Promise<void> {
  if (signal.aborted) {
    return;
  }
  const result = await reader.read();
  if (result.done || signal.aborted) {
    return;
  }
  const frames = accumulator.push(decoder.decode(result.value, { stream: true }));
  if (frames.some((frame) => REFRESH_TRIGGER_EVENTS.has(frame.event))) {
    await onTrigger();
  }
  await pumpSseReader(reader, decoder, accumulator, signal, onTrigger);
}

async function consumeSseStream(
  baseUrl: string,
  fetchFn: typeof fetch,
  signal: AbortSignal,
  onConnectionChange: ((connected: boolean) => void) | undefined,
  onTrigger: () => Promise<void>,
): Promise<void> {
  const response = await fetchFn(`${baseUrl}/api/events/stream`, {
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!response.ok || response.body === null) {
    throw new Error(`SSE stream unavailable (HTTP ${String(response.status)})`);
  }
  onConnectionChange?.(true);
  const reader = response.body.getReader();
  try {
    await pumpSseReader(reader, new TextDecoder(), createSseFrameAccumulator(), signal, onTrigger);
  } finally {
    reader.releaseLock();
    onConnectionChange?.(false);
  }
}

async function runReconnectCycle(
  signal: AbortSignal,
  attempt: number,
  baseDelayMs: number,
  connect: () => Promise<void>,
  onDisconnect: (error: unknown) => void,
): Promise<void> {
  if (signal.aborted) {
    return;
  }
  let nextAttempt = attempt;
  try {
    await connect();
    nextAttempt = 0;
  } catch (error) {
    if (!signal.aborted) {
      onDisconnect(error);
    }
  }
  if (signal.aborted) {
    return;
  }
  const incremented = nextAttempt + 1;
  const shouldContinue = await waitWithAbort(Math.min(baseDelayMs * incremented, 5000), signal);
  if (shouldContinue) {
    await runReconnectCycle(signal, incremented, baseDelayMs, connect, onDisconnect);
  }
}

async function refreshDesktopState(
  baseUrl: string,
  fetchFn: typeof fetch,
  getSignal: () => AbortSignal | undefined,
  onState: (state: DesktopLiveState) => void,
  onError: ((error: unknown) => void) | undefined,
): Promise<DesktopLiveState | null> {
  const signal = getSignal();
  if (signal?.aborted === true) {
    return null;
  }
  try {
    const state = await fetchDesktopLiveState(baseUrl, fetchFn, signal);
    onState(state);
    return state;
  } catch (error) {
    if (getSignal()?.aborted !== true) {
      onError?.(error);
    }
    return null;
  }
}

export function createLocalServerMonitor(options: LocalServerMonitorOptions): LocalServerMonitor {
  const fetchFn = options.fetchFn ?? fetch;
  const normalizedBase = options.baseUrl.replace(/\/+$/u, "");
  const baseDelay = options.reconnectDelayMs ?? 1000;
  let abortController: AbortController | null = null;
  let running = false;

  const refreshNow = () =>
    refreshDesktopState(
      normalizedBase,
      fetchFn,
      () => abortController?.signal,
      options.onState,
      options.onError,
    );

  const connectOnce = (signal: AbortSignal) =>
    consumeSseStream(normalizedBase, fetchFn, signal, options.onConnectionChange, async () => {
      await refreshNow();
    });

  return {
    start() {
      if (running) {
        return;
      }
      running = true;
      const controller = new AbortController();
      abortController = controller;
      void runReconnectCycle(
        controller.signal,
        0,
        baseDelay,
        () => connectOnce(controller.signal),
        (err) => {
          options.onConnectionChange?.(false);
          options.onError?.(err);
        },
      );
    },
    refreshNow,
    stop() {
      running = false;
      abortController?.abort();
      abortController = null;
      options.onConnectionChange?.(false);
    },
  };
}
