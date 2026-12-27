import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { resolveDataDir } from "@x-guru/core/node";
import type { ServerContext } from "../context.js";
import {
  deleteAgentSession,
  listAgentSessions,
  loadAgentSession,
  saveAgentSession,
} from "./session-store.js";
import { CH16_QUICK_ACTIONS, loadRobotSkills, toSkillSummaryDto } from "./skills.js";
import { resolveExplicitModelSelection, toSessionSummary } from "./sse-mapper.js";
import {
  type XguruAgentTool,
  createAllXguruAgentTools,
  createStatelessXguruAgentTools,
} from "./tools/index.js";
import {
  type AgentServiceState,
  applySessionModelPatch,
  executeSessionTurn,
} from "./turn-runner.js";
import type {
  AgentModelSelection,
  AgentServiceOptions,
  AgentSessionRecord,
  AgentSessionSummaryDto,
  AgentTurnSseEvent,
  Ch16QuickActionDto,
  CreateAgentSessionInput,
  RobotSkillDescriptor,
  RobotSkillSummaryDto,
  RunAgentTurnInput,
  UpdateAgentSessionModelInput,
} from "./types.js";

export interface AgentSessionService {
  readonly getTools: () => readonly XguruAgentTool[];
  readonly listSkills: () => {
    readonly skills: readonly RobotSkillSummaryDto[];
    readonly quickActions: readonly Ch16QuickActionDto[];
  };
  readonly listSessions: () => readonly AgentSessionSummaryDto[];
  readonly createSession: (input?: CreateAgentSessionInput) => AgentSessionRecord;
  readonly getSession: (sessionId: string) => AgentSessionRecord | null;
  readonly deleteSession: (sessionId: string) => boolean;
  readonly updateSessionModel: (
    sessionId: string,
    patch: UpdateAgentSessionModelInput,
  ) => Promise<AgentSessionRecord>;
  readonly assertModelSelection: (selection: AgentModelSelection) => void;
  readonly abortSession: (sessionId: string) => {
    readonly sessionId: string;
    readonly aborted: boolean;
  };
  readonly runTurn: (
    sessionId: string,
    input: RunAgentTurnInput,
    onEvent: (event: AgentTurnSseEvent) => Promise<void> | void,
    abortSignal?: AbortSignal,
  ) => Promise<AgentSessionRecord>;
  readonly close: () => void;
}

function createNewSessionRecord(
  state: AgentServiceState,
  input: CreateAgentSessionInput,
): AgentSessionRecord {
  const defaults = state.ctx.getAi().getDefaults();
  const nowIso = state.ctx.now().toISOString();
  const trimmedTitle = input.title?.trim() ?? "";
  const record: AgentSessionRecord = {
    id: `ag_${randomUUID().replaceAll("-", "").slice(0, 16)}`,
    title: trimmedTitle.length > 0 ? trimmedTitle : "New Ask Agent Session",
    createdAt: nowIso,
    updatedAt: nowIso,
    providerId: input.providerId ?? defaults.providerId,
    modelId: input.modelId ?? defaults.modelId,
    thinkingLevel: input.thinkingLevel ?? defaults.thinkingLevel,
    activeSkillId: input.skillId ?? null,
    messages: [],
  };
  saveAgentSession(state.getDataDir(), record);
  state.ctx.emitMutation("agent_sessions", "create", record.id);
  return record;
}

function buildAgentState(ctx: ServerContext, options: AgentServiceOptions): AgentServiceState {
  let cachedSkills: readonly RobotSkillDescriptor[] | null = null;
  const getDataDir = (): string =>
    ctx.dataDir !== undefined && ctx.dataDir.trim().length > 0
      ? resolve(ctx.dataDir.trim())
      : resolve(resolveDataDir(ctx.env));
  const toolDeps = { ctx, getDataDir };
  const statelessTools = createStatelessXguruAgentTools(toolDeps);
  return {
    ctx,
    activeAgents: new Map(),
    statelessTools,
    tools: createAllXguruAgentTools(toolDeps),
    effectiveStreamFn:
      options.streamFn ??
      ((model, context, opts) => ctx.getAi().models.streamSimple(model, context, opts)),
    hasInjectedStreamFn: options.streamFn !== undefined,
    getDataDir,
    getSkills: () => {
      cachedSkills ??= loadRobotSkills(options.skillsDir, ctx.env);
      return cachedSkills;
    },
  };
}

export function createAgentSessionService(
  ctx: ServerContext,
  options: AgentServiceOptions = {},
): AgentSessionService {
  const state = buildAgentState(ctx, options);
  const abortSession = (sessionId: string) => {
    const agent = state.activeAgents.get(sessionId);
    if (agent === undefined) {
      return { sessionId, aborted: false };
    }
    agent.abort();
    return { sessionId, aborted: true };
  };

  return {
    getTools: () => state.tools,
    listSkills: () => ({
      skills: state.getSkills().map((skill) => toSkillSummaryDto(skill)),
      quickActions: CH16_QUICK_ACTIONS,
    }),
    listSessions: () =>
      listAgentSessions(state.getDataDir()).map((record) =>
        toSessionSummary(record, state.activeAgents.has(record.id)),
      ),
    createSession: (input = {}) => createNewSessionRecord(state, input),
    getSession: (sessionId) => loadAgentSession(state.getDataDir(), sessionId),
    deleteSession: (sessionId) => {
      abortSession(sessionId);
      const deleted = deleteAgentSession(state.getDataDir(), sessionId);
      if (deleted) {
        ctx.emitMutation("agent_sessions", "delete", sessionId);
      }
      return deleted;
    },
    updateSessionModel: (sessionId, patch) => applySessionModelPatch(state, sessionId, patch),
    assertModelSelection: (selection) => {
      resolveExplicitModelSelection(ctx, selection, state.hasInjectedStreamFn);
    },
    abortSession,
    runTurn: (sessionId, input, onEvent, signal) =>
      executeSessionTurn(state, sessionId, input, onEvent, signal),
    close: () => {
      for (const agent of state.activeAgents.values()) {
        agent.abort();
      }
      state.activeAgents.clear();
    },
  };
}
