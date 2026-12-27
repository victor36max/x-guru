import type {
  FieldGuideDataRow,
  FieldGuideFixStep,
  FieldGuideSlideChartSpec,
  FieldGuideVisualBlock,
  FieldGuideVisualKind,
} from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SelectField,
  type SelectOption,
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";
import {
  DataRowInput,
  FALLBACK_FIX_STEPS,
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

function useRuleHeaderHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const handleRuleNum = useCallback(
    (ruleNumber: string) => {
      onChange({ ...spec, ruleNumber });
    },
    [onChange, spec],
  );
  const handleQuote = useCallback(
    (problemQuote: string) => {
      onChange({ ...spec, problemQuote });
    },
    [onChange, spec],
  );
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
      onChange({ ...spec, visual: { ...(spec.visual ?? defaultVisualForKind("bars")), caption } });
    },
    [onChange, spec],
  );
  const handleVisualChange = useCallback(
    (visual: FieldGuideVisualBlock) => {
      onChange({ ...spec, visual });
    },
    [onChange, spec],
  );
  return { handleRuleNum, handleQuote, handleVisualKind, handleVisualCaption, handleVisualChange };
}

function useRuleTextHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const handleMistake = useCallback(
    (mistakeBody: string) => {
      onChange({ ...spec, mistakeBody });
    },
    [onChange, spec],
  );
  const handleProofNote = useCallback(
    (proofNote: string) => {
      onChange({ ...spec, proofNote });
    },
    [onChange, spec],
  );
  const handleFixThesis = useCallback(
    (fixThesis: string) => {
      onChange({ ...spec, fixThesis });
    },
    [onChange, spec],
  );
  const handlePatchFix = useCallback(
    (idx: number, patch: Partial<FieldGuideFixStep>) => {
      const cur =
        spec.fixSteps !== undefined && spec.fixSteps.length > 0
          ? spec.fixSteps
          : FALLBACK_FIX_STEPS;
      onChange({ ...spec, fixSteps: patchItemAt(cur, idx, patch) });
    },
    [onChange, spec],
  );
  return { handleMistake, handleProofNote, handleFixThesis, handlePatchFix };
}

function useRuleDataHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const dataRows = spec.dataRows ?? [];
  const dataKeys = useStableRowKeys(dataRows.length, "fg-data");
  const handlePatchData = useCallback(
    (idx: number, patch: Partial<FieldGuideDataRow>) => {
      onChange({ ...spec, dataRows: patchItemAt(spec.dataRows ?? [], idx, patch) });
    },
    [onChange, spec],
  );
  const handleRemoveData = useCallback(
    (idx: number) => {
      dataKeys.removeRowKeyAt(idx);
      onChange({ ...spec, dataRows: (spec.dataRows ?? []).filter((_, i) => i !== idx) });
    },
    [dataKeys, onChange, spec],
  );
  const handleAddData = useCallback(() => {
    const cur = spec.dataRows ?? [];
    dataKeys.appendRowKey();
    onChange({
      ...spec,
      dataRows: [...cur, { label: `Metric ${String(cur.length + 1)}`, value: "0%" }],
    });
  }, [dataKeys, onChange, spec]);
  return { dataRows, dataKeys, handlePatchData, handleRemoveData, handleAddData };
}

function RuleDataListSection({ d }: { readonly d: ReturnType<typeof useRuleDataHandlers> }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={FIELD_LABEL_PORCELAIN}>The Data (Key / Value Rows)</span>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={d.handleAddData}>
          Add Data Row
        </Button>
      </div>
      {d.dataRows.map((row, idx) => (
        <DataRowInput
          key={d.dataKeys.rowKeys[idx]}
          index={idx}
          onPatch={d.handlePatchData}
          onRemove={d.handleRemoveData}
          row={row}
        />
      ))}
    </div>
  );
}

function RuleFixSection({
  spec,
  t,
}: {
  readonly spec: FieldGuideSlideChartSpec;
  readonly t: ReturnType<typeof useRuleTextHandlers>;
}) {
  const fixSteps =
    spec.fixSteps !== undefined && spec.fixSteps.length > 0 ? spec.fixSteps : FALLBACK_FIX_STEPS;
  return (
    <>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Real-Account Proof Note (Optional)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={t.handleProofNote}
          value={spec.proofNote ?? ""}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>THE FIX — Bold Thesis</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={t.handleFixThesis}
          value={spec.fixThesis ?? ""}
        />
      </Field>
      <div className="grid gap-2.5 sm:grid-cols-3">
        {fixSteps.slice(0, 3).map((step, idx) => (
          <FixStepEditorCard
            key={`fix-slot-${String(idx + 1)}`}
            index={idx}
            onPatch={t.handlePatchFix}
            step={step}
          />
        ))}
      </div>
    </>
  );
}

interface RuleHeaderProps {
  readonly spec: FieldGuideSlideChartSpec;
  readonly h: ReturnType<typeof useRuleHeaderHandlers>;
  readonly onMistake: (mistakeBody: string) => void;
}

function RuleHeaderAndMistakeFields({ spec, h, onMistake }: RuleHeaderProps) {
  const activeVisual = spec.visual ?? defaultVisualForKind("bars");
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Rule Numeral</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={h.handleRuleNum}
            value={spec.ruleNumber ?? "01"}
          />
        </Field>
        <SelectField
          items={VISUAL_KIND_ITEMS}
          label="Schematic Visual Block"
          onValueChange={h.handleVisualKind}
          value={activeVisual.kind}
        />
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Visual Caption</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleVisualCaption}
            value={activeVisual.caption ?? ""}
          />
        </Field>
      </div>
      <FieldGuideVisualBlockEditor onChange={h.handleVisualChange} visual={activeVisual} />
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Problem Quote (Italic)</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleQuote}
          value={spec.problemQuote ?? ""}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>The Mistake (Left Column)</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={onMistake}
          rows={3}
          value={spec.mistakeBody ?? ""}
        />
      </Field>
    </>
  );
}

export function FieldGuideRuleFields({
  spec,
  onChange,
}: {
  readonly spec: FieldGuideSlideChartSpec;
  readonly onChange: (next: FieldGuideSlideChartSpec) => void;
}) {
  const h = useRuleHeaderHandlers(spec, onChange);
  const t = useRuleTextHandlers(spec, onChange);
  const d = useRuleDataHandlers(spec, onChange);

  return (
    <div className="space-y-3" data-testid="field-guide-rule-fields">
      <RuleHeaderAndMistakeFields h={h} onMistake={t.handleMistake} spec={spec} />
      <RuleDataListSection d={d} />
      <RuleFixSection spec={spec} t={t} />
    </div>
  );
}
