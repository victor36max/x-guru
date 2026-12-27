import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BeforeToolCallContext, StreamFn } from "@earendil-works/pi-agent-core";
import {
  type Api,
  type AssistantMessage,
  type Model,
  createAssistantMessageEventStream,
  getSystemMessageText,
} from "@earendil-works/pi-ai";
import type { XguruAgentTool } from "./index.js";

export { makeMockXApiFetch } from "./test-xapi-mock.js";

export const FIXED_NOW = () => new Date("2026-12-26T12:00:00.000Z");

export const EMPTY_USAGE = {
  input: 10,
  output: 20,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 30,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

export function createTempDirTracker(prefix: string) {
  const dirs: string[] = [];
  return {
    make: (customPrefix = prefix): string => {
      const dir = mkdtempSync(join(tmpdir(), customPrefix));
      dirs.push(dir);
      return dir;
    },
    cleanup: () => {
      while (dirs.length > 0) {
        const dir = dirs.pop();
        if (dir !== undefined) {
          rmSync(dir, { recursive: true, force: true });
        }
      }
    },
  };
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = v;
    }
    return out;
  }
  throw new Error("Expected a JSON object record.");
}

export function getNestedId(obj: Record<string, unknown>, key: string): string {
  const nested = asRecord(obj[key]);
  const id = nested["id"];
  if (typeof id !== "string" || id.length === 0) {
    throw new Error(`Expected non-empty ${key}.id string.`);
  }
  return id;
}

export async function readJsonRecord(res: Response): Promise<Record<string, unknown>> {
  const raw: unknown = await res.json();
  return asRecord(raw);
}

export async function execTool(tools: readonly XguruAgentTool[], name: string, args: unknown = {}) {
  const tool = tools.find((t) => t.name === name);
  if (tool === undefined) {
    throw new Error(`Tool "${name}" not found.`);
  }
  const result = await tool.execute(`call-${name}`, args);
  const text = result.content[0]?.type === "text" ? result.content[0].text : "{}";
  const raw: unknown = JSON.parse(text);
  return { isError: result.isError === true, details: result.details, parsed: asRecord(raw) };
}

export interface ParsedSseEvent {
  readonly id?: string;
  readonly event: string;
  readonly data: Record<string, unknown>;
}

export function parseSseStreamText(raw: string): ParsedSseEvent[] {
  const events: ParsedSseEvent[] = [];
  for (const block of raw.split(/\r?\n\r?\n/u)) {
    const trimmed = block.trim();
    if (trimmed.length === 0) {
      continue;
    }
    let id: string | undefined;
    let event = "message";
    const dataLines: string[] = [];
    for (const line of trimmed.split(/\r?\n/u)) {
      if (line.startsWith("id:")) {
        id = line.slice(3).trim();
      } else if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      const parsed: unknown = JSON.parse(dataLines.join("\n"));
      events.push({ id, event, data: asRecord(parsed) });
    }
  }
  return events;
}

function pushToolUseTurn(
  stream: ReturnType<typeof createAssistantMessageEventStream>,
  model: Model<Api>,
) {
  const toolCall = {
    type: "toolCall" as const,
    id: "tc-1",
    name: "xguru_playbook_index",
    arguments: {},
  };
  const partial: AssistantMessage = {
    role: "assistant",
    content: [{ type: "thinking", thinking: "" }, { type: "text", text: "" }, toolCall],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: EMPTY_USAGE,
    stopReason: "toolUse",
    timestamp: Date.now(),
  };
  stream.push({ type: "start", partial });
  stream.push({ type: "thinking_start", contentIndex: 0, partial });
  stream.push({ type: "thinking_delta", contentIndex: 0, delta: "Checking playbook...", partial });
  stream.push({ type: "thinking_end", contentIndex: 0, content: "Checking playbook...", partial });
  stream.push({ type: "toolcall_start", contentIndex: 2, partial });
  stream.push({ type: "toolcall_end", contentIndex: 2, toolCall, partial });
  stream.push({
    type: "done",
    reason: "toolUse",
    message: {
      ...partial,
      content: [{ type: "thinking", thinking: "Checking playbook..." }, toolCall],
    },
  });
}

