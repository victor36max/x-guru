import { useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type AgentSessionRecordDto,
  type QueuedAskAgentRequest,
  type TranscriptMessage,
  parseSessionMessagesToTranscript,
  useAskAgent,
} from "../../lib";
import type { ModelPickerValue } from "../model-picker";
import { type TurnExecutionParams, useAgentTurnRunner } from "./use-agent-turn-runner";
import { useComposerHandlers, useSessionHandlers } from "./use-ask-agent-handlers";
import {
  resolveDrawerQueryError,
  resolveModelValue,
  useAgentDrawerQueries,
} from "./use-ask-agent-queries";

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
      skillId: queuedRequest.skillId ?? null,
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

function useDrawerLocalState() {
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [syncedSessionKey, setSyncedSessionKey] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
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
    isDeleting,
    setIsDeleting,
    bannerError,
    setBannerError,
    modelOverride,
    setModelOverride,
  };
}

function syncSessionTranscript(
  st: ReturnType<typeof useDrawerLocalState>,
  sessionRecord: AgentSessionRecordDto | undefined,
) {
  if (st.isStreaming || st.isDeleting || sessionRecord === undefined) return;
  if (sessionRecord.id !== st.activeSessionId) return;
  const nextKey = `${sessionRecord.id}:${sessionRecord.updatedAt}`;
  if (nextKey === st.syncedSessionKey) return;
  const keepLocalTurnError =
    sessionRecord.messages.length === 0 && st.messages.some((m) => m.errorMessage !== null);
  st.setSyncedSessionKey(nextKey);
  if (!keepLocalTurnError) {
    st.setMessages(parseSessionMessagesToTranscript(sessionRecord.messages));
  }
}

function useDerivedDrawerData(open: boolean, st: ReturnType<typeof useDrawerLocalState>) {
  const q = useAgentDrawerQueries(open, st.activeSessionId, st.isStreaming, st.isDeleting);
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
  syncSessionTranscript(st, sessionRecord);
  const modelValue = useMemo(
    () => resolveModelValue(st.modelOverride, sessionRecord, q.modelsQuery.data?.defaults),
    [q.modelsQuery.data?.defaults, sessionRecord, st.modelOverride],
  );
  const activeSkill = useMemo(
    () => skills.find((s) => s.id === st.activeSkillId) ?? null,
    [skills, st.activeSkillId],
  );
  return {
    skills,
    quickActions,
    sessions,
    modelsSettled,
    modelsFailed,
    noProvidersConfigured,
    canDispatchTurn: modelsSettled && !modelsFailed && !noProvidersConfigured,
    modelValue,
    activeSkill,
    isLoadingSession:
      q.sessionQuery.isLoading && st.activeSessionId !== null && st.messages.length === 0,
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
      setActiveSkillId(skillId ?? null);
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
    isDeleting: st.isDeleting,
    canDispatchTurn: d.canDispatchTurn,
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
    isDeleting: st.isDeleting,
    bannerError: st.bannerError ?? d.queryError,
    handleStop,
    ...sessionHandlers,
    ...composerHandlers,
  };
}
