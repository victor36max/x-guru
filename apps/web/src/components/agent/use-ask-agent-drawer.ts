import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type AgentSessionRecordDto,
  type QueuedAskAgentRequest,
  type TranscriptMessage,
  agentQueryKeys,
  aiQueryKeys,
  fetchAgentSession,
  fetchAgentSessions,
  fetchAgentSkills,
  fetchAiModels,
  parseSessionMessagesToTranscript,
  useAskAgent,
} from "../../lib";
import type { ModelPickerValue } from "../model-picker";
import { type TurnExecutionParams, useAgentTurnRunner } from "./use-agent-turn-runner";
import { useComposerHandlers, useSessionHandlers } from "./use-ask-agent-handlers";

function useAgentDrawerQueries(
  open: boolean,
  activeSessionId: string | null,
  isStreaming: boolean,
) {
  const skillsQuery = useQuery({
    queryKey: agentQueryKeys.skills,
    queryFn: fetchAgentSkills,
    enabled: open,
    staleTime: 300_000,
  });
  const sessionsQuery = useQuery({
    queryKey: agentQueryKeys.sessions,
    queryFn: fetchAgentSessions,
    enabled: open,
    staleTime: 10_000,
  });
  const sessionQuery = useQuery({
    queryKey: agentQueryKeys.session(activeSessionId ?? ""),
    queryFn: () => fetchAgentSession(activeSessionId ?? ""),
    enabled: open && activeSessionId !== null && !isStreaming,
    staleTime: 5_000,
  });
  const modelsQuery = useQuery({
    queryKey: aiQueryKeys.models,
    queryFn: () => fetchAiModels({ configuredOnly: true }),
    enabled: open,
    staleTime: 15_000,
  });
  return { skillsQuery, sessionsQuery, sessionQuery, modelsQuery };
}

interface QueuedDispatchParams {
  readonly open: boolean;
  readonly modelsSettled: boolean;
  readonly modelsFailed: boolean;
  readonly queuedRequest: QueuedAskAgentRequest | null;
  readonly noProvidersConfigured: boolean;
  readonly consumeQueuedRequest: (id: number) => void;
  readonly onStageRequest: (prompt: string, skillId?: string) => void;
  readonly runTurn: (turn: TurnExecutionParams) => Promise<void>;
}

function useQueuedRequestDispatch(params: QueuedDispatchParams) {
  const {
    open,
    modelsSettled,
    modelsFailed,
    queuedRequest,
    noProvidersConfigured,
    consumeQueuedRequest,
    onStageRequest,
    runTurn,
  } = params;
  useEffect(() => {
    if (queuedRequest === null || !open) return;
    if (queuedRequest.autoSend === false) {
      consumeQueuedRequest(queuedRequest.requestId);
      onStageRequest(queuedRequest.prompt, queuedRequest.skillId);
      return;
    }
    if (!modelsSettled) return;
    consumeQueuedRequest(queuedRequest.requestId);
    if (noProvidersConfigured || modelsFailed) {
      onStageRequest(queuedRequest.prompt, queuedRequest.skillId);
      return;
    }
    onStageRequest("", queuedRequest.skillId);
    void runTurn({
      prompt: queuedRequest.prompt,
      skillId: queuedRequest.skillId,
      context: queuedRequest.context,
      sessionTitle: queuedRequest.sessionTitle,
      forceNewSession:
        queuedRequest.newSession === true || queuedRequest.sessionTitle !== undefined,
    });
  }, [
    consumeQueuedRequest,
    modelsFailed,
    modelsSettled,
    noProvidersConfigured,
    onStageRequest,
    open,
    queuedRequest,
    runTurn,
  ]);
}

function getQueryErrorMessage(
  label: string,
  query: { readonly isError: boolean; readonly error: unknown },
): string | null {
  if (!query.isError) return null;
  const detail = query.error instanceof Error ? query.error.message : "Request failed.";
  return `${label}: ${detail}`;
}

function resolveModelValue(
  modelOverride: ModelPickerValue | null,
  sessionRecord: AgentSessionRecordDto | undefined,
  defaults: ModelPickerValue | undefined,
): ModelPickerValue {
  if (modelOverride !== null) return modelOverride;
  if (sessionRecord !== undefined && sessionRecord.modelId !== null) {
    return {
      providerId: sessionRecord.providerId,
      modelId: sessionRecord.modelId,
      thinkingLevel: sessionRecord.thinkingLevel,
    };
  }
  return defaults ?? { providerId: null, modelId: null, thinkingLevel: "off" };
}

function useDrawerLocalState() {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [syncedSessionKey, setSyncedSessionKey] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [modelOverride, setModelOverride] = useState<ModelPickerValue | null>(null);
  return {
    activeSessionId,
    setActiveSessionId,
    messages,
    setMessages,
    syncedSessionKey,
    setSyncedSessionKey,
    inputText,
    setInputText,
    activeSkillId,
    setActiveSkillId,
    isStreaming,
    setIsStreaming,
    bannerError,
    setBannerError,
    modelOverride,
    setModelOverride,
  };
}

