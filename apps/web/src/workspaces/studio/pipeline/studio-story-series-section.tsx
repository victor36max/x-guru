import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ENAMEL_CARD,
  PORCELAIN_CARD,
} from "../../../components/ui";
import type { StoryDto } from "../../../lib";
import type { HookSlotDraft, StudioDraftState } from "../studio-state";
import {
  STORY_SERIES_STEPS,
  type StoryPipelineState,
  buildPipelineFromStory,
  buildSchoolAccountantExample,
  isPipelineStepComplete,
} from "./story-series-state";
import { ActivePipelineStepContent } from "./story-series-steps";

function StepPillButton({
  stepNumber,
  shortLabel,
  active,
  completed,
  onSelect,
}: {
  readonly stepNumber: number;
  readonly shortLabel: string;
  readonly active: boolean;
  readonly completed: boolean;
  readonly onSelect: (step: number) => void;
}) {
  const handleClick = useCallback(() => {
    onSelect(stepNumber);
  }, [onSelect, stepNumber]);
  const style = active
    ? "border-[#1e5bff] bg-[#1e5bff] text-white"
    : completed
      ? "border-[#22b14c] bg-[#111b3e] text-[#86efac] hover:border-[#4c7eff]"
      : "border-[#24345e] bg-[#080e24] text-[#dbe4f5] hover:border-[#4c7eff]";
  return (
    <li>
      <button
        aria-current={active ? "step" : undefined}
        className={`tnum cursor-pointer rounded-[4px] border px-2.5 py-1.5 text-[11px] font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] ${style}`}
        onClick={handleClick}
        type="button"
      >
        {shortLabel}
      </button>
    </li>
  );
}

function buildComposerDraftFromPipeline(state: StoryPipelineState) {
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

function usePipelineMutations(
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
      if (match !== undefined) {
        setState(buildPipelineFromStory(match));
      }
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
        const rest = prev.tightDraft.split(/\r?\n/u).slice(1).join("\n");
        return {
          ...prev,
          selectedHookIndex: idx,
          tightDraft: picked.length > 0 && rest.length > 0 ? `${picked}\n${rest}` : prev.tightDraft,
        };
      });
    },
    [setState],
  );
  return { handlePatch, handleSelectStoryId, handleHookChange, handlePickHook };
}

function PipelineHeader(props: {
  readonly activeStep: number;
  readonly state: StoryPipelineState;
  readonly onSelectStep: (step: number) => void;
  readonly onLoadExample: () => void;
}) {
  const completedCount = useMemo(
    () => STORY_SERIES_STEPS.filter((s) => isPipelineStepComplete(s.step, props.state)).length,
    [props.state],
  );
  return (
    <div className={`${ENAMEL_CARD} space-y-3 p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-bold text-[#f8fafc]">
            15-Minute Story-to-Series Pipeline (Ch 10)
          </h2>
          <p className="text-[12px] text-[#94a3b8]">
            School Accountant 9-step flow: lived story to repeatable series in 15 minutes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="tnum rounded-full border border-[#22b14c] bg-[#080e24] px-2.5 py-0.5 text-[12px] font-bold text-[#86efac]"
            data-testid="story-series-progress"
          >
            {String(completedCount)} / 9 ready
          </span>
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={props.onLoadExample}>
            Load School Accountant Example
          </Button>
        </div>
      </div>
      <ol className="flex flex-wrap gap-1.5">
        {STORY_SERIES_STEPS.map((s) => (
          <StepPillButton
            key={s.key}
            active={props.activeStep === s.step}
            completed={isPipelineStepComplete(s.step, props.state)}
            onSelect={props.onSelectStep}
            shortLabel={s.shortLabel}
            stepNumber={s.step}
          />
        ))}
      </ol>
    </div>
  );
}

function PipelineStepHeader({
  activeStep,
  onPrev,
  onNext,
  onTransfer,
}: {
  readonly activeStep: number;
  readonly onPrev: () => void;
  readonly onNext: () => void;
  readonly onTransfer: () => void;
}) {
  const currentDef = STORY_SERIES_STEPS[activeStep - 1] ?? STORY_SERIES_STEPS[0]!;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] pb-2.5">
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          Step {String(currentDef.step)} of 9: {currentDef.title}
        </h3>
        <p className="text-[12px] text-[#475569]">Target pace: {currentDef.minutesHint}</p>
      </div>
      <div className="flex items-center gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={activeStep <= 1} onClick={onPrev}>
          Previous
        </Button>
        {activeStep < 9 ? (
          <Button className={BTN_PRIMARY} onClick={onNext}>
            Next Step
          </Button>
        ) : (
          <Button className={BTN_PRIMARY} onClick={onTransfer}>
            Send Story-to-Series Draft to Composer
          </Button>
        )}
      </div>
    </div>
  );
}

function usePipelineNav(
  state: StoryPipelineState,
  setActiveStep: React.Dispatch<React.SetStateAction<number>>,
  setState: React.Dispatch<React.SetStateAction<StoryPipelineState>>,
  onTransferToComposer: (patch: Partial<StudioDraftState>, message: string) => void,
) {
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
  return { handlePrev, handleNext, handleLoadExample, handleTransfer };
}

export function StudioStorySeriesSection({
  stories,
  onTransferToComposer,
}: {
  readonly stories: readonly StoryDto[];
  readonly onTransferToComposer: (patch: Partial<StudioDraftState>, message: string) => void;
}) {
  const [activeStep, setActiveStep] = useState(1);
  const [state, setState] = useState<StoryPipelineState>(buildSchoolAccountantExample);
  const muts = usePipelineMutations(stories, setState);
  const nav = usePipelineNav(state, setActiveStep, setState, onTransferToComposer);
  return (
    <section
      aria-label="15-Minute Story-to-Series Pipeline Wizard"
      className="space-y-4"
      data-testid="story-series-wizard"
    >
      <PipelineHeader
        activeStep={activeStep}
        onLoadExample={nav.handleLoadExample}
        onSelectStep={setActiveStep}
        state={state}
      />
      <div className={`${PORCELAIN_CARD} space-y-4 p-4`}>
        <PipelineStepHeader
          activeStep={activeStep}
          onNext={nav.handleNext}
          onPrev={nav.handlePrev}
          onTransfer={nav.handleTransfer}
        />
        <ActivePipelineStepContent
          activeStep={activeStep}
          onHookChange={muts.handleHookChange}
          onPatch={muts.handlePatch}
          onPickHook={muts.handlePickHook}
          onSelectStoryId={muts.handleSelectStoryId}
          state={state}
          stories={stories}
        />
        {activeStep < 9 ? (
          <div className="flex justify-end border-t border-[#cbd5e1] pt-3">
            <Button className={BTN_PORCELAIN_SECONDARY} onClick={nav.handleTransfer}>
              Transfer Current Progress to Composer
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
