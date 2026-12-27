import { Agent, type StreamFn } from "@earendil-works/pi-agent-core";
import type { ServerContext } from "../context.js";
import {
  createAgentBadRequestError,
  createAgentConflictError,
  createAgentNotFoundError,
} from "./errors.js";
import { evaluateAgentBeforeToolCall } from "./policy.js";
import { buildStageAwareSystemPrompt } from "./prompt.js";
import { loadAgentSession, saveAgentSession } from "./session-store.js";
import { resolveInvokedSkill } from "./skills.js";
import { deriveAutoSessionTitle, mapAgentEventToSse, resolveTargetModel } from "./sse-mapper.js";
import { type XguruAgentTool, createUiAgentTools } from "./tools/index.js";
import type {
  AgentSessionRecord,
  AgentTurnSseEvent,
  RobotSkillDescriptor,
  RunAgentTurnInput,
  UpdateAgentSessionModelInput,
} from "./types.js";

export interface AgentServiceState {
  readonly ctx: ServerContext;
  readonly activeAgents: Map<string, Agent>;
  readonly statelessTools: readonly XguruAgentTool[];
  readonly tools: readonly XguruAgentTool[];
  readonly effectiveStreamFn: StreamFn;
  readonly hasInjectedStreamFn: boolean;
  readonly getDataDir: () => string;
  readonly getSkills: () => readonly RobotSkillDescriptor[];
}

function assertCompleteModelPatch(
  patch: UpdateAgentSessionModelInput,
  existing: AgentSessionRecord,
  nextProviderId: string | null,
  nextModelId: string | null,
): { readonly providerId: string; readonly modelId: string } {
  const switchedProviderWithoutModel =
    patch.providerId !== undefined &&
    patch.modelId === undefined &&
    patch.providerId !== existing.providerId;
  if (nextProviderId === null || nextModelId === null || switchedProviderWithoutModel) {
    throw createAgentBadRequestError(
      "Both providerId and modelId are required when changing the model.",
      "invalid_model_patch",
    );
  }
  return { providerId: nextProviderId, modelId: nextModelId };
}

export async function applySessionModelPatch(
  state: AgentServiceState,
  sessionId: string,
  patch: UpdateAgentSessionModelInput,
): Promise<AgentSessionRecord> {
  const existing = loadAgentSession(state.getDataDir(), sessionId);
  if (existing === null) {
    throw createAgentNotFoundError(sessionId);
  }
  const nextProviderId = patch.providerId ?? existing.providerId;
  const nextModelId = patch.modelId ?? existing.modelId;
  const nextThinking: AgentSessionRecord["thinkingLevel"] =
    patch.thinkingLevel ?? existing.thinkingLevel;

  const running = state.activeAgents.get(sessionId);
  if (patch.providerId !== undefined || patch.modelId !== undefined) {
    const target = assertCompleteModelPatch(patch, existing, nextProviderId, nextModelId);
    const resolvedModel = await resolveTargetModel(
      state.ctx,
      target,
      existing,
      state.hasInjectedStreamFn,
    );
    if (running !== undefined) {
      running.state.model = resolvedModel;
    }
  }
  if (running !== undefined && patch.thinkingLevel !== undefined) {
    running.state.thinkingLevel = nextThinking;
  }

  const updated: AgentSessionRecord = {
    ...existing,
    providerId: nextProviderId,
    modelId: nextModelId,
    thinkingLevel: nextThinking,
    updatedAt: state.ctx.now().toISOString(),
  };
  saveAgentSession(state.getDataDir(), updated);
  state.ctx.emitMutation("agent_sessions", "update_model", updated.id);
  return updated;
}

function buildTurnEndErrorEvent(
  evt: Parameters<Parameters<Agent["subscribe"]>[0]>[0],
  sessionId: string,
): AgentTurnSseEvent | null {
  if (
    evt.type === "turn_end" &&
    evt.message.role === "assistant" &&
    (evt.message.stopReason === "aborted" || evt.message.stopReason === "error")
  ) {
    return {
      event: "error",
      data: {
        sessionId,
        reason: evt.message.stopReason,
        message: evt.message.errorMessage ?? `Agent turn ${evt.message.stopReason}.`,
      },
    };
  }
  return null;
}