function resolveDrawerQueryError(q: ReturnType<typeof useAgentDrawerQueries>): string | null {
  return (
    getQueryErrorMessage("Could not load session transcript", q.sessionQuery) ??
    getQueryErrorMessage("Could not load AI models", q.modelsQuery) ??
    getQueryErrorMessage("Could not load agent sessions", q.sessionsQuery) ??
    getQueryErrorMessage("Could not load robot skills", q.skillsQuery)
  );
}

function useDerivedDrawerData(open: boolean, st: ReturnType<typeof useDrawerLocalState>) {
  const q = useAgentDrawerQueries(open, st.activeSessionId, st.isStreaming);
  const skills = useMemo(() => q.skillsQuery.data?.skills ?? [], [q.skillsQuery.data?.skills]);
  const quickActions = useMemo(
    () => q.skillsQuery.data?.quickActions ?? [],
    [q.skillsQuery.data?.quickActions],
  );
  const sessions = useMemo(
    () => q.sessionsQuery.data?.sessions ?? [],
    [q.sessionsQuery.data?.sessions],
  );
  const modelsSettled = !q.modelsQuery.isPending;
  const modelsFailed = q.modelsQuery.isError;
  const noProvidersConfigured =
    q.modelsQuery.isSuccess && (q.modelsQuery.data?.models.length ?? 0) === 0;
  const sessionRecord = q.sessionQuery.data?.session;
  const nextKey =
    !st.isStreaming && sessionRecord !== undefined && sessionRecord.id === st.activeSessionId
      ? `${sessionRecord.id}:${sessionRecord.updatedAt}`
      : null;
  if (nextKey !== null && nextKey !== st.syncedSessionKey && sessionRecord !== undefined) {
    st.setSyncedSessionKey(nextKey);
    st.setMessages(parseSessionMessagesToTranscript(sessionRecord.messages));
  }
  const modelValue = useMemo(
    () => resolveModelValue(st.modelOverride, sessionRecord, q.modelsQuery.data?.defaults),
    [q.modelsQuery.data?.defaults, sessionRecord, st.modelOverride],
  );
  const activeSkill = useMemo(
    () => skills.find((s) => s.id === st.activeSkillId) ?? null,
    [skills, st.activeSkillId],
  );
  const isLoadingSession =
    q.sessionQuery.isLoading && st.activeSessionId !== null && st.messages.length === 0;
  return {
    skills,
    quickActions,
    sessions,
    modelsSettled,
    modelsFailed,
    noProvidersConfigured,
    modelValue,
    activeSkill,
    isLoadingSession,
    queryError: resolveDrawerQueryError(q),
  };
}

function useDrawerTurnWiring(
  open: boolean,
  st: ReturnType<typeof useDrawerLocalState>,
  d: ReturnType<typeof useDerivedDrawerData>,
  queuedRequest: QueuedAskAgentRequest | null,
  consumeQueuedRequest: (id: number) => void,
) {
  const queryClient = useQueryClient();
  const currentPath = useRouterState({ select: (s) => s.location.pathname });
  const { setActiveSkillId, setInputText } = st;
  const { runTurn, handleStop } = useAgentTurnRunner({
    activeSessionId: st.activeSessionId,
    setActiveSessionId: st.setActiveSessionId,
    setSyncedSessionKey: st.setSyncedSessionKey,
    setMessages: st.setMessages,
    setIsStreaming: st.setIsStreaming,
    setBannerError: st.setBannerError,
    modelValue: d.modelValue,
    activeSkillId: st.activeSkillId,
    currentPath,
    queryClient,
  });
  const onStageRequest = useCallback(
    (prompt: string, skillId?: string) => {
      if (skillId !== undefined) setActiveSkillId(skillId);
      setInputText(prompt);
    },
    [setActiveSkillId, setInputText],
  );
  useQueuedRequestDispatch({
    open,
    modelsSettled: d.modelsSettled,
    modelsFailed: d.modelsFailed,
    queuedRequest,
    noProvidersConfigured: d.noProvidersConfigured,
    consumeQueuedRequest,
    onStageRequest,
    runTurn,
  });
  return { runTurn, handleStop };
}

export function useAskAgentDrawerController() {
  const { open, setOpen, closeDrawer, queuedRequest, consumeQueuedRequest } = useAskAgent();
  const st = useDrawerLocalState();
  const d = useDerivedDrawerData(open, st);
  const { runTurn, handleStop } = useDrawerTurnWiring(
    open,
    st,
    d,
    queuedRequest,
    consumeQueuedRequest,
  );
  const sessionHandlers = useSessionHandlers(st);
  const composerHandlers = useComposerHandlers({
    inputText: st.inputText,
    isStreaming: st.isStreaming,
    noProvidersConfigured: d.noProvidersConfigured,
    setInputText: st.setInputText,
    setActiveSkillId: st.setActiveSkillId,
    runTurn,
    closeDrawer,
  });
  return {
    open,
    setOpen,
    ...d,
    activeSessionId: st.activeSessionId,
    messages: st.messages,
    inputText: st.inputText,
    setInputText: st.setInputText,
    activeSkillId: st.activeSkillId,
    isStreaming: st.isStreaming,
    bannerError: st.bannerError ?? d.queryError,
    handleStop,
    ...sessionHandlers,
    ...composerHandlers,
  };
}
