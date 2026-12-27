import { type ParsedAgentUiCommand, parseAgentUiCommandEnvelope } from "./agent-ui-bridge-types";
import type { TranscriptMessage, TranscriptToolCall } from "./agent-types";

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readContentBlocksText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  const parts: string[] = [];
  for (const item of content) {
    if (isPlainRecord(item) && item["type"] === "text" && typeof item["text"] === "string") {
      parts.push(item["text"]);
    }
  }
  return parts.join("\n").trim();
}

export function formatToolResultText(rawResult: unknown): string {
  if (rawResult === null || rawResult === undefined) {
    return "";
  }
  if (typeof rawResult === "string") {
    return rawResult;
  }
  if (isPlainRecord(rawResult)) {
    const text = readContentBlocksText(rawResult["content"]);
    if (text.length > 0) {
      return text;
    }
    if (typeof rawResult["summary"] === "string" && rawResult["summary"].length > 0) {
      return rawResult["summary"];
    }
  }
  try {
    return JSON.stringify(rawResult, null, 2);
  } catch {
    return "[unserializable result]";
  }
}

export function extractUiCommandFromToolResult(rawResult: unknown): ParsedAgentUiCommand | null {
  if (!isPlainRecord(rawResult)) {
    return null;
  }
  const direct = parseAgentUiCommandEnvelope(rawResult["uiCommand"]);
  if (direct !== null) {
    return direct;
  }
  if (isPlainRecord(rawResult["details"])) {
    const fromDetails = parseAgentUiCommandEnvelope(rawResult["details"]["uiCommand"]);
    if (fromDetails !== null) {
      return fromDetails;
    }
  }
  const text = readContentBlocksText(rawResult["content"]);
  if (text.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(text);
      return isPlainRecord(parsed) ? parseAgentUiCommandEnvelope(parsed["uiCommand"]) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function readThinkingBlocks(content: unknown): string {
  if (!Array.isArray(content)) {
    return "";
  }
  const parts: string[] = [];
  for (const item of content) {
    if (
      isPlainRecord(item) &&
      item["type"] === "thinking" &&
      typeof item["thinking"] === "string"
    ) {
      parts.push(item["thinking"]);
    }
  }
  return parts.join("\n").trim();
}

function readToolCallsFromAssistant(content: unknown): TranscriptToolCall[] {
  if (!Array.isArray(content)) {
    return [];
  }
  const calls: TranscriptToolCall[] = [];
  for (const item of content) {
    if (
      isPlainRecord(item) &&
      item["type"] === "toolCall" &&
      typeof item["id"] === "string" &&
      typeof item["name"] === "string"
    ) {
      calls.push({
        toolCallId: item["id"],
        toolName: item["name"],
        args: item["arguments"] ?? {},
        status: "done",
        durationMs: null,
        resultText: "",
        uiCommand: null,
      });
    }
  }
  return calls;
}

function applyToolResultToMessages(
  messages: TranscriptMessage[],
  raw: Record<string, unknown>,
): void {
  const toolCallId = typeof raw["toolCallId"] === "string" ? raw["toolCallId"] : "";
  if (toolCallId.length === 0) {
    return;
  }
  const isError = raw["isError"] === true;
  const resultText = formatToolResultText(raw);
  const uiCommand = extractUiCommandFromToolResult(raw);

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg === undefined || msg.role !== "assistant") {
      continue;
    }
    const idx = msg.toolCalls.findIndex((tc) => tc.toolCallId === toolCallId);
    const existing = idx === -1 ? undefined : msg.toolCalls[idx];
    if (existing === undefined) {
      continue;
    }
    const nextCalls = [...msg.toolCalls];
    nextCalls[idx] = { ...existing, status: isError ? "error" : "done", resultText, uiCommand };
    messages[i] = { ...msg, toolCalls: nextCalls };
    return;
  }
}

function buildAssistantTranscriptItem(
  raw: Record<string, unknown>,
  index: number,
): TranscriptMessage | null {
  const text = readContentBlocksText(raw["content"]);
  const thinking = readThinkingBlocks(raw["content"]);
  const toolCalls = readToolCallsFromAssistant(raw["content"]);
  const errorMessage =
    typeof raw["errorMessage"] === "string" && raw["errorMessage"].length > 0
      ? raw["errorMessage"]
      : null;
  if (
    text.length === 0 &&
    thinking.length === 0 &&
    toolCalls.length === 0 &&
    errorMessage === null
  ) {
    return null;
  }
  return {
    id: `persisted-assistant-${String(index)}`,
    role: "assistant",
    text,
    thinking,
    toolCalls,
    errorMessage,
    isStreaming: false,
  };
}

function joinNonEmpty(a: string, b: string): string {
  if (a.length === 0) return b;
  if (b.length === 0) return a;
  return `${a}\n\n${b}`;
}

function appendOrMergeAssistant(out: TranscriptMessage[], item: TranscriptMessage): void {
  const prev = out.at(-1);
  if (prev !== undefined && prev.role === "assistant") {
    out[out.length - 1] = {
      ...prev,
      text: joinNonEmpty(prev.text, item.text),
      thinking: joinNonEmpty(prev.thinking, item.thinking),
      toolCalls: [...prev.toolCalls, ...item.toolCalls],
      errorMessage: item.errorMessage ?? prev.errorMessage,
    };
    return;
  }
  out.push(item);
}

export function parseSessionMessagesToTranscript(
  rawMessages: readonly unknown[],
): TranscriptMessage[] {
  const out: TranscriptMessage[] = [];
  for (let i = 0; i < rawMessages.length; i += 1) {
    const raw = rawMessages[i];
    if (!isPlainRecord(raw) || typeof raw["role"] !== "string") {
      continue;
    }
    if (raw["role"] === "user") {
      const text = readContentBlocksText(raw["content"]);
      if (text.length > 0) {
        out.push({
          id: `persisted-user-${String(i)}`,
          role: "user",
          text,
          thinking: "",
          toolCalls: [],
          errorMessage: null,
          isStreaming: false,
        });
      }
    } else if (raw["role"] === "assistant") {
      const item = buildAssistantTranscriptItem(raw, i);
      if (item !== null) {
        appendOrMergeAssistant(out, item);
      }
    } else if (raw["role"] === "toolResult") {
      applyToolResultToMessages(out, raw);
    }
  }
  return out;
}
