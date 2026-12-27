import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { ModelThinkingLevel } from "@earendil-works/pi-ai";
import { writePrivateFileAtomicSync } from "../ai/atomic-file.js";
import { isThinkingLevel } from "../ai/settings-store.js";
import { createAgentBadRequestError } from "./errors.js";
import type { AgentSessionRecord } from "./types.js";

const SESSION_ID_PATTERN = /^[a-zA-Z0-9_-]{1,80}$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPersistedAgentMessage(value: unknown): value is AgentMessage {
  if (!isRecord(value) || typeof value["timestamp"] !== "number") {
    return false;
  }
  const role = value["role"];
  if (role === "user") {
    return typeof value["content"] === "string" || Array.isArray(value["content"]);
  }
  if (role === "assistant") {
    return (
      Array.isArray(value["content"]) &&
      typeof value["api"] === "string" &&
      typeof value["provider"] === "string" &&
      typeof value["model"] === "string" &&
      typeof value["stopReason"] === "string"
    );
  }
  if (role === "toolResult") {
    return (
      typeof value["toolCallId"] === "string" &&
      typeof value["toolName"] === "string" &&
      Array.isArray(value["content"]) &&
      typeof value["isError"] === "boolean"
    );
  }
  return false;
}

export function assertValidSessionId(sessionId: string): string {
  const trimmed = sessionId.trim();
  if (!SESSION_ID_PATTERN.test(trimmed)) {
    throw createAgentBadRequestError(
      `Invalid agent session ID "${sessionId}".`,
      "invalid_session_id",
    );
  }
  return trimmed;
}

export function resolveAgentSessionsDir(dataDir: string): string {
  return join(resolve(dataDir), "agent-sessions");
}

function sessionFilePath(dataDir: string, sessionId: string): string {
  const safeId = assertValidSessionId(sessionId);
  return join(resolveAgentSessionsDir(dataDir), `${safeId}.json`);
}

function parsePersistedMessages(raw: unknown): AgentMessage[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: AgentMessage[] = [];
  for (const item of raw) {
    if (isPersistedAgentMessage(item)) {
      result.push(item);
    }
  }
  return result;
}

function parseSessionRecord(raw: unknown): AgentSessionRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = typeof raw["id"] === "string" ? raw["id"] : null;
  const title = typeof raw["title"] === "string" ? raw["title"] : null;
  const createdAt = typeof raw["createdAt"] === "string" ? raw["createdAt"] : null;
  const updatedAt = typeof raw["updatedAt"] === "string" ? raw["updatedAt"] : null;
  if (id === null || title === null || createdAt === null || updatedAt === null) {
    return null;
  }
  const rawThinking = typeof raw["thinkingLevel"] === "string" ? raw["thinkingLevel"] : "off";
  const thinkingLevel: ModelThinkingLevel = isThinkingLevel(rawThinking) ? rawThinking : "off";

  return {
    id,
    title,
    createdAt,
    updatedAt,
    providerId: typeof raw["providerId"] === "string" ? raw["providerId"] : null,
    modelId: typeof raw["modelId"] === "string" ? raw["modelId"] : null,
    thinkingLevel,
    activeSkillId: typeof raw["activeSkillId"] === "string" ? raw["activeSkillId"] : null,
    messages: parsePersistedMessages(raw["messages"]),
  };
}

export function saveAgentSession(dataDir: string, record: AgentSessionRecord): void {
  const dir = resolveAgentSessionsDir(dataDir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const filePath = sessionFilePath(dataDir, record.id);
  writePrivateFileAtomicSync(filePath, `${JSON.stringify(record, null, 2)}\n`);
}

export function loadAgentSession(dataDir: string, sessionId: string): AgentSessionRecord | null {
  const filePath = sessionFilePath(dataDir, sessionId);
  if (!existsSync(filePath)) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"));
    return parseSessionRecord(parsed);
  } catch {
    return null;
  }
}

export function listAgentSessions(dataDir: string): AgentSessionRecord[] {
  const dir = resolveAgentSessionsDir(dataDir);
  if (!existsSync(dir)) {
    return [];
  }
  const records: AgentSessionRecord[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) {
      continue;
    }
    const id = entry.name.slice(0, -5);
    if (!SESSION_ID_PATTERN.test(id)) {
      continue;
    }
    const loaded = loadAgentSession(dataDir, id);
    if (loaded !== null) {
      records.push(loaded);
    }
  }
  return records.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function deleteAgentSession(dataDir: string, sessionId: string): boolean {
  const filePath = sessionFilePath(dataDir, sessionId);
  if (!existsSync(filePath)) {
    return false;
  }
  unlinkSync(filePath);
  return true;
}
