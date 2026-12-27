import type { AgentEvent } from "@earendil-works/pi-agent-core";
import type { Api, AssistantMessageEvent, Model } from "@earendil-works/pi-ai";
import type { ServerContext } from "../context.js";
import { createAgentBadRequestError, createAgentProviderNotConfiguredError } from "./errors.js";
import type {
  AgentModelSelection,
  AgentSessionRecord,
  AgentSessionSummaryDto,
  AgentTurnSseEvent,
} from "./types.js";

function buildFallbackSyntheticModel(providerId: string, modelId: string): Model<Api> {
  return {
    id: modelId,
    name: modelId,
    api: "openai-completions",
    provider: providerId,
    baseUrl: "http://127.0.0.1:0",
    reasoning: true,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 4096,
  };
}

export function toSessionSummary(
  record: AgentSessionRecord,
  isRunning: boolean,
): AgentSessionSummaryDto {
  return {
    id: record.id,
    title: record.title,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    providerId: record.providerId,
    modelId: record.modelId,
    thinkingLevel: record.thinkingLevel,
    activeSkillId: record.activeSkillId,
    messageCount: record.messages.length,
    isRunning,
  };
}

export function deriveAutoSessionTitle(existingTitle: string, message: string): string {
  if (existingTitle !== "New Ask Agent Session" && existingTitle.trim().length > 0) {
    return existingTitle;
  }
  const singleLine = message.replaceAll(/\s+/gu, " ").trim();
  if (singleLine.length === 0) {
    return "Ask Agent Session";
  }
  return singleLine.length > 64 ? `${singleLine.slice(0, 61)}...` : singleLine;
}

export function resolveExplicitModelSelection(
  ctx: ServerContext,
  override: AgentModelSelection,
  hasInjectedStreamFn: boolean,
): Model<Api> {
  const ai = ctx.getAi();
  const found = ai.models.getModel(ai.resolveProviderId(override.providerId), override.modelId);
  if (found !== undefined) {
    return found;
  }
  if (hasInjectedStreamFn) {
    return buildFallbackSyntheticModel(override.providerId, override.modelId);
  }
  throw createAgentBadRequestError(
    `Model "${override.providerId}/${override.modelId}" is not available in configured providers.`,
    "invalid_model",
  );
}

export async function resolveTargetModel(
  ctx: ServerContext,
  override: AgentModelSelection | undefined,
  session: AgentSessionRecord,
  hasInjectedStreamFn: boolean,
): Promise<Model<Api>> {
  if (override !== undefined) {
    return resolveExplicitModelSelection(ctx, override, hasInjectedStreamFn);
  }

  const ai = ctx.getAi();
  const defaults = ai.getDefaults();
  const lookup = (providerId: string | null, modelId: string | null): Model<Api> | undefined =>
    providerId === null || modelId === null
      ? undefined
      : ai.models.getModel(ai.resolveProviderId(providerId), modelId);

  const resolved =
    lookup(session.providerId, session.modelId) ??
    lookup(defaults.providerId, defaults.modelId) ??
    (await ai.models.getAvailable())[0];
  if (resolved !== undefined) {
    return resolved;
  }
  if (hasInjectedStreamFn) {
    return buildFallbackSyntheticModel(
      session.providerId ?? defaults.providerId ?? "test-provider",
      session.modelId ?? defaults.modelId ?? "test-model",
    );
  }
  throw createAgentProviderNotConfiguredError();
}

function mapAssistantMessageEventToSse(
  ae: AssistantMessageEvent,
  sessionId: string,
): AgentTurnSseEvent | null {
  if (ae.type === "text_delta") {
    return {
      event: "text_delta",
      data: { sessionId, contentIndex: ae.contentIndex, delta: ae.delta },
    };
  }
  if (ae.type === "thinking_delta") {
    return {
      event: "thinking_delta",
      data: { sessionId, contentIndex: ae.contentIndex, delta: ae.delta },
    };
  }
  if (ae.type === "error") {
    return {
      event: "error",
      data: {
        sessionId,
        reason: ae.reason,
        message: ae.error.errorMessage ?? `Agent stream ended with ${ae.reason}.`,
      },
    };
  }
  return null;
}

function mapToolEventToSse(
  event: Extract<
    AgentEvent,
    { type: "tool_execution_start" | "tool_execution_update" | "tool_execution_end" }
  >,
  sessionId: string,
): AgentTurnSseEvent {
  if (event.type === "tool_execution_start") {
    return {
      event: "tool_execution_start",
      data: { sessionId, toolCallId: event.toolCallId, toolName: event.toolName, args: event.args },
    };
  }
  if (event.type === "tool_execution_update") {
    return {
      event: "tool_execution_update",
      data: {
        sessionId,
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        partialResult: event.partialResult,
      },
    };
  }
  return {
    event: "tool_execution_end",
    data: {
      sessionId,
      toolCallId: event.toolCallId,
      toolName: event.toolName,
      result: event.result,
      isError: event.isError,
      durationMs: event.durationMs ?? null,
    },
  };
}

export function mapAgentEventToSse(event: AgentEvent, sessionId: string): AgentTurnSseEvent | null {
  if (event.type === "turn_start") {
    return { event: "turn_start", data: { sessionId } };
  }
  if (event.type === "message_update") {
    return mapAssistantMessageEventToSse(event.assistantMessageEvent, sessionId);
  }
  if (
    event.type === "tool_execution_start" ||
    event.type === "tool_execution_update" ||
    event.type === "tool_execution_end"
  ) {
    return mapToolEventToSse(event, sessionId);
  }
  if (event.type === "turn_end") {
    return {
      event: "turn_end",
      data: { sessionId, message: event.message, toolResults: event.toolResults },
    };
  }
  return null;
}
