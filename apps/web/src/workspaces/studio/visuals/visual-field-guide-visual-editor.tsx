import type {
  FieldGuideVisualBlock,
  FieldGuideVisualCallout,
  FieldGuideVisualComparison,
} from "@x-guru/charts";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import { FIELD_LABEL_PORCELAIN, PORCELAIN_INPUT } from "../../../components/ui";
import { DEFAULT_VISUAL_CALLOUT, DEFAULT_VISUAL_COMPARISON } from "./visual-field-guide-rule-rows";
import { VisualFlowEditor } from "./visual-field-guide-visual-flow";
import { VisualBarsEditor } from "./visual-field-guide-visual-lists";

function ComparisonSideFields({
  sidePrefix,
  label,
  value,
  sub,
  onPatch,
}: {
  readonly sidePrefix: "Left" | "Right";
  readonly label: string;
  readonly value: string;
  readonly sub: string;
  readonly onPatch: (patch: Partial<FieldGuideVisualComparison>) => void;
}) {
  const isLeft = sidePrefix === "Left";
  const handleLabel = useCallback(
    (next: string) => {
      onPatch(isLeft ? { leftLabel: next } : { rightLabel: next });
    },
    [isLeft, onPatch],
  );
  const handleValue = useCallback(
    (next: string) => {
      onPatch(isLeft ? { leftValue: next } : { rightValue: next });
    },
    [isLeft, onPatch],
  );
  const handleSub = useCallback(
    (next: string) => {
      onPatch(isLeft ? { leftSub: next } : { rightSub: next });
    },
    [isLeft, onPatch],
  );
  return (
    <div className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>{sidePrefix} Card Label</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleLabel} value={label} />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>{sidePrefix} Card Value</FieldLabel>
        <Input className={`${PORCELAIN_INPUT} tnum`} onValueChange={handleValue} value={value} />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>{sidePrefix} Card Subtext</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleSub} value={sub} />
      </Field>
    </div>
  );
}

function VisualComparisonEditor({
  visual,
  onChange,
}: {
  readonly visual: FieldGuideVisualBlock;
  readonly onChange: (next: FieldGuideVisualBlock) => void;
}) {
  const comp = visual.comparison ?? DEFAULT_VISUAL_COMPARISON;
  const patch = useCallback(
    (partial: Partial<FieldGuideVisualComparison>) => {
      onChange({ ...visual, comparison: { ...comp, ...partial } });
    },
    [comp, onChange, visual],
  );
  return (
    <div className="grid gap-2.5 sm:grid-cols-2" data-testid="fg-visual-editor-comparison">
      <ComparisonSideFields
        label={comp.leftLabel}
        onPatch={patch}
        sidePrefix="Left"
        sub={comp.leftSub ?? ""}
        value={comp.leftValue}
      />
      <ComparisonSideFields
        label={comp.rightLabel}
        onPatch={patch}
        sidePrefix="Right"
        sub={comp.rightSub ?? ""}
        value={comp.rightValue}
      />
    </div>
  );
}

function useCalloutHandlers(
  callout: FieldGuideVisualCallout,
  visual: FieldGuideVisualBlock,
  onChange: (next: FieldGuideVisualBlock) => void,
) {
  const patch = useCallback(
    (partial: Partial<FieldGuideVisualCallout>) => {
      onChange({ ...visual, callout: { ...callout, ...partial } });
    },
    [callout, onChange, visual],
  );
  const handleBadge = useCallback(
    (badge: string) => {
      patch({ badge });
    },
    [patch],
  );
  const handleStat = useCallback(
    (stat: string) => {
      patch({ stat });
    },
    [patch],
  );
  const handleCaption = useCallback(
    (caption: string) => {
      patch({ caption });
    },
    [patch],
  );
  return { handleBadge, handleStat, handleCaption };
}

function VisualCalloutEditor({
  visual,
  onChange,
}: {
  readonly visual: FieldGuideVisualBlock;
  readonly onChange: (next: FieldGuideVisualBlock) => void;
}) {
  const callout = visual.callout ?? DEFAULT_VISUAL_CALLOUT;
  const h = useCalloutHandlers(callout, visual, onChange);

  return (
    <div
      className="grid gap-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12"
      data-testid="fg-visual-editor-callout"
    >
      <Field className="space-y-1 sm:col-span-3">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Callout Badge</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleBadge}
          value={callout.badge ?? ""}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-3">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Callout Stat</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          onValueChange={h.handleStat}
          value={callout.stat}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-6">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Callout Caption</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleCaption}
          value={callout.caption}
        />
      </Field>
    </div>
  );
}

export function FieldGuideVisualBlockEditor({
  visual,
  onChange,
}: {
  readonly visual: FieldGuideVisualBlock;
  readonly onChange: (next: FieldGuideVisualBlock) => void;
}) {
  if (visual.kind === "bars") return <VisualBarsEditor onChange={onChange} visual={visual} />;
  if (visual.kind === "comparison") {
    return <VisualComparisonEditor onChange={onChange} visual={visual} />;
  }
  if (visual.kind === "flow") return <VisualFlowEditor onChange={onChange} visual={visual} />;
  return <VisualCalloutEditor onChange={onChange} visual={visual} />;
}
