import type { FieldGuideDataRow, FieldGuideSlideChartSpec } from "@x-guru/charts";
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
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";
import { DataRowInput, patchItemAt } from "./visual-field-guide-rule-rows";
import {
  RuleFixStepsList,
  RuleVisualBlockSection,
  useRuleFixStepHandlers,
  useRuleVisualHandlers,
} from "./visual-field-guide-rule-sections";

function useRuleTextHandlers(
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
  return { handleRuleNum, handleQuote, handleMistake, handleProofNote, handleFixThesis };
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

interface RuleFixSectionProps {
  readonly spec: FieldGuideSlideChartSpec;
  readonly t: ReturnType<typeof useRuleTextHandlers>;
  readonly f: ReturnType<typeof useRuleFixStepHandlers>;
}

function RuleFixSection({ spec, t, f }: RuleFixSectionProps) {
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
      <RuleFixStepsList f={f} />
    </>
  );
}

interface RuleHeaderProps {
  readonly spec: FieldGuideSlideChartSpec;
  readonly t: ReturnType<typeof useRuleTextHandlers>;
  readonly v: ReturnType<typeof useRuleVisualHandlers>;
}

function RuleHeaderAndMistakeFields({ spec, t, v }: RuleHeaderProps) {
  const defaultRuleNumber = String(spec.slideNumber).padStart(2, "0");
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-12">
        <Field className="space-y-1 sm:col-span-3">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Rule Numeral</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={t.handleRuleNum}
            placeholder={defaultRuleNumber}
            value={spec.ruleNumber ?? defaultRuleNumber}
          />
        </Field>
        <Field className="space-y-1 sm:col-span-9">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Problem Quote (Italic)</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={t.handleQuote}
            value={spec.problemQuote ?? ""}
          />
        </Field>
      </div>
      <RuleVisualBlockSection v={v} visual={spec.visual} />
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>The Mistake (Left Column)</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={t.handleMistake}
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
  const t = useRuleTextHandlers(spec, onChange);
  const v = useRuleVisualHandlers(spec, onChange);
  const d = useRuleDataHandlers(spec, onChange);
  const f = useRuleFixStepHandlers(spec, onChange);

  return (
    <div className="space-y-3" data-testid="field-guide-rule-fields">
      <RuleHeaderAndMistakeFields spec={spec} t={t} v={v} />
      <RuleDataListSection d={d} />
      <RuleFixSection f={f} spec={spec} t={t} />
    </div>
  );
}
