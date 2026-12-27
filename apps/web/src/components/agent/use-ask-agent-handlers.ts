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
  readonly setActiveSkillId: (id: string | null) => void;
  readonly setBannerError: (msg: string | null) => void;
  readonly setModelOverride: (v: ModelPickerValue | null) => void;
}

async function runDeleteSession(
  deps: SessionHandlerDeps,
  targetId: string,
  invalidate: () => void,
): Promise<void> {
  try {
    await deleteAgentSession(targetId);
    deps.setActiveSessionId(null);
    deps.setMessages([]);
    invalidate();
  } catch (err) {
    deps.setBannerError(err instanceof Error ? err.message : "Could not delete session.");
  }
}

export function useSessionHandlers(deps: SessionHandlerDeps) {
  const queryClient = useQueryClient();
  const handleNewChat = useCallback(() => {
    if (deps.isStreaming) return;
    deps.setActiveSessionId(null);
    deps.setMessages([]);
    deps.setActiveSkillId(null);
    deps.setBannerError(null);
  }, [deps]);
  const handleSelectSession = useCallback(
    (nextId: string | null) => {
      if (deps.isStreaming) return;
      if (nextId === null || nextId === "__new__") {
        handleNewChat();
        return;
      }
      deps.setActiveSessionId(nextId);
      deps.setBannerError(null);
    },
    [deps, handleNewChat],
  );
  const handleDeleteSession = useCallback(() => {
    if (deps.activeSessionId === null || deps.isStreaming) return;
    void runDeleteSession(deps, deps.activeSessionId, () => {
      void queryClient.invalidateQueries({ queryKey: agentQueryKeys.sessions });
    });
  }, [deps, queryClient]);
  const handleModelChange = useCallback(
    (next: ModelPickerValue) => {
      deps.setModelOverride(next);
      if (deps.activeSessionId !== null && next.providerId !== null && next.modelId !== null) {
        void patchAgentSessionModel(deps.activeSessionId, {
          providerId: next.providerId,
          modelId: next.modelId,
          thinkingLevel: next.thinkingLevel,
        }).catch(() => {});
      }
    },
    [deps],
  );
  return { handleNewChat, handleSelectSession, handleDeleteSession, handleModelChange };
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

function useSkillHandlers(deps: ComposerHandlerDeps) {
  const handleSelectSkill = useCallback(
    (skill: RobotSkillSummaryDto) => {
      deps.setActiveSkillId((prev) => (prev === skill.id ? null : skill.id));
    },
    [deps],
  );
  const handlePickSlashSkill = useCallback(
    (skill: RobotSkillSummaryDto) => {
      deps.setActiveSkillId(skill.id);
      deps.setInputText(`${skill.slashCommand} `);
    },
    [deps],
  );
  const handleClearSkill = useCallback(() => {
    deps.setActiveSkillId(null);
  }, [deps]);
  return { handleSelectSkill, handlePickSlashSkill, handleClearSkill };
}

export function useComposerHandlers(deps: ComposerHandlerDeps) {
  const navigate = useNavigate();
  const skillHandlers = useSkillHandlers(deps);
  const handleSubmit = useCallback(() => {
    const prompt = deps.inputText.trim();
    if (prompt.length === 0 || deps.isStreaming) return;
    deps.setInputText("");
    void deps.runTurn({ prompt });
  }, [deps]);
  const handleRunQuickAction = useCallback(
    (action: Ch16QuickActionDto) => {
      if (deps.isStreaming) return;
      deps.setActiveSkillId(action.skillId);
      if (deps.noProvidersConfigured) {
        deps.setInputText(action.starterPrompt);
        return;
      }
      void deps.runTurn({
        prompt: action.starterPrompt,
        skillId: action.skillId,
        sessionTitle: action.label,
      });
    },
    [deps],
  );
  const handleNavigateSettings = useCallback(() => {
    deps.closeDrawer();
    void navigate({ to: "/settings", search: { tab: "ai-providers" } });
  }, [deps, navigate]);
  return { ...skillHandlers, handleSubmit, handleRunQuickAction, handleNavigateSettings };
}
