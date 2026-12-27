import type {
  FieldGuideFixStep,
  FieldGuideSlideChartSpec,
  FieldGuideVisualBlock,
  FieldGuideVisualKind,
} from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SelectField,
  type SelectOption,
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";
import {
  FixStepEditorCard,
  defaultVisualForKind,
  patchItemAt,
} from "./visual-field-guide-rule-rows";
import { FieldGuideVisualBlockEditor } from "./visual-field-guide-visual-editor";

const VISUAL_KIND_ITEMS: SelectOption<FieldGuideVisualKind>[] = [
  { value: "bars", label: "Horizontal Signal Bars" },
  { value: "comparison", label: "Left vs Right Comparison" },
  { value: "flow", label: "Horizontal Process Flow" },
  { value: "callout", label: "Editorial Stat Callout" },
];

export function useRuleVisualHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const handleVisualKind = useCallback(
    (next: string | null) => {
      if (next === "bars" || next === "comparison" || next === "flow" || next === "callout") {
        onChange({ ...spec, visual: defaultVisualForKind(next, spec.visual) });
      }
    },
    [onChange, spec],
  );
  const handleVisualCaption = useCallback(
    (caption: string) => {
      if (spec.visual !== undefined) {
        onChange({ ...spec, visual: { ...spec.visual, caption } });
      }
    },
    [onChange, spec],
  );
  const handleVisualChange = useCallback(
    (visual: FieldGuideVisualBlock) => {
      onChange({ ...spec, visual });
    },
    [onChange, spec],
  );
  const handleAddVisual = useCallback(() => {
    onChange({ ...spec, visual: defaultVisualForKind("bars") });
  }, [onChange, spec]);
  const handleRemoveVisual = useCallback(() => {
    onChange({ ...spec, visual: undefined });
  }, [onChange, spec]);
  return {
    handleVisualKind,
    handleVisualCaption,
    handleVisualChange,
    handleAddVisual,
    handleRemoveVisual,
  };
}

export function useRuleFixStepHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const fixSteps = spec.fixSteps ?? [];
  const fixKeys = useStableRowKeys(fixSteps.length, "fg-fix");
  const handlePatchFix = useCallback(
    (idx: number, patch: Partial<FieldGuideFixStep>) => {
      onChange({ ...spec, fixSteps: patchItemAt(spec.fixSteps ?? [], idx, patch) });
    },
    [onChange, spec],
  );
  const handleAddFix = useCallback(() => {
    const cur = spec.fixSteps ?? [];
    if (cur.length >= 3) return;
    fixKeys.appendRowKey();
    onChange({
      ...spec,
      fixSteps: [...cur, { title: `Step ${String(cur.length + 1)}`, detail: "Concrete action" }],
    });
  }, [fixKeys, onChange, spec]);
  const handleRemoveFix = useCallback(
    (idx: number) => {
      fixKeys.removeRowKeyAt(idx);
      onChange({ ...spec, fixSteps: (spec.fixSteps ?? []).filter((_, i) => i !== idx) });
    },
    [fixKeys, onChange, spec],
  );
  return { fixSteps, fixKeys, handlePatchFix, handleAddFix, handleRemoveFix };
}

interface RuleVisualSectionProps {
  readonly visual: FieldGuideVisualBlock | undefined;
  readonly v: ReturnType<typeof useRuleVisualHandlers>;
}

function RuleVisualEmptyState({ onAdd }: { readonly onAdd: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5"
      data-testid="fg-visual-block-empty"
    >
      <p className="text-[12px] text-[#475569]">
        No schematic visual block configured — the slide renders an empty frame.
      </p>
      <Button className={BTN_PORCELAIN_SECONDARY} data-testid="fg-add-visual-btn" onClick={onAdd}>
        Add Visual Block
      </Button>
    </div>
  );
}

export function RuleVisualBlockSection({ visual, v }: RuleVisualSectionProps) {
  if (visual === undefined) {
    return <RuleVisualEmptyState onAdd={v.handleAddVisual} />;
  }
  return (
    <div className="space-y-2.5">
      <div className="grid items-end gap-3 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <SelectField
            items={VISUAL_KIND_ITEMS}
            label="Schematic Visual Block"
            onValueChange={v.handleVisualKind}
            value={visual.kind}
          />
        </div>
        <Field className="space-y-1 sm:col-span-5">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Visual Caption</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={v.handleVisualCaption}
            value={visual.caption ?? ""}
          />
        </Field>
        <div className="sm:col-span-2">
          <Button
            aria-label="Remove Visual Block"
            className={BTN_DANGER_PORCELAIN}
            onClick={v.handleRemoveVisual}
          >
            Remove
          </Button>
        </div>
      </div>
      <FieldGuideVisualBlockEditor onChange={v.handleVisualChange} visual={visual} />
    </div>
  );
}

export function RuleFixStepsList({ f }: { readonly f: ReturnType<typeof useRuleFixStepHandlers> }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={FIELD_LABEL_PORCELAIN}>THE FIX — Action Steps (up to 3)</span>
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          data-testid="fg-add-fix-step-btn"
          disabled={f.fixSteps.length >= 3}
          onClick={f.handleAddFix}
        >
          Add Fix Step
        </Button>
      </div>
      {f.fixSteps.length === 0 ? (
        <p
          className="rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-[12px] text-[#475569]"
          data-testid="fg-fix-steps-empty"
        >
          No fix steps configured — the slide currently renders 0 bottom action cards.
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-3">
          {f.fixSteps.slice(0, 3).map((step, idx) => (
            <FixStepEditorCard
              key={f.fixKeys.rowKeys[idx]}
              index={idx}
              onPatch={f.handlePatchFix}
              onRemove={f.handleRemoveFix}
              step={step}
            />
          ))}
        </div>
      )}
    </div>
  );
}