async function streamPromptOnAgent(
  state: AgentServiceState,
  sessionId: string,
  agent: Agent,
  cleanedMessage: string,
  onEvent: (event: AgentTurnSseEvent) => Promise<void> | void,
  abortSignal?: AbortSignal,
): Promise<void> {
  state.activeAgents.set(sessionId, agent);
  const onExternalAbort = () => {
    agent.abort();
  };
  abortSignal?.addEventListener("abort", onExternalAbort, { once: true });
  let emittedErrorEvent = false;
  const unsubscribe = agent.subscribe(async (evt) => {
    const stopError = emittedErrorEvent ? null : buildTurnEndErrorEvent(evt, sessionId);
    if (stopError !== null) {
      emittedErrorEvent = true;
      await onEvent(stopError);
    }
    const mapped = mapAgentEventToSse(evt, sessionId);
    if (mapped !== null) {
      if (mapped.event === "error") {
        emittedErrorEvent = true;
      }
      await onEvent(mapped);
    }
  });
  try {
    await agent.prompt(cleanedMessage);
  } catch (error) {
    if (!emittedErrorEvent) {
      const message = error instanceof Error ? error.message : String(error);
      await onEvent({ event: "error", data: { sessionId, reason: "error", message } });
    }
  } finally {
    unsubscribe();
    abortSignal?.removeEventListener("abort", onExternalAbort);
    state.activeAgents.delete(sessionId);
  }
}

function buildConfiguredAgent(
  state: AgentServiceState,
  sessionId: string,
  existing: AgentSessionRecord,
  systemPrompt: string,
  model: Awaited<ReturnType<typeof resolveTargetModel>>,
  thinkingLevel: AgentSessionRecord["thinkingLevel"],
): Agent {
  return new Agent({
    sessionId,
    streamFn: state.effectiveStreamFn,
    initialState: {
      systemPrompt,
      model,
      thinkingLevel,
      tools: [...state.statelessTools, ...createUiAgentTools({ ctx: state.ctx, sessionId })],
      messages: existing.messages.filter((m) => m.role !== "system"),
    },
    beforeToolCall: (beforeCtx) =>
      Promise.resolve(evaluateAgentBeforeToolCall(beforeCtx, state.getDataDir)),
    missingToolError: (toolCall) =>
      `HITL policy blocked unavailable tool "${toolCall.name}": only registered read-only/HITL xguru_* tools are permitted (zero shell, filesystem, or autonomous X write tools).`,
  });
}

export async function executeSessionTurn(
  state: AgentServiceState,
  sessionId: string,
  input: RunAgentTurnInput,
  onEvent: (event: AgentTurnSseEvent) => Promise<void> | void,
  abortSignal?: AbortSignal,
): Promise<AgentSessionRecord> {
  const existing = loadAgentSession(state.getDataDir(), sessionId);
  if (existing === null) {
    throw createAgentNotFoundError(sessionId);
  }
  if (state.activeAgents.has(sessionId)) {
    throw createAgentConflictError(`Agent session "${sessionId}" already has an active turn.`);
  }
  const skills = state.getSkills();
  const { skill: invokedSkill, cleanedMessage } = resolveInvokedSkill(
    skills,
    input.skillId,
    input.message,
    existing.activeSkillId,
  );
  const model = await resolveTargetModel(
    state.ctx,
    input.modelOverride,
    existing,
    state.hasInjectedStreamFn,
  );
  const thinkingLevel = input.thinkingLevel ?? existing.thinkingLevel;
  const prompt = buildStageAwareSystemPrompt({
    ctx: state.ctx,
    skills,
    activeSkill: invokedSkill,
    turnContext: input.context,
  });
  const agent = buildConfiguredAgent(state, sessionId, existing, prompt, model, thinkingLevel);
  await streamPromptOnAgent(state, sessionId, agent, cleanedMessage, onEvent, abortSignal);
  const updated: AgentSessionRecord = {
    ...existing,
    title: deriveAutoSessionTitle(existing.title, cleanedMessage),
    updatedAt: state.ctx.now().toISOString(),
    providerId: model.provider,
    modelId: model.id,
    thinkingLevel,
    activeSkillId: invokedSkill?.id ?? existing.activeSkillId,
    messages: agent.state.messages.filter((m) => m.role !== "system"),
  };
  saveAgentSession(state.getDataDir(), updated);
  state.ctx.emitMutation("agent_sessions", "turn_end", updated.id);
  return updated;
}
