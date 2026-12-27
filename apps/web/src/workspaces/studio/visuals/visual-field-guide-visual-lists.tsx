import type { FieldGuideVisualBar, FieldGuideVisualBlock } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";
import { DEFAULT_VISUAL_BARS, patchItemAt } from "./visual-field-guide-rule-rows";
import { AccentAndRemoveCells } from "./visual-field-guide-visual-flow";

function clampScore(raw: string, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, Math.round(parsed))) : fallback;
}

interface BarRowProps {
  readonly index: number;
  readonly bar: FieldGuideVisualBar;
  readonly onPatch: (idx: number, patch: Partial<FieldGuideVisualBar>) => void;
  readonly onRemove: (idx: number) => void;
}

function useBarRowHandlers({ index, bar, onPatch, onRemove }: BarRowProps) {
  const handleLabel = useCallback(
    (label: string) => {
      onPatch(index, { label });
    },
    [index, onPatch],
  );
  const handleValueLabel = useCallback(
    (valueLabel: string) => {
      onPatch(index, { valueLabel });
    },
    [index, onPatch],
  );
  const handleScore = useCallback(
    (raw: string) => {
      onPatch(index, { score: clampScore(raw, bar.score) });
    },
    [bar.score, index, onPatch],
  );
  const handleAccent = useCallback(
    (checked: CheckedState) => {
      onPatch(index, { accent: checked === true });
    },
    [index, onPatch],
  );
  const handleRemove = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);
  return { handleLabel, handleValueLabel, handleScore, handleAccent, handleRemove };
}

function VisualBarRow(props: BarRowProps) {
  const h = useBarRowHandlers(props);
  const n = String(props.index + 1);
  return (
    <div className="grid items-end gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-4">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Bar {n} Label</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={h.handleLabel} value={props.bar.label} />
      </Field>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Bar {n} Value</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          onValueChange={h.handleValueLabel}
          value={props.bar.valueLabel}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Bar {n} Score</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          max={100}
          min={0}
          onValueChange={h.handleScore}
          type="number"
          value={String(props.bar.score)}
        />
      </Field>
      <AccentAndRemoveCells
        checked={props.bar.accent === true}
        onAccent={h.handleAccent}
        onRemove={h.handleRemove}
        removeAriaLabel={`Remove Bar ${n}`}
      />
    </div>
  );
}

function useBarsListHandlers(
  visual: FieldGuideVisualBlock,
  onChange: (next: FieldGuideVisualBlock) => void,
) {
  const bars = visual.bars ?? DEFAULT_VISUAL_BARS;
  const keys = useStableRowKeys(bars.length, "fg-vbar");
  const handlePatch = useCallback(
    (idx: number, patch: Partial<FieldGuideVisualBar>) => {
      onChange({ ...visual, bars: patchItemAt(bars, idx, patch) });
    },
    [bars, onChange, visual],
  );
  const handleRemove = useCallback(
    (idx: number) => {
      keys.removeRowKeyAt(idx);
      onChange({ ...visual, bars: bars.filter((_, i) => i !== idx) });
    },
    [bars, keys, onChange, visual],
  );
  const handleAdd = useCallback(() => {
    if (bars.length >= 4) return;
    keys.appendRowKey();
    onChange({
      ...visual,
      bars: [...bars, { label: `Signal ${String(bars.length + 1)}`, valueLabel: "50%", score: 50 }],
    });
  }, [bars, keys, onChange, visual]);
  return { bars, keys, handlePatch, handleRemove, handleAdd };
}

export function VisualBarsEditor({
  visual,
  onChange,
}: {
  readonly visual: FieldGuideVisualBlock;
  readonly onChange: (next: FieldGuideVisualBlock) => void;
}) {
  const b = useBarsListHandlers(visual, onChange);
  return (
    <div className="space-y-2" data-testid="fg-visual-editor-bars">
      <div className="flex items-center justify-between gap-2">
        <span className={FIELD_LABEL_PORCELAIN}>Signal Bars Data (up to 4)</span>
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={b.bars.length >= 4}
          onClick={b.handleAdd}
        >
          Add Signal Bar
        </Button>
      </div>
      {b.bars.map((bar, idx) => (
        <VisualBarRow
          key={b.keys.rowKeys[idx]}
          bar={bar}
          index={idx}
          onPatch={b.handlePatch}
          onRemove={b.handleRemove}
        />
      ))}
    </div>
  );
}