function pushFinalTextTurn(
  stream: ReturnType<typeof createAssistantMessageEventStream>,
  model: Model<Api>,
  text: string,
) {
  const finalMsg: AssistantMessage = {
    role: "assistant",
    content: [{ type: "text", text }],
    api: model.api,
    provider: model.provider,
    model: model.id,
    usage: EMPTY_USAGE,
    stopReason: "stop",
    timestamp: Date.now(),
  };
  stream.push({ type: "start", partial: finalMsg });
  stream.push({ type: "text_start", contentIndex: 0, partial: finalMsg });
  stream.push({ type: "text_delta", contentIndex: 0, delta: text, partial: finalMsg });
  stream.push({ type: "text_end", contentIndex: 0, content: text, partial: finalMsg });
  stream.push({ type: "done", reason: "stop", message: finalMsg });
}

export function createTextAndToolFakeStreamFn(capturedSystemPrompts: string[]): StreamFn {
  let callCount = 0;
  return (model, context) => {
    const firstMsg = context.messages[0];
    if (firstMsg !== undefined && firstMsg.role === "system") {
      capturedSystemPrompts.push(getSystemMessageText(firstMsg));
    }
    const stream = createAssistantMessageEventStream();
    callCount += 1;
    const isFirst = callCount === 1;
    queueMicrotask(() => {
      if (isFirst) {
        pushToolUseTurn(stream, model);
      } else {
        pushFinalTextTurn(stream, model, "All 27 chapters loaded for your stage.");
      }
    });
    return stream;
  };
}

export interface CapturedTurnCall {
  readonly prompt: string;
  readonly lastUserText: string;
}

function extractUserMessageText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .map((part: unknown) => {
      if (typeof part !== "object" || part === null) {
        return "";
      }
      const rec = asRecord(part);
      return rec["type"] === "text" && typeof rec["text"] === "string" ? rec["text"] : "";
    })
    .join("");
}

export function createCaptureTurnStreamFn(captured: CapturedTurnCall[]): StreamFn {
  return (model, context) => {
    const firstMsg = context.messages[0];
    const prompt =
      firstMsg !== undefined && firstMsg.role === "system" ? getSystemMessageText(firstMsg) : "";
    const userMsgs = context.messages.filter((m) => m.role === "user");
    const lastUser = userMsgs.at(-1);
    const lastUserText = lastUser === undefined ? "" : extractUserMessageText(lastUser.content);
    captured.push({ prompt, lastUserText });
    const stream = createAssistantMessageEventStream();
    queueMicrotask(() => {
      pushFinalTextTurn(stream, model, "Acknowledged.");
    });
    return stream;
  };
}

export function createSlowAbortStreamFn(): {
  readonly streamFn: StreamFn;
  readonly streamStarted: Promise<void>;
} {
  let resolveStarted: (() => void) | null = null;
  const streamStarted = new Promise<void>((resolve) => {
    resolveStarted = resolve;
  });
  const streamFn: StreamFn = (model, _context, options) => {
    const stream = createAssistantMessageEventStream();
    queueMicrotask(() => {
      const partial: AssistantMessage = {
        role: "assistant",
        content: [{ type: "text", text: "" }],
        api: model.api,
        provider: model.provider,
        model: model.id,
        usage: EMPTY_USAGE,
        stopReason: "aborted",
        errorMessage: "Aborted by user",
        timestamp: Date.now(),
      };
      stream.push({ type: "start", partial });
      stream.push({ type: "text_start", contentIndex: 0, partial });
      stream.push({ type: "text_delta", contentIndex: 0, delta: "Working...", partial });
      resolveStarted?.();
      const onAbort = () => {
        stream.push({ type: "error", reason: "aborted", error: partial });
      };
      if (options?.signal?.aborted === true) {
        onAbort();
      } else {
        options?.signal?.addEventListener("abort", onAbort, { once: true });
      }
    });
    return stream;
  };
  return { streamFn, streamStarted };
}

export function makeFakeBeforeToolCtx(name: string, args: unknown): BeforeToolCallContext {
  return {
    assistantMessage: {
      role: "assistant",
      content: [],
      api: "openai-completions",
      provider: "test",
      model: "test",
      usage: EMPTY_USAGE,
      stopReason: "toolUse",
      timestamp: Date.now(),
    },
    toolCall: { type: "toolCall", id: "tc-bad", name, arguments: {} },
    args,
    context: { messages: [] },
  };
}
