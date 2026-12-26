import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { validateSendability } from "@x-guru/core";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../../components/ui";
import type { StoryPipelineState } from "./story-series-state";

const HOOK_INDICES = [0, 1, 2, 3, 4] as const;

export interface StepProps {
  readonly state: StoryPipelineState;
  readonly onPatch: (patch: Partial<StoryPipelineState>) => void;
}

function PipelineHookRow({
  index,
  value,
  selected,
  onChange,
  onSelect,
}: {
  readonly index: number;
  readonly value: string;
  readonly selected: boolean;
  readonly onChange: (idx: number, val: string) => void;
  readonly onSelect: (idx: number) => void;
}) {
  const handleValue = useCallback(
    (v: string) => {
      onChange(index, v);
    },
    [index, onChange],
  );
  const handlePick = useCallback(() => {
    onSelect(index);
  }, [index, onSelect]);
  return (
    <div className="flex items-end gap-2">
      <Field className="flex-1 space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Hook Line #{String(index + 1)} {index >= 3 ? "(Real voice zone)" : ""}
        </FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleValue} value={value} />
      </Field>
      <Button className={selected ? BTN_PRIMARY : BTN_PORCELAIN_SECONDARY} onClick={handlePick}>
        {selected ? "Selected" : "Pick"}
      </Button>
    </div>
  );
}

export function Step4Hooks({
  state,
  onHookChange,
  onPickHook,
}: {
  readonly state: StoryPipelineState;
  readonly onHookChange: (idx: number, val: string) => void;
  readonly onPickHook: (idx: number) => void;
}) {
  return (
    <div className="space-y-2.5">
      <p className="text-[12px] text-[#475569]">
        Write 5 candidate first lines. Pick the one with concrete numbers you can picture.
      </p>
      {HOOK_INDICES.map((idx) => (
        <PipelineHookRow
          key={`hook-slot-${String(idx + 1)}`}
          index={idx}
          onChange={onHookChange}
          onSelect={onPickHook}
          selected={state.selectedHookIndex === idx}
          value={state.hooks[idx] ?? ""}
        />
      ))}
    </div>
  );
}

export function Step5TightDraft({ state, onPatch }: StepProps) {
  const handleDraft = useCallback(
    (tightDraft: string) => {
      onPatch({ tightDraft });
    },
    [onPatch],
  );
  return (
    <Field className="space-y-1.5">
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>
        5. Tight Draft (concrete numbers + crisp closing question)
      </FieldLabel>
      <Textarea
        className={`${PORCELAIN_TEXTAREA} min-h-[170px]`}
        onValueChange={handleDraft}
        value={state.tightDraft}
      />
      <FieldDescription className={FIELD_DESC_PORCELAIN}>
        Phone in one hand, sandwich in the other. Cut every filler sentence.
      </FieldDescription>
    </Field>
  );
}

export function Step6Sendability({ state, onPatch }: StepProps) {
  const sendCheck = validateSendability({
    recipient: state.sendabilityWho,
    reason: state.sendabilityWhy,
  });
  const handleWho = useCallback(
    (sendabilityWho: string) => {
      onPatch({ sendabilityWho });
    },
    [onPatch],
  );
  const handleWhy = useCallback(
    (sendabilityWhy: string) => {
      onPatch({ sendabilityWhy });
    },
    [onPatch],
  );
  const boxClass = sendCheck.valid
    ? "rounded-[6px] border border-[#22b14c] bg-[#f0fdf4] px-3 py-2 text-[12px] font-semibold text-[#125c28]"
    : "rounded-[6px] border border-[#ffc20e] bg-[#fefce8] px-3 py-2 text-[12px] font-semibold text-[#b45309]";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>6. Someone will send this to…</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={handleWho}
            placeholder="a nurse, a cofounder, their brother"
            value={state.sendabilityWho}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>…because…</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={handleWhy}
            placeholder="their office bought something even sillier"
            value={state.sendabilityWhy}
          />
        </Field>
      </div>
      <p className={boxClass}>
        {sendCheck.valid
          ? `Sendability locked: "${sendCheck.formattedSentence}"`
          : (sendCheck.issues[0]?.message ?? "Name one specific person.")}
      </p>
    </div>
  );
}

export function Step7Seeded({ state, onPatch }: StepProps) {
  const handleSeeded = useCallback(
    (seededFirstComment: string) => {
      onPatch({ seededFirstComment });
    },
    [onPatch],
  );
  return (
    <Field className="space-y-1.5">
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>
        7. Seeded Playful First Comment (Ch 10)
      </FieldLabel>
      <Input
        className={PORCELAIN_INPUT}
        onValueChange={handleSeeded}
        placeholder='e.g. "US is ok )"'
        value={state.seededFirstComment}
      />
    </Field>
  );
}

export function Step8V2Placeholder({ state, onPatch }: StepProps) {
  const handleV2 = useCallback(
    (v2Placeholder: string) => {
      onPatch({ v2Placeholder });
    },
    [onPatch],
  );
  return (
    <Field className="space-y-1.5">
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>
        8. Same-Day V2 Placeholder (if comments pour in)
      </FieldLabel>
      <Textarea
        className={`${PORCELAIN_TEXTAREA} min-h-[96px]`}
        onValueChange={handleV2}
        placeholder="I read 400 comments. Here are the 20 best reader receipts..."
        value={state.v2Placeholder}
      />
    </Field>
  );
}

export function Step9SeriesFrame({ state, onPatch }: StepProps) {
  const handleSeries = useCallback(
    (seriesTemplate: string) => {
      onPatch({ seriesTemplate });
    },
    [onPatch],
  );
  const handleEpisodes = useCallback(
    (nextEpisodes: string) => {
      onPatch({ nextEpisodes });
    },
    [onPatch],
  );
  return (
    <div className="space-y-3">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          9. Repeatable Series Template Frame
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={handleSeries}
          placeholder='e.g. "The dumbest things that ___ bought"'
          value={state.seriesTemplate}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Next 3 Episodes (one per line)</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} min-h-[84px]`}
          onValueChange={handleEpisodes}
          placeholder={"Hospitals\nArmies\nFirst-year couples"}
          value={state.nextEpisodes}
        />
      </Field>
    </div>
  );
}
