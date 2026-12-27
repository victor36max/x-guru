import { useCallback } from "react";
import { type StoryDto, buildStorySeriesAgentPrompt, useAskAgent } from "../../../lib";
import type { HookSlotDraft, StudioDraftState } from "../studio-state";
import {
  type StoryPipelineState,
  buildPipelineFromStory,
  buildSchoolAccountantExample,
} from "./story-series-state";

export function buildComposerDraftFromPipeline(state: StoryPipelineState) {
  const hooks: readonly HookSlotDraft[] = ([1, 2, 3, 4, 5] as const).map((slot) => ({
    slot,
    text: state.hooks[slot - 1] ?? "",
    archetype: null,
    selected: state.selectedHookIndex === slot - 1,
  }));
  const seriesClean = state.seriesTemplate.trim();
  const patch: Partial<StudioDraftState> = {
    kind: "original",
    storyId: state.storyId,
    body: state.tightDraft.trim(),
    rawDraft: state.storyText.trim(),
    replyText: state.seededFirstComment.trim(),
    replyIsSplitLink: false,
    sendabilityWho: state.sendabilityWho.trim(),
    sendabilityWhy: state.sendabilityWhy.trim(),
    deliberateOmission: state.v2Placeholder.trim(),
    seriesName: seriesClean.length > 0 ? seriesClean : null,
    seriesPart: seriesClean.length > 0 ? 1 : null,
    hooks,
  };
  return {
    patch,
    message: `Transferred 9-step Story-to-Series draft (${seriesClean.length > 0 ? seriesClean : "Episode 1"}) into Composer.`,
  };
}

export function usePipelineMutations(
  stories: readonly StoryDto[],
  setState: React.Dispatch<React.SetStateAction<StoryPipelineState>>,
) {
  const handlePatch = useCallback(
    (patch: Partial<StoryPipelineState>) => {
      setState((prev) => ({ ...prev, ...patch }));
    },
    [setState],
  );
  const handleSelectStoryId = useCallback(
    (next: string | null) => {
      if (next === null || next === "__custom__") {
        setState(buildSchoolAccountantExample());
        return;
      }
      const match = stories.find((s) => s.id === next);
      if (match !== undefined) setState(buildPipelineFromStory(match));
    },
    [setState, stories],
  );
  const handleHookChange = useCallback(
    (idx: number, val: string) => {
      setState((prev) => {
        const nextHooks: [string, string, string, string, string] = [...prev.hooks];
        nextHooks[idx] = val;
        return { ...prev, hooks: nextHooks };
      });
    },
    [setState],
  );
  const handlePickHook = useCallback(
    (idx: number) => {
      setState((prev) => {
        const picked = prev.hooks[idx]?.trim() ?? "";
        const lines = prev.tightDraft.split("\n");
        const nextDraft =
          picked.length > 0 ? [picked, ...lines.slice(1)].join("\n") : prev.tightDraft;
        return { ...prev, selectedHookIndex: idx, tightDraft: nextDraft };
      });
    },
    [setState],
  );
  return { handlePatch, handleSelectStoryId, handleHookChange, handlePickHook };
}

export function usePipelineNav(
  state: StoryPipelineState,
  activeStep: number,
  setActiveStep: React.Dispatch<React.SetStateAction<number>>,
  setState: React.Dispatch<React.SetStateAction<StoryPipelineState>>,
  onTransferToComposer: (patch: Partial<StudioDraftState>, message: string) => void,
) {
  const { askAgent } = useAskAgent();
  const handlePrev = useCallback(() => {
    setActiveStep((s) => Math.max(1, s - 1));
  }, [setActiveStep]);
  const handleNext = useCallback(() => {
    setActiveStep((s) => Math.min(9, s + 1));
  }, [setActiveStep]);
  const handleLoadExample = useCallback(() => {
    setState(buildSchoolAccountantExample());
    setActiveStep(1);
  }, [setActiveStep, setState]);
  const handleTransfer = useCallback(() => {
    const { patch, message } = buildComposerDraftFromPipeline(state);
    onTransferToComposer(patch, message);
  }, [onTransferToComposer, state]);
  const handleTurnStoryWithAgent = useCallback(() => {
    askAgent(
      buildStorySeriesAgentPrompt({
        storyId: state.storyId,
        seriesTemplate: state.seriesTemplate,
        draftText: state.tightDraft || state.storyText,
        activeStep,
      }),
    );
  }, [
    activeStep,
    askAgent,
    state.seriesTemplate,
    state.storyId,
    state.storyText,
    state.tightDraft,
  ]);
  return { handlePrev, handleNext, handleLoadExample, handleTransfer, handleTurnStoryWithAgent };
}
