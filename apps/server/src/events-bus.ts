import type { SqliteDatabase } from "@x-guru/core/node";

export type ServerSseEventType =
  | "connected"
  | "audition.update"
  | "breakout.alert"
  | "reply_cap.updated"
  | "xapi.toggle_changed"
  | "db.changed"
  | "ui.command";

export const AGENT_UI_COMMAND_ACTIONS = [
  "navigate",
  "stage_studio",
  "open_panel",
  "focus_item",
  "set_context",
  "notify",
] as const;

export type AgentUiCommandAction = (typeof AGENT_UI_COMMAND_ACTIONS)[number];

export interface AgentUiCommandEnvelope {
  readonly commandId: string;
  readonly action: AgentUiCommandAction;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly sessionId: string | null;
  readonly issuedAt: string;
}

const VALID_UI_ACTIONS = new Set<string>(AGENT_UI_COMMAND_ACTIONS);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidUiCommandEnvelope(value: unknown): value is AgentUiCommandEnvelope {
  if (!isPlainRecord(value)) {
    return false;
  }
  const commandId = value["commandId"];
  const action = value["action"];
  const payload = value["payload"];
  const sessionId = value["sessionId"];
  const issuedAt = value["issuedAt"];
  return (
    typeof commandId === "string" &&
    commandId.trim().length > 0 &&
    typeof action === "string" &&
    VALID_UI_ACTIONS.has(action) &&
    isPlainRecord(payload) &&
    (sessionId === null || (typeof sessionId === "string" && sessionId.trim().length > 0)) &&
    typeof issuedAt === "string" &&
    issuedAt.trim().length > 0 &&
    !Number.isNaN(Date.parse(issuedAt))
  );
}

export interface ServerSseEvent {
  readonly id: string;
  readonly event: ServerSseEventType;
  readonly timestamp: string;
  readonly data: Record<string, unknown>;
}

export type ServerEventListener = (event: ServerSseEvent) => void;

export interface CreateEventBusOptions {
  readonly getSqlite: () => SqliteDatabase | null;
  readonly now: () => Date;
  readonly pollIntervalMs?: number;
}

interface WatcherState {
  timer: ReturnType<typeof setInterval> | null;
  lastDataVersion: number | null;
}

function readDataVersion(sqlite: SqliteDatabase): number {
  const result: unknown = sqlite.pragma("data_version", { simple: true });
  return typeof result === "number" ? result : Number(result);
}

function pollSqliteDataVersion(
  getSqlite: () => SqliteDatabase | null,
  state: WatcherState,
  onChanged: (version: number) => void,
): void {
  const sqlite = getSqlite();
  if (sqlite === null || !sqlite.open) {
    return;
  }
  const version = readDataVersion(sqlite);
  if (state.lastDataVersion !== null && version !== state.lastDataVersion) {
    state.lastDataVersion = version;
    onChanged(version);
    return;
  }
  state.lastDataVersion = version;
}

function startWatcher(
  options: CreateEventBusOptions,
  state: WatcherState,
  onChanged: (version: number) => void,
): void {
  const intervalMs = options.pollIntervalMs ?? 300;
  if (state.timer !== null || intervalMs <= 0) {
    return;
  }
  const sqlite = options.getSqlite();
  if (sqlite !== null && sqlite.open) {
    state.lastDataVersion = readDataVersion(sqlite);
  }
  state.timer = setInterval(() => {
    pollSqliteDataVersion(options.getSqlite, state, onChanged);
  }, intervalMs);
  state.timer.unref();
}

function stopWatcher(state: WatcherState): void {
  if (state.timer !== null) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

function validateUiCommandOrThrow(command: AgentUiCommandEnvelope): Record<string, unknown> {
  if (!isValidUiCommandEnvelope(command)) {
    throw new Error(
      "Invalid ui.command envelope: commandId, action, payload, and issuedAt are required.",
    );
  }
  return {
    commandId: command.commandId,
    action: command.action,
    payload: command.payload,
    sessionId: command.sessionId,
    issuedAt: command.issuedAt,
  };
}

/**
 * In-process SSE event bus + lazy SQLite WAL `PRAGMA data_version` watcher.
 * The cross-process SQLite watcher ONLY runs while >= 1 SSE client is subscribed
 * and makes ZERO outbound network/X API requests.
 */
export function createServerEventBus(options: CreateEventBusOptions) {
  const listeners = new Set<ServerEventListener>();
  const state: WatcherState = { timer: null, lastDataVersion: null };
  let seq = 0;

  function publish(event: ServerSseEventType, data: Record<string, unknown>): ServerSseEvent {
    seq += 1;
    const payload: ServerSseEvent = {
      id: String(seq),
      event,
      timestamp: options.now().toISOString(),
      data,
    };
    for (const listener of listeners) {
      listener(payload);
    }
    return payload;
  }

  return {
    publish,
    publishUiCommand: (command: AgentUiCommandEnvelope): ServerSseEvent =>
      publish("ui.command", validateUiCommandOrThrow(command)),
    subscribe: (listener: ServerEventListener): (() => void) => {
      listeners.add(listener);
      startWatcher(options, state, (dataVersion) => {
        publish("db.changed", { source: "external_sqlite_process", dataVersion });
      });
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stopWatcher(state);
        }
      };
    },
    subscriberCount: () => listeners.size,
    close: () => {
      stopWatcher(state);
      listeners.clear();
    },
  };
}

export type ServerEventBus = ReturnType<typeof createServerEventBus>;
