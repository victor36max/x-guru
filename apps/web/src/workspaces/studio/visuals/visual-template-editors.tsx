import type { RankingItem, UnfairRankingChartSpec } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";

export { BeforeAfterEditor } from "./visual-before-after-editor";

function useRankingRowHandlers(
  index: number,
  onPatch: (idx: number, patch: Partial<RankingItem>) => void,
  onRemove: (idx: number) => void,
) {
  const handleLabel = useCallback(
    (label: string) => {
      onPatch(index, { label });
    },
    [index, onPatch],
  );
  const handleVal = useCallback(
    (valueLabel: string) => {
      onPatch(index, { valueLabel });
    },
    [index, onPatch],
  );
  const handleScore = useCallback(
    (v: string) => {
      const n = Number(v);
      if (!Number.isNaN(n)) {
        onPatch(index, { score: Math.max(0, Math.min(100, n)) });
      }
    },
    [index, onPatch],
  );
  const handleDebatable = useCallback(
    (c: boolean | "indeterminate") => {
      onPatch(index, { debatable: c === true });
    },
    [index, onPatch],
  );
  const handleRemove = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);
  return { handleLabel, handleVal, handleScore, handleDebatable, handleRemove };
}

interface RankingRowProps {
  readonly index: number;
  readonly item: RankingItem;
  readonly onPatch: (idx: number, patch: Partial<RankingItem>) => void;
  readonly onRemove: (idx: number) => void;
}

function RankingRowEditor({ index, item, onPatch, onRemove }: RankingRowProps) {
  const h = useRankingRowHandlers(index, onPatch, onRemove);
  return (
    <div className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5">
      <div className="grid gap-2 sm:grid-cols-12">
        <Field className="space-y-1 sm:col-span-6">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>#{String(index + 1)} Label</FieldLabel>
          <Input className={PORCELAIN_INPUT} onValueChange={h.handleLabel} value={item.label} />
        </Field>
        <Field className="space-y-1 sm:col-span-3">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Value Label</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleVal}
            value={item.valueLabel ?? ""}
          />
        </Field>
        <Field className="space-y-1 sm:col-span-3">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Score (0-100)</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={h.handleScore}
            type="number"
            value={String(item.score ?? 50)}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CheckboxField
          checked={item.debatable === true}
          className="flex items-center gap-2"
          label="Debatable (!)"
          onCheckedChange={h.handleDebatable}
        />
        <Button className={BTN_DANGER_PORCELAIN} onClick={h.handleRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
}

function renumberRanking(items: readonly RankingItem[], skipIndex: number): RankingItem[] {
  const result: RankingItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (i !== skipIndex && item !== undefined) {
      result.push({ ...item, rank: result.length + 1 });
    }
  }
  return result;
}

function useRankingSpecHandlers(
  spec: UnfairRankingChartSpec,
  onChange: (next: UnfairRankingChartSpec) => void,
) {
  const { rowKeys, appendRowKey, removeRowKeyAt } = useStableRowKeys(spec.items.length, "rank");
  const handleMetric = useCallback(
    (metricLabel: string) => {
      onChange({ ...spec, metricLabel });
    },
    [onChange, spec],
  );
  const handlePatch = useCallback(
    (idx: number, patch: Partial<RankingItem>) => {
      onChange({
        ...spec,
        items: spec.items.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
      });
    },
    [onChange, spec],
  );
  const handleRemove = useCallback(
    (idx: number) => {
      removeRowKeyAt(idx);
      onChange({ ...spec, items: renumberRanking(spec.items, idx) });
    },
    [onChange, removeRowKeyAt, spec],
  );
  const handleAdd = useCallback(() => {
    const rank = spec.items.length + 1;
    appendRowKey();
    onChange({
      ...spec,
      items: [
        ...spec.items,
        { rank, label: `Ranked item ${String(rank)}`, valueLabel: "50/100", score: 50 },
      ],
    });
  }, [appendRowKey, onChange, spec]);
  return { rowKeys, handleMetric, handlePatch, handleRemove, handleAdd };
}

export function UnfairRankingEditor({
  spec,
  onChange,
}: {
  readonly spec: UnfairRankingChartSpec;
  readonly onChange: (next: UnfairRankingChartSpec) => void;
}) {
  const h = useRankingSpecHandlers(spec, onChange);
  return (
    <div className="space-y-2.5">
      <div className="flex items-end justify-between gap-2">
        <Field className="flex-1 space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Metric Column Label</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleMetric}
            value={spec.metricLabel ?? ""}
          />
        </Field>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={h.handleAdd}>
          Add Rank Row
        </Button>
      </div>
      {spec.items.map((item, idx) => (
        <RankingRowEditor
          key={h.rowKeys[idx]}
          index={idx}
          item={item}
          onPatch={h.handlePatch}
          onRemove={h.handleRemove}
        />
      ))}
    </div>
  );
}
