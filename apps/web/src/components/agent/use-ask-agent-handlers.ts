import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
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
  readonly setActiveSessionId: (id: string | null) => void;
  readonly setMessages: (msgs: TranscriptMessage[]) => void;
  readonly setSyncedSessionKey: (key: string | null) => void;
  readonly setActiveSkillId: (id: string | null) => void;
  readonly setBannerError: (msg: string | null) => void;
  readonly setModelOverride: (v: ModelPickerValue | null) => void;
}

async function runDeleteSession(
  deps: Pick<
    SessionHandlerDeps,
    | "setActiveSessionId"
    | "setMessages"
    | "setSyncedSessionKey"
    | "setModelOverride"
    | "setBannerError"
  >,
  targetId: string,
  invalidate: () => void,
): Promise<void> {
  try {
    await deleteAgentSession(targetId);
    deps.setActiveSessionId(null);
    deps.setMessages([]);
    deps.setSyncedSessionKey(null);
    deps.setModelOverride(null);
    invalidate();
  } catch (err) {
    deps.setBannerError(err instanceof Error ? err.message : "Could not delete session.");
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
  const {
    activeSessionId,
    isStreaming,
    setActiveSessionId,
    setMessages,
    setSyncedSessionKey,
    setActiveSkillId,
    setBannerError,
    setModelOverride,
  } = deps;
  const handleNewChat = useCallback(() => {
    if (isStreaming) return;
    setActiveSessionId(null);
    setActiveSkillId(null);
    resetSessionFields({ setMessages, setSyncedSessionKey, setModelOverride, setBannerError });
  }, [
    isStreaming,
    setActiveSessionId,
    setActiveSkillId,
    setBannerError,
    setMessages,
    setModelOverride,
    setSyncedSessionKey,
  ]);
  const handleSelectSession = useCallback(
    (nextId: string | null) => {
      if (isStreaming) return;
      if (nextId === null || nextId === "__new__") {
        handleNewChat();
        return;
      }
      if (nextId === activeSessionId) return;
      setActiveSessionId(nextId);
      resetSessionFields({ setMessages, setSyncedSessionKey, setModelOverride, setBannerError });
    },
    [
      activeSessionId,
      handleNewChat,
      isStreaming,
      setActiveSessionId,
      setBannerError,
      setMessages,
      setModelOverride,
      setSyncedSessionKey,
    ],
  );
  return { handleNewChat, handleSelectSession };
}

export function useSessionHandlers(deps: SessionHandlerDeps) {
  const queryClient = useQueryClient();
  const {
    activeSessionId,
    isStreaming,
    setActiveSessionId,
    setMessages,
    setSyncedSessionKey,
    setBannerError,
    setModelOverride,
  } = deps;
  const switchHandlers = useSessionSwitchCallbacks(deps);
  const handleDeleteSession = useCallback(() => {
    if (activeSessionId === null || isStreaming) return;
    void runDeleteSession(
      { setActiveSessionId, setMessages, setSyncedSessionKey, setModelOverride, setBannerError },
      activeSessionId,
      () => {
        void queryClient.invalidateQueries({ queryKey: agentQueryKeys.sessions });
      },
    );
  }, [
    activeSessionId,
    isStreaming,
    queryClient,
    setActiveSessionId,
    setBannerError,
    setMessages,
    setModelOverride,
    setSyncedSessionKey,
  ]);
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
  readonly noProvidersConfigured: boolean;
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
    noProvidersConfigured,
    setInputText,
    setActiveSkillId,
    runTurn,
    closeDrawer,
  } = deps;
  const skillHandlers = useSkillHandlers(setActiveSkillId, setInputText);
  const handleSubmit = useCallback(() => {
    const prompt = inputText.trim();
    if (prompt.length === 0 || isStreaming || noProvidersConfigured) return;
    setInputText("");
    void runTurn({ prompt });
  }, [inputText, isStreaming, noProvidersConfigured, runTurn, setInputText]);
  const handleRunQuickAction = useCallback(
    (action: Ch16QuickActionDto) => {
      if (isStreaming) return;
      setActiveSkillId(action.skillId);
      if (noProvidersConfigured) {
        setInputText(action.starterPrompt);
        return;
      }
      void runTurn({
        prompt: action.starterPrompt,
        skillId: action.skillId,
        sessionTitle: action.label,
      });
    },
    [isStreaming, noProvidersConfigured, runTurn, setActiveSkillId, setInputText],
  );
  const handleNavigateSettings = useCallback(() => {
    closeDrawer();
    void navigate({ to: "/settings", search: { tab: "ai-providers" } });
  }, [closeDrawer, navigate]);
  return { ...skillHandlers, handleSubmit, handleRunQuickAction, handleNavigateSettings };
}
