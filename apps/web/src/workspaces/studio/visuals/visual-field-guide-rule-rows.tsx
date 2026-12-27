import type {
  FieldGuideDataRow,
  FieldGuideFixStep,
  FieldGuideVisualBar,
  FieldGuideVisualBlock,
  FieldGuideVisualCallout,
  FieldGuideVisualComparison,
  FieldGuideVisualFlowNode,
  FieldGuideVisualKind,
} from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_DANGER_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../../components/ui";

export function parseSummaryParagraphs(raw: string): string[] {
  return raw
    .split(/\r?\n+/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function patchItemAt<T extends object>(
  items: readonly T[],
  idx: number,
  patch: Partial<T>,
): T[] {
  const next = [...items];
  const current = next[idx];
  if (current !== undefined) {
    next[idx] = { ...current, ...patch };
  }
  return next;
}

export const FALLBACK_FIX_STEPS: readonly FieldGuideFixStep[] = [
  { title: "Step 1", detail: "Action one" },
  { title: "Step 2", detail: "Action two" },
  { title: "Step 3", detail: "Action three" },
];

export const DEFAULT_VISUAL_BARS: readonly FieldGuideVisualBar[] = [
  { label: "Original Post", valueLabel: "100%", score: 100, accent: true },
  { label: "Mutual Reply", valueLabel: "75%", score: 75 },
];

export const DEFAULT_VISUAL_COMPARISON: FieldGuideVisualComparison = {
  leftLabel: "COLD REPLY",
  leftValue: "5 pts",
  leftSub: "Filtered out of For You",
  rightLabel: "MUTUAL REPLY",
  rightValue: "20 pts (4x)",
  rightSub: "Boosts conversation graph",
};

export const DEFAULT_VISUAL_FLOW: readonly FieldGuideVisualFlowNode[] = [
  { label: "Ship Post", sub: "Pass 5-Check Gate", accent: true },
  { label: "Stay 2 Hours", sub: "Answer early replies" },
  { label: "Promote Winner", sub: "Turn best reply into V2" },
];

export const DEFAULT_VISUAL_CALLOUT: FieldGuideVisualCallout = {
  badge: "ALGORITHM WEIGHT",
  stat: "4x",
  caption: "Mutual-follower replies carry 20 pts vs 5 pts for non-mutuals",
};

export function defaultVisualForKind(
  kind: FieldGuideVisualKind,
  prev?: FieldGuideVisualBlock,
): FieldGuideVisualBlock {
  const caption = prev?.caption ?? "Field measurement";
  if (kind === "bars") {
    return { kind, caption, bars: prev?.bars ?? [...DEFAULT_VISUAL_BARS] };
  }
  if (kind === "comparison") {
    return { kind, caption, comparison: prev?.comparison ?? { ...DEFAULT_VISUAL_COMPARISON } };
  }
  if (kind === "flow") {
    return { kind, caption, flow: prev?.flow ?? [...DEFAULT_VISUAL_FLOW] };
  }
  return { kind: "callout", caption, callout: prev?.callout ?? { ...DEFAULT_VISUAL_CALLOUT } };
}

export function DataRowInput({
  index,
  row,
  onPatch,
  onRemove,
}: {
  readonly index: number;
  readonly row: FieldGuideDataRow;
  readonly onPatch: (idx: number, patch: Partial<FieldGuideDataRow>) => void;
  readonly onRemove: (idx: number) => void;
}) {
  const handleLabel = useCallback(
    (label: string) => {
      onPatch(index, { label });
    },
    [index, onPatch],
  );
  const handleVal = useCallback(
    (value: string) => {
      onPatch(index, { value });
    },
    [index, onPatch],
  );
  const handleRemove = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);

  return (
    <div className="grid items-end gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-6">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Data Row {String(index + 1)} Label
        </FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleLabel} value={row.label} />
      </Field>
      <Field className="space-y-1 sm:col-span-4">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Value</FieldLabel>
        <Input className={`${PORCELAIN_INPUT} tnum`} onValueChange={handleVal} value={row.value} />
      </Field>
      <div className="sm:col-span-2">
        <Button className={BTN_DANGER_PORCELAIN} onClick={handleRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
}

export function FixStepEditorCard({
  index,
  step,
  onPatch,
}: {
  readonly index: number;
  readonly step: FieldGuideFixStep;
  readonly onPatch: (idx: number, patch: Partial<FieldGuideFixStep>) => void;
}) {
  const handleTitle = useCallback(
    (title: string) => {
      onPatch(index, { title });
    },
    [index, onPatch],
  );
  const handleDetail = useCallback(
    (detail: string) => {
      onPatch(index, { detail });
    },
    [index, onPatch],
  );
  return (
    <div className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Fix Step {String(index + 1)} Title
        </FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleTitle} value={step.title} />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Fix Step {String(index + 1)} Detail
        </FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleDetail} value={step.detail} />
      </Field>
    </div>
  );
}
