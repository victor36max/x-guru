import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import {
  type AgentTurnContextPayload,
  type AgentTurnSseEvent,
  type TranscriptMessage,
  abortAgentSession,
  agentQueryKeys,
  createAgentSession,
  dispatchAgentUiCommand,
  extractUiCommandFromToolResult,
  queryKeys,
  streamAgentTurn,
} from "../../lib";
import type { ModelPickerValue } from "../model-picker";
import { applySseEventToTranscript } from "./agent-stream-state";

export interface TurnExecutionParams {
  readonly prompt: string;
  readonly skillId?: string;
  readonly context?: AgentTurnContextPayload;
  readonly sessionTitle?: string;
  readonly forceNewSession?: boolean;
}

interface TurnRunnerDeps {
  readonly activeSessionId: string | null;
  readonly setActiveSessionId: (id: string | null) => void;
  readonly setMessages: React.Dispatch<React.SetStateAction<TranscriptMessage[]>>;
  readonly setIsStreaming: (v: boolean) => void;
  readonly setBannerError: (v: string | null) => void;
  readonly modelValue: ModelPickerValue;
  readonly activeSkillId: string | null;
  readonly currentPath: string;
  readonly queryClient: QueryClient;
}

function invalidateAfterTurn(queryClient: QueryClient, sessionId: string) {
  void queryClient.invalidateQueries({ queryKey: agentQueryKeys.sessions });
  void queryClient.invalidateQueries({ queryKey: agentQueryKeys.session(sessionId) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.stories });
  void queryClient.invalidateQueries({ queryKey: queryKeys.interviews });
  void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
  void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
  void queryClient.invalidateQueries({ queryKey: queryKeys.today });
}

function buildPendingTurnMessages(
  userId: string,
  assistantId: string,
  prompt: string,
): readonly TranscriptMessage[] {
  return [
    {
      id: userId,
      role: "user",
      text: prompt,
      thinking: "",
      toolCalls: [],
      errorMessage: null,
      isStreaming: false,
    },
    {
      id: assistantId,
      role: "assistant",
      text: "",
      thinking: "",
      toolCalls: [],
      errorMessage: null,
      isStreaming: true,
    },
  ];
}

async function ensureSessionId(
  deps: TurnRunnerDeps,
  params: TurnExecutionParams,
): Promise<string | null> {
  if (params.forceNewSession !== true && deps.activeSessionId !== null) {
    return deps.activeSessionId;
  }
  try {
    const created = await createAgentSession({
      title: params.sessionTitle,
      providerId: deps.modelValue.providerId ?? undefined,
      modelId: deps.modelValue.modelId ?? undefined,
      thinkingLevel: deps.modelValue.thinkingLevel,
      skillId: params.skillId ?? deps.activeSkillId ?? undefined,
    });
    deps.setActiveSessionId(created.session.id);
    void deps.queryClient.invalidateQueries({ queryKey: agentQueryKeys.sessions });
    return created.session.id;
  } catch (err) {
    deps.setBannerError(err instanceof Error ? err.message : "Could not start agent session.");
    return null;
  }
}

function buildTurnPayload(deps: TurnRunnerDeps, params: TurnExecutionParams, prompt: string) {
  const workspaceFallback = deps.currentPath === "/" ? "today" : deps.currentPath.slice(1);
  return {
    message: prompt,
    skillId: params.skillId ?? deps.activeSkillId ?? undefined,
    context: params.context ?? { workspace: workspaceFallback },
    modelOverride:
      deps.modelValue.providerId !== null && deps.modelValue.modelId !== null
        ? { providerId: deps.modelValue.providerId, modelId: deps.modelValue.modelId }
        : undefined,
    thinkingLevel: deps.modelValue.thinkingLevel,
  };
}

function resolveTurnError(err: unknown): string {
  if (err instanceof Error && err.name === "AbortError") {
    return "Stopped by user.";
  }
  return err instanceof Error ? err.message : "Agent turn failed.";
}

async function executeTurnStream(
  deps: TurnRunnerDeps,
  params: TurnExecutionParams,
  prompt: string,
  sessionId: string,
  abortRef: React.RefObject<AbortController | null>,
): Promise<void> {
  const stamp = String(Date.now());
  const assistantId = `assistant-${stamp}`;
  const pair = buildPendingTurnMessages(`user-${stamp}`, assistantId, prompt);
  deps.setMessages((prev) => [...(params.forceNewSession === true ? [] : prev), ...pair]);
  const controller = new AbortController();
  abortRef.current = controller;
  deps.setIsStreaming(true);

  const handleEvent = (evt: AgentTurnSseEvent) => {
    if (evt.event === "tool_execution_end") {
      const uiCmd = extractUiCommandFromToolResult(evt.data.result);
      if (uiCmd !== null) dispatchAgentUiCommand(uiCmd);
    }
    deps.setMessages((prev) => applySseEventToTranscript(prev, assistantId, evt));
  };

  try {
    await streamAgentTurn(sessionId, buildTurnPayload(deps, params, prompt), {
      onEvent: handleEvent,
      signal: controller.signal,
    });
  } catch (err) {
    deps.setMessages((prev) =>
      applySseEventToTranscript(prev, assistantId, {
        event: "error",
        data: { message: resolveTurnError(err) },
      }),
    );
  } finally {
    abortRef.current = null;
    deps.setIsStreaming(false);
    deps.setMessages((prev) =>
      prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m)),
    );
    invalidateAfterTurn(deps.queryClient, sessionId);
  }
}

export function useAgentTurnRunner(deps: TurnRunnerDeps) {
  const abortRef = useRef<AbortController | null>(null);

  const runTurn = useCallback(
    async (params: TurnExecutionParams) => {
      const prompt = params.prompt.trim();
      if (prompt.length === 0) return;
      deps.setBannerError(null);
      const sessionId = await ensureSessionId(deps, params);
      if (sessionId === null) return;
      await executeTurnStream(deps, params, prompt, sessionId, abortRef);
    },
    [deps],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    if (deps.activeSessionId !== null) {
      void abortAgentSession(deps.activeSessionId).catch(() => {});
    }
  }, [deps.activeSessionId]);

  return { runTurn, handleStop };
}
