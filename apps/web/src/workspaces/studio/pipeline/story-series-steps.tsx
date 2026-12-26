import { classifyStrangerPost, detectChairDirection } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SelectField,
  type SelectOption,
} from "../../../components/ui";
import type { StoryDto } from "../../../lib";
import type { StoryPipelineState } from "./story-series-state";
import {
  Step4Hooks,
  Step5TightDraft,
  Step6Sendability,
  Step7Seeded,
  Step8V2Placeholder,
  Step9SeriesFrame,
  type StepProps,
} from "./story-series-late-steps";

function Step1Story({
  state,
  stories,
  onPatch,
  onSelectStoryId,
}: StepProps & {
  readonly stories: readonly StoryDto[];
  readonly onSelectStoryId: (id: string | null) => void;
}) {
  const items: SelectOption[] = useMemo(
    () => [
      { value: "__custom__", label: "Custom / School Accountant Example" },
      ...stories.map((s) => ({ value: s.id, label: s.title })),
    ],
    [stories],
  );
  const handleStoryText = useCallback(
    (storyText: string) => {
      onPatch({ storyText });
    },
    [onPatch],
  );
  return (
    <div className="space-y-3">
      <SelectField
        description="Pick an atomic story from your Vault Story Bank or edit the lived story below."
        items={items}
        label="Story Bank Source"
        onValueChange={onSelectStoryId}
        value={state.storyId ?? "__custom__"}
      />
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>1. Raw Lived Story</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} min-h-[110px]`}
          onValueChange={handleStoryText}
          value={state.storyText}
        />
      </Field>
    </div>
  );
}

function Step2KillInsider({ state, onPatch }: StepProps) {
  const sf = classifyStrangerPost(state.insiderDraft);
  const handleInsider = useCallback(
    (insiderDraft: string) => {
      onPatch({ insiderDraft, insiderKilled: false });
    },
    [onPatch],
  );
  const handleKill = useCallback(() => {
    onPatch({ insiderKilled: true });
  }, [onPatch]);
  return (
    <div className="space-y-3">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          2. Boring Insider First Try (write it so you can kill it)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={handleInsider}
          value={state.insiderDraft}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Stranger audit: <strong>{sf.grade === "S" ? "S · Stranger" : "F · Insider"}</strong> —{" "}
          {sf.insiderSignals[0] ?? "Generic framing hides the story."}
        </FieldDescription>
      </Field>
      <div className="flex items-center gap-3">
        <Button
          className={state.insiderKilled ? BTN_PORCELAIN_SECONDARY : BTN_DANGER_PORCELAIN}
          onClick={handleKill}
        >
          {state.insiderKilled ? "Insider Draft Killed" : "Kill Insider Draft"}
        </Button>
        <span className="text-[12px] text-[#475569]">
          &ldquo;Nobody will ever know how good those thoughts were.&rdquo;
        </span>
      </div>
    </div>
  );
}

function Step3TurnChair({ state, onPatch }: StepProps) {
  const chair = detectChairDirection(state.turnedChairAngle);
  const handleTurn = useCallback(
    (turnedChairAngle: string) => {
      onPatch({ turnedChairAngle });
    },
    [onPatch],
  );
  return (
    <Field className="space-y-1">
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>
        3. Turn the Chair Around (make the reader the main character)
      </FieldLabel>
      <Textarea
        className={`${PORCELAIN_TEXTAREA} min-h-[92px]`}
        onValueChange={handleTurn}
        value={state.turnedChairAngle}
      />
      <FieldDescription className={FIELD_DESC_PORCELAIN}>
        Chair check:{" "}
        <strong>{chair.needsTurn ? "Still author-centered" : "Reader-centered (Your/You)"}</strong>{" "}
        — ask what the reader has lived through.
      </FieldDescription>
    </Field>
  );
}

export function ActivePipelineStepContent(props: {
  readonly activeStep: number;
  readonly state: StoryPipelineState;
  readonly stories: readonly StoryDto[];
  readonly onPatch: (patch: Partial<StoryPipelineState>) => void;
  readonly onSelectStoryId: (id: string | null) => void;
  readonly onHookChange: (idx: number, val: string) => void;
  readonly onPickHook: (idx: number) => void;
}) {
  if (props.activeStep === 1) {
    return (
      <Step1Story
        onPatch={props.onPatch}
        onSelectStoryId={props.onSelectStoryId}
        state={props.state}
        stories={props.stories}
      />
    );
  }
  if (props.activeStep === 2) {
    return <Step2KillInsider onPatch={props.onPatch} state={props.state} />;
  }
  if (props.activeStep === 3) {
    return <Step3TurnChair onPatch={props.onPatch} state={props.state} />;
  }
  if (props.activeStep === 4) {
    return (
      <Step4Hooks
        onHookChange={props.onHookChange}
        onPickHook={props.onPickHook}
        state={props.state}
      />
    );
  }
  if (props.activeStep === 5) {
    return <Step5TightDraft onPatch={props.onPatch} state={props.state} />;
  }
  if (props.activeStep === 6) {
    return <Step6Sendability onPatch={props.onPatch} state={props.state} />;
  }
  if (props.activeStep === 7) {
    return <Step7Seeded onPatch={props.onPatch} state={props.state} />;
  }
  if (props.activeStep === 8) {
    return <Step8V2Placeholder onPatch={props.onPatch} state={props.state} />;
  }
  return <Step9SeriesFrame onPatch={props.onPatch} state={props.state} />;
}
