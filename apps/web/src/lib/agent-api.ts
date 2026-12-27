import type {
  AgentSessionRecordDto,
  AgentSessionSummaryDto,
  AgentSkillsResponseDto,
  AgentTurnSseEvent,
  CreateAgentSessionPayload,
  RunAgentTurnPayload,
  UpdateAgentSessionModelPayload,
} from "./agent-types";
import { hasAllKeys, requestJson } from "./api-client";

export const agentQueryKeys = {
  skills: ["agent", "skills"] as const,
  sessions: ["agent", "sessions"] as const,
  session: (id: string) => ["agent", "session", id] as const,
};

const isSkillsRes = (v: unknown): v is AgentSkillsResponseDto =>
  hasAllKeys(v, ["skills", "quickActions"]);
const isSessionsListRes = (
  v: unknown,
): v is { readonly sessions: readonly AgentSessionSummaryDto[] } => hasAllKeys(v, ["sessions"]);
const isSessionRes = (v: unknown): v is { readonly session: AgentSessionRecordDto } =>
  hasAllKeys(v, ["session"]);
const isDeleteSessionRes = (v: unknown): v is { readonly ok: boolean; readonly id: string } =>
  hasAllKeys(v, ["ok", "id"]);
const isAbortSessionRes = (
  v: unknown,
): v is { readonly sessionId: string; readonly aborted: boolean } =>
  hasAllKeys(v, ["sessionId", "aborted"]);

export function fetchAgentSkills(): Promise<AgentSkillsResponseDto> {
  return requestJson("/api/agent/skills", isSkillsRes);
}

export function fetchAgentSessions(): Promise<{
  readonly sessions: readonly AgentSessionSummaryDto[];
}> {
  return requestJson("/api/agent/sessions", isSessionsListRes);
}

