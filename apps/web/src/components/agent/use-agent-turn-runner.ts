import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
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
  readonly skillId?: string | null;
  readonly context?: AgentTurnContextPayload;
  readonly sessionTitle?: string;
  readonly forceNewSession?: boolean;
}

function resolveEffectiveSkillId(
  paramSkillId: string | null | undefined,
  activeSkillId: string | null,
): string | undefined {
  if (paramSkillId === null) return undefined;
  return paramSkillId ?? activeSkillId ?? undefined;
}

interface TurnRunnerDeps {
  readonly activeSessionId: string | null;
  readonly setActiveSessionId: (id: string | null) => void;
  readonly setSyncedSessionKey: (key: string | null) => void;
  readonly setMessages: React.Dispatch<React.SetStateAction<TranscriptMessage[]>>;
  readonly setIsStreaming: (v: boolean) => void;
  readonly setBannerError: (v: string | null) => void;
  readonly modelValue: ModelPickerValue;
  readonly activeSkillId: string | null;
  readonly currentPath: string;
  readonly queryClient: QueryClient;
}

interface StreamControlRefs {
  readonly abortRef: React.RefObject<AbortController | null>;
  readonly activeStreamSessionRef: React.RefObject<string | null>;
  readonly mountedRef: React.RefObject<boolean>;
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
  const base = { thinking: "", toolCalls: [], errorMessage: null };
  return [
    { ...base, id: userId, role: "user", text: prompt, isStreaming: false },
    { ...base, id: assistantId, role: "assistant", text: "", isStreaming: true },
  ];
}

async function ensureSessionId(
  deps: TurnRunnerDeps,
  params: TurnExecutionParams,
  controller: AbortController,
  mountedRef: React.RefObject<boolean>,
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
      skillId: resolveEffectiveSkillId(params.skillId, deps.activeSkillId),
    });
    if (controller.signal.aborted || !mountedRef.current) return null;
    deps.setSyncedSessionKey(`${created.session.id}:${created.session.updatedAt}`);
    deps.setActiveSessionId(created.session.id);
    void deps.queryClient.invalidateQueries({ queryKey: agentQueryKeys.sessions });
    return created.session.id;
  } catch (err) {
    if (!controller.signal.aborted && mountedRef.current) {
      deps.setBannerError(err instanceof Error ? err.message : "Could not start agent session.");
    }
    return null;
  }
}

function buildTurnPayload(deps: TurnRunnerDeps, params: TurnExecutionParams, prompt: string) {
  const workspaceFallback = deps.currentPath === "/" ? "today" : deps.currentPath.slice(1);
  return {
    message: prompt,
    skillId: resolveEffectiveSkillId(params.skillId, deps.activeSkillId),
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

function releaseStreamControl(
  deps: TurnRunnerDeps,
  refs: StreamControlRefs,
  controller: AbortController,
) {
  if (refs.abortRef.current !== controller) return;
  refs.abortRef.current = null;
  refs.activeStreamSessionRef.current = null;
  if (refs.mountedRef.current) deps.setIsStreaming(false);
}

async function executeTurnStream(
  deps: TurnRunnerDeps,
  params: TurnExecutionParams,
  prompt: string,
  sessionId: string,
  controller: AbortController,
  refs: StreamControlRefs,
): Promise<void> {
  const stamp = `${String(Date.now())}-${String(Math.random()).slice(2, 6)}`;
  const assistantId = `assistant-${stamp}`;
  const pair = buildPendingTurnMessages(`user-${stamp}`, assistantId, prompt);
  deps.setMessages((prev) => [...(params.forceNewSession === true ? [] : prev), ...pair]);
  refs.activeStreamSessionRef.current = sessionId;

  const handleEvent = (evt: AgentTurnSseEvent) => {
    if (controller.signal.aborted || !refs.mountedRef.current) return;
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
    if (refs.mountedRef.current) {
      deps.setMessages((prev) =>
        applySseEventToTranscript(prev, assistantId, {
          event: "error",
          data: { message: resolveTurnError(err) },
        }),
      );
    }
  } finally {
    releaseStreamControl(deps, refs, controller);
    if (refs.mountedRef.current) {
      deps.setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m)),
      );
    }
    invalidateAfterTurn(deps.queryClient, sessionId);
  }
}

function swapAbortController(refs: StreamControlRefs): AbortController {
  const prevController = refs.abortRef.current;
  const prevSession = refs.activeStreamSessionRef.current;
  const controller = new AbortController();
  refs.abortRef.current = controller;
  refs.activeStreamSessionRef.current = null;
  prevController?.abort();
  if (prevSession !== null) {
    void abortAgentSession(prevSession).catch(() => {});
  }
  return controller;
}

function useStreamControlRefs(): StreamControlRefs {
  const abortRef = useRef<AbortController | null>(null);
  const activeStreamSessionRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const active = abortRef.current;
      abortRef.current = null;
      const runningSession = activeStreamSessionRef.current;
      activeStreamSessionRef.current = null;
      active?.abort();
      if (runningSession !== null) {
        void abortAgentSession(runningSession).catch(() => {});
      }
    };
  }, []);
  return { abortRef, activeStreamSessionRef, mountedRef };
}

async function runTurnWithController(
  snapshot: TurnRunnerDeps,
  params: TurnExecutionParams,
  refs: StreamControlRefs,
): Promise<void> {
  const prompt = params.prompt.trim();
  if (prompt.length === 0) return;
  const controller = swapAbortController(refs);
  snapshot.setBannerError(null);
  snapshot.setIsStreaming(true);
  const sessionId = await ensureSessionId(snapshot, params, controller, refs.mountedRef);
  if (sessionId === null || controller.signal.aborted || !refs.mountedRef.current) {
    releaseStreamControl(snapshot, refs, controller);
    return;
  }
  await executeTurnStream(snapshot, params, prompt, sessionId, controller, refs);
}

function useMemoizedTurnDeps(deps: TurnRunnerDeps): TurnRunnerDeps {
  const {
    activeSessionId,
    setActiveSessionId,
    setSyncedSessionKey,
    setMessages,
    setIsStreaming,
    setBannerError,
    modelValue,
    activeSkillId,
    currentPath,
    queryClient,
  } = deps;
  return useMemo(
    () => ({
      activeSessionId,
      setActiveSessionId,
      setSyncedSessionKey,
      setMessages,
      setIsStreaming,
      setBannerError,
      modelValue,
      activeSkillId,
      currentPath,
      queryClient,
    }),
    [
      activeSessionId,
      activeSkillId,
      currentPath,
      modelValue,
      queryClient,
      setActiveSessionId,
      setBannerError,
      setIsStreaming,
      setMessages,
      setSyncedSessionKey,
    ],
  );
}

export function useAgentTurnRunner(deps: TurnRunnerDeps) {
  const { abortRef, activeStreamSessionRef, mountedRef } = useStreamControlRefs();
  const stableDeps = useMemoizedTurnDeps(deps);

  const runTurn = useCallback(
    (params: TurnExecutionParams) =>
      runTurnWithController(stableDeps, params, { abortRef, activeStreamSessionRef, mountedRef }),
    [abortRef, activeStreamSessionRef, mountedRef, stableDeps],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    const targetSession = activeStreamSessionRef.current ?? stableDeps.activeSessionId;
    if (targetSession !== null) {
      void abortAgentSession(targetSession).catch(() => {});
    }
  }, [abortRef, activeStreamSessionRef, stableDeps.activeSessionId]);

  return { runTurn, handleStop };
}
