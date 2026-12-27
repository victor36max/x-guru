import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import {
  type Ch16QuickActionDto,
  type RobotSkillSummaryDto,
  type TranscriptMessage,
  agentQueryKeys,
  deleteAgentSession,
  patchAgentSessionModel,
} from "../../lib";
import type { ModelPickerValue } from "../model-picker";
import type { TurnExecutionParams } from "./use-agent-turn-runner";

export interface SessionHandlerDeps {
  readonly activeSessionId: string | null;
  readonly isStreaming: boolean;
  readonly isDeleting: boolean;
  readonly setActiveSessionId: (id: string | null) => void;
  readonly setMessages: (msgs: TranscriptMessage[]) => void;
  readonly setSyncedSessionKey: (key: string | null) => void;
  readonly setActiveSkillId: (id: string | null) => void;
  readonly setIsDeleting: (v: boolean) => void;
  readonly setBannerError: (msg: string | null) => void;
  readonly setModelOverride: (v: ModelPickerValue | null) => void;
}

interface DeleteControlRefs {
  readonly mountedRef: React.RefObject<boolean>;
  readonly activeSessionIdRef: React.RefObject<string | null>;
  readonly deletingRef: React.RefObject<boolean>;
}

async function runDeleteSession(
  deps: Pick<
    SessionHandlerDeps,
    | "setActiveSessionId"
    | "setActiveSkillId"
    | "setMessages"
    | "setSyncedSessionKey"
    | "setModelOverride"
    | "setBannerError"
    | "setIsDeleting"
  >,
  targetId: string,
  refs: DeleteControlRefs,
  onDeleted: () => void,
): Promise<void> {
  refs.deletingRef.current = true;
  deps.setIsDeleting(true);
  deps.setBannerError(null);
  try {
    await deleteAgentSession(targetId);
    onDeleted();
    if (refs.mountedRef.current && refs.activeSessionIdRef.current === targetId) {
      deps.setActiveSessionId(null);
      deps.setActiveSkillId(null);
      resetSessionFields(deps);
    }
  } catch (err) {
    if (refs.mountedRef.current) {
      deps.setBannerError(err instanceof Error ? err.message : "Could not delete session.");
    }
  } finally {
    refs.deletingRef.current = false;
    if (refs.mountedRef.current) {
      deps.setIsDeleting(false);
    }
  }
}

function resetSessionFields(
  deps: Pick<
    SessionHandlerDeps,
    "setMessages" | "setSyncedSessionKey" | "setModelOverride" | "setBannerError"
  >,
) {
  deps.setMessages([]);
  deps.setSyncedSessionKey(null);
  deps.setModelOverride(null);
  deps.setBannerError(null);
}

function useSessionSwitchCallbacks(deps: SessionHandlerDeps) {
  const { activeSessionId, isStreaming, isDeleting, setActiveSessionId, setActiveSkillId } = deps;
  const { setMessages, setSyncedSessionKey, setModelOverride, setBannerError } = deps;
  const resetFields = useCallback(() => {
    resetSessionFields({ setMessages, setSyncedSessionKey, setModelOverride, setBannerError });
  }, [setBannerError, setMessages, setModelOverride, setSyncedSessionKey]);
  const handleNewChat = useCallback(() => {
    if (isStreaming || isDeleting) return;
    setActiveSessionId(null);
    setActiveSkillId(null);
    resetFields();
  }, [isDeleting, isStreaming, resetFields, setActiveSessionId, setActiveSkillId]);
  const handleSelectSession = useCallback(
    (nextId: string | null) => {
      if (isStreaming || isDeleting) return;
      if (nextId === null || nextId === "__new__") {
        handleNewChat();
        return;
      }
      if (nextId === activeSessionId) return;
      setActiveSessionId(nextId);
      resetFields();
    },
    [activeSessionId, handleNewChat, isDeleting, isStreaming, resetFields, setActiveSessionId],
  );
  return { handleNewChat, handleSelectSession };
}

function useDeleteControlRefs(activeSessionId: string | null): DeleteControlRefs {
  const mountedRef = useRef(true);
  const activeSessionIdRef = useRef<string | null>(activeSessionId);
  const deletingRef = useRef(false);
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  return { mountedRef, activeSessionIdRef, deletingRef };
}