export function createAgentSession(
  payload: CreateAgentSessionPayload = {},
): Promise<{ readonly session: AgentSessionRecordDto }> {
  return requestJson("/api/agent/sessions", isSessionRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchAgentSession(
  sessionId: string,
): Promise<{ readonly session: AgentSessionRecordDto }> {
  return requestJson(`/api/agent/sessions/${encodeURIComponent(sessionId)}`, isSessionRes);
}

export function deleteAgentSession(
  sessionId: string,
): Promise<{ readonly ok: boolean; readonly id: string }> {
  return requestJson(`/api/agent/sessions/${encodeURIComponent(sessionId)}`, isDeleteSessionRes, {
    method: "DELETE",
  });
}

export function patchAgentSessionModel(
  sessionId: string,
  payload: UpdateAgentSessionModelPayload,
): Promise<{ readonly session: AgentSessionRecordDto }> {
  return requestJson(`/api/agent/sessions/${encodeURIComponent(sessionId)}/model`, isSessionRes, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function abortAgentSession(
  sessionId: string,
): Promise<{ readonly sessionId: string; readonly aborted: boolean }> {
  return requestJson(
    `/api/agent/sessions/${encodeURIComponent(sessionId)}/abort`,
    isAbortSessionRes,
    { method: "POST" },
  );
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const asString = (v: unknown): string => (typeof v === "string" ? v : "");
const asOptionalString = (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 ? v : undefined;

function parseToolSseEvent(
  eventName: string,
  sessionId: string,
  data: Record<string, unknown>,
): AgentTurnSseEvent | null {
  const toolCallId = asString(data["toolCallId"]);
  const toolName = asString(data["toolName"]);
  if (eventName === "tool_execution_start") {
    return {
      event: "tool_execution_start",
      data: { sessionId, toolCallId, toolName, args: data["args"] },
    };
  }
  if (eventName === "tool_execution_update") {
    return {
      event: "tool_execution_update",
      data: { sessionId, toolCallId, toolName, partialResult: data["partialResult"] },
    };
  }
  if (eventName === "tool_execution_end") {
    const rawDuration = data["durationMs"];
    return {
      event: "tool_execution_end",
      data: {
        sessionId,
        toolCallId,
        toolName,
        result: data["result"],
        isError: data["isError"] === true,
        durationMs: typeof rawDuration === "number" ? rawDuration : null,
      },
    };
  }
  return null;
}

function parseSseDataEvent(
  eventName: string,
  data: Record<string, unknown>,
): AgentTurnSseEvent | null {
  const sessionId = asString(data["sessionId"]);
  if (eventName === "turn_start") return { event: "turn_start", data: { sessionId } };
  if (eventName === "text_delta") {
    return { event: "text_delta", data: { sessionId, delta: asString(data["delta"]) } };
  }
  if (eventName === "thinking_delta") {
    return { event: "thinking_delta", data: { sessionId, delta: asString(data["delta"]) } };
  }
  const toolEvent = parseToolSseEvent(eventName, sessionId, data);
  if (toolEvent !== null) return toolEvent;
  if (eventName === "turn_end") {
    const rawToolResults = data["toolResults"];
    return {
      event: "turn_end",
      data: {
        sessionId,
        message: data["message"],
        toolResults: Array.isArray(rawToolResults) ? rawToolResults : undefined,
      },
    };
  }
  if (eventName === "error") {
    return {
      event: "error",
      data: {
        sessionId: asOptionalString(data["sessionId"]),
        code: asOptionalString(data["code"]),
        reason: asOptionalString(data["reason"]),
        message: asString(data["message"]) || "Agent turn failed.",
      },
    };
  }
  return null;
}

export function parseSseFrameBlock(block: string): AgentTurnSseEvent | null {
  let eventName = "";
  const dataLines: string[] = [];
  for (const rawLine of block.split(/\r?\n/u)) {
    const line = rawLine.trimEnd();
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trimStart());
    }
  }
  if (eventName.length === 0 || dataLines.length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(dataLines.join("\n"));
    return isRecord(parsed) ? parseSseDataEvent(eventName, parsed) : null;
  } catch {
    return null;
  }
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const parsed: unknown = await res.json();
    if (isRecord(parsed) && typeof parsed["error"] === "string") {
      return parsed["error"];
    }
  } catch {
    // Ignore non-JSON error responses.
  }
  return `Agent turn request failed (${String(res.status)})`;
}

function flushSseBuffer(buffer: string, onEvent: (event: AgentTurnSseEvent) => void): string {
  const blocks = buffer.replaceAll("\r\n", "\n").split("\n\n");
  const remainder = blocks.pop() ?? "";
  for (const block of blocks) {
    const parsed = parseSseFrameBlock(block);
    if (parsed !== null) {
      onEvent(parsed);
    }
  }
  return remainder;
}

async function pumpSseReader(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  decoder: TextDecoder,
  buffer: string,
  onEvent: (event: AgentTurnSseEvent) => void,
): Promise<void> {
  const { done, value } = await reader.read();
  if (done) {
    const trailing = parseSseFrameBlock(flushSseBuffer(buffer + decoder.decode(), onEvent));
    if (trailing !== null) {
      onEvent(trailing);
    }
    return;
  }
  const nextBuffer = flushSseBuffer(buffer + decoder.decode(value, { stream: true }), onEvent);
  await pumpSseReader(reader, decoder, nextBuffer, onEvent);
}

export async function streamAgentTurn(
  sessionId: string,
  payload: RunAgentTurnPayload,
  options: {
    readonly onEvent: (event: AgentTurnSseEvent) => void;
    readonly signal?: AbortSignal;
  },
): Promise<void> {
  const res = await fetch(`/api/agent/sessions/${encodeURIComponent(sessionId)}/turns`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(payload),
    signal: options.signal,
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res));
  }
  if (res.body === null) {
    const trailing = parseSseFrameBlock(flushSseBuffer(await res.text(), options.onEvent));
    if (trailing !== null) {
      options.onEvent(trailing);
    }
    return;
  }
  const reader = res.body.getReader();
  try {
    await pumpSseReader(reader, new TextDecoder(), "", options.onEvent);
  } finally {
    reader.releaseLock();
  }
}