function useDeleteSessionCallback(deps: SessionHandlerDeps) {
  const queryClient = useQueryClient();
  const { activeSessionId, isStreaming, isDeleting, setActiveSessionId, setActiveSkillId } = deps;
  const { setMessages, setSyncedSessionKey, setIsDeleting, setBannerError, setModelOverride } =
    deps;
  const deleteRefs = useDeleteControlRefs(activeSessionId);
  return useCallback(() => {
    if (activeSessionId === null || isStreaming || isDeleting || deleteRefs.deletingRef.current) {
      return;
    }
    const targetId = activeSessionId;
    const setters = {
      setActiveSessionId,
      setActiveSkillId,
      setMessages,
      setSyncedSessionKey,
      setModelOverride,
      setBannerError,
      setIsDeleting,
    };
    void runDeleteSession(setters, targetId, deleteRefs, () => {
      queryClient.removeQueries({ queryKey: agentQueryKeys.session(targetId), exact: true });
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.sessions });
    });
  }, [
    activeSessionId,
    deleteRefs,
    isDeleting,
    isStreaming,
    queryClient,
    setActiveSessionId,
    setActiveSkillId,
    setBannerError,
    setIsDeleting,
    setMessages,
    setModelOverride,
    setSyncedSessionKey,
  ]);
}

export function useSessionHandlers(deps: SessionHandlerDeps) {
  const { activeSessionId, setModelOverride } = deps;
  const switchHandlers = useSessionSwitchCallbacks(deps);
  const handleDeleteSession = useDeleteSessionCallback(deps);
  const handleModelChange = useCallback(
    (next: ModelPickerValue) => {
      setModelOverride(next);
      if (activeSessionId !== null && next.providerId !== null && next.modelId !== null) {
        void patchAgentSessionModel(activeSessionId, {
          providerId: next.providerId,
          modelId: next.modelId,
          thinkingLevel: next.thinkingLevel,
        }).catch(() => {});
      }
    },
    [activeSessionId, setModelOverride],
  );
  return { ...switchHandlers, handleDeleteSession, handleModelChange };
}

export interface ComposerHandlerDeps {
  readonly inputText: string;
  readonly isStreaming: boolean;
  readonly isDeleting: boolean;
  readonly canDispatchTurn: boolean;
  readonly setInputText: (v: string) => void;
  readonly setActiveSkillId: React.Dispatch<React.SetStateAction<string | null>>;
  readonly runTurn: (turn: TurnExecutionParams) => Promise<void>;
  readonly closeDrawer: () => void;
}

function useSkillHandlers(
  setActiveSkillId: React.Dispatch<React.SetStateAction<string | null>>,
  setInputText: (v: string) => void,
) {
  const handleSelectSkill = useCallback(
    (skill: RobotSkillSummaryDto) => {
      setActiveSkillId((prev) => (prev === skill.id ? null : skill.id));
    },
    [setActiveSkillId],
  );
  const handlePickSlashSkill = useCallback(
    (skill: RobotSkillSummaryDto) => {
      setActiveSkillId(skill.id);
      setInputText(`${skill.slashCommand} `);
    },
    [setActiveSkillId, setInputText],
  );
  const handleClearSkill = useCallback(() => {
    setActiveSkillId(null);
  }, [setActiveSkillId]);
  return { handleSelectSkill, handlePickSlashSkill, handleClearSkill };
}

export function useComposerHandlers(deps: ComposerHandlerDeps) {
  const navigate = useNavigate();
  const {
    inputText,
    isStreaming,
    isDeleting,
    canDispatchTurn,
    setInputText,
    setActiveSkillId,
    runTurn,
    closeDrawer,
  } = deps;
  const skillHandlers = useSkillHandlers(setActiveSkillId, setInputText);
  const handleSubmit = useCallback(() => {
    const prompt = inputText.trim();
    if (prompt.length === 0 || isStreaming || isDeleting || !canDispatchTurn) return;
    setInputText("");
    void runTurn({ prompt });
  }, [canDispatchTurn, inputText, isDeleting, isStreaming, runTurn, setInputText]);
  const handleRunQuickAction = useCallback(
    (action: Ch16QuickActionDto) => {
      if (isStreaming || isDeleting) return;
      setActiveSkillId(action.skillId);
      if (!canDispatchTurn) {
        setInputText(action.starterPrompt);
        return;
      }
      void runTurn({
        prompt: action.starterPrompt,
        skillId: action.skillId,
        sessionTitle: action.label,
      });
    },
    [canDispatchTurn, isDeleting, isStreaming, runTurn, setActiveSkillId, setInputText],
  );
  const handleNavigateSettings = useCallback(() => {
    closeDrawer();
    void navigate({ to: "/settings", search: { tab: "ai-providers" } });
  }, [closeDrawer, navigate]);
  return { ...skillHandlers, handleSubmit, handleRunQuickAction, handleNavigateSettings };
}
