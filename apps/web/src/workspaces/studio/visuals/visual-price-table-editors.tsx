import type {
  PriceBreakdownChartSpec,
  PriceBreakdownItem,
  TableChartSpec,
  TableRow,
} from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";

function usePriceRowHandlers(
  index: number,
  onPatch: (idx: number, patch: Partial<PriceBreakdownItem>) => void,
  onRemove: (idx: number) => void,
) {
  const handleLabel = useCallback(
    (label: string) => {
      onPatch(index, { label });
    },
    [index, onPatch],
  );
  const handleAmount = useCallback(
    (v: string) => {
      const n = Number(v);
      if (!Number.isNaN(n) && n >= 0) {
        onPatch(index, { amount: n, formattedValue: `$${String(n)}` });
      }
    },
    [index, onPatch],
  );
  const handleFmt = useCallback(
    (formattedValue: string) => {
      onPatch(index, { formattedValue });
    },
    [index, onPatch],
  );
  const handleRemove = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);
  return { handleLabel, handleAmount, handleFmt, handleRemove };
}

function PriceRowEditor({
  index,
  item,
  onPatch,
  onRemove,
}: {
  readonly index: number;
  readonly item: PriceBreakdownItem;
  readonly onPatch: (idx: number, patch: Partial<PriceBreakdownItem>) => void;
  readonly onRemove: (idx: number) => void;
}) {
  const h = usePriceRowHandlers(index, onPatch, onRemove);
  return (
    <div className="grid items-end gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-5">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Line Item {String(index + 1)}</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={h.handleLabel} value={item.label} />
      </Field>
      <Field className="space-y-1 sm:col-span-3">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Amount</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          onValueChange={h.handleAmount}
          type="number"
          value={String(item.amount)}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Display</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleFmt}
          value={item.formattedValue}
        />
      </Field>
      <div className="sm:col-span-2">
        <Button className={BTN_DANGER_PORCELAIN} onClick={h.handleRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
}

function usePriceSpecHandlers(
  spec: PriceBreakdownChartSpec,
  onChange: (next: PriceBreakdownChartSpec) => void,
) {
  const { rowKeys, appendRowKey, removeRowKeyAt } = useStableRowKeys(spec.items.length, "price");
  const handleTotalLabel = useCallback(
    (totalLabel: string) => {
      onChange({ ...spec, totalLabel });
    },
    [onChange, spec],
  );
  const handleTotalVal = useCallback(
    (totalValue: string) => {
      onChange({ ...spec, totalValue });
    },
    [onChange, spec],
  );
  const handlePatch = useCallback(
    (idx: number, patch: Partial<PriceBreakdownItem>) => {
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
      onChange({ ...spec, items: spec.items.filter((_, i) => i !== idx) });
    },
    [onChange, removeRowKeyAt, spec],
  );
  const handleAdd = useCallback(() => {
    appendRowKey();
    onChange({
      ...spec,
      items: [
        ...spec.items,
        { label: `Cost item ${String(spec.items.length + 1)}`, amount: 10, formattedValue: "$10" },
      ],
    });
  }, [appendRowKey, onChange, spec]);
  return { rowKeys, handleTotalLabel, handleTotalVal, handlePatch, handleRemove, handleAdd };
}

export function PriceBreakdownEditor({
  spec,
  onChange,
}: {
  readonly spec: PriceBreakdownChartSpec;
  readonly onChange: (next: PriceBreakdownChartSpec) => void;
}) {
  const h = usePriceSpecHandlers(spec, onChange);
  return (
    <div className="space-y-2.5">
      <div className="grid items-end gap-2 sm:grid-cols-3">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Total Label</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleTotalLabel}
            value={spec.totalLabel}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Total Value</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={h.handleTotalVal}
            value={spec.totalValue}
          />
        </Field>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={h.handleAdd}>
          Add Line Item
        </Button>
      </div>
      {spec.items.map((item, idx) => (
        <PriceRowEditor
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

function TableRowInput({
  index,
  row,
  onChangeRow,
  onRemoveRow,
}: {
  readonly index: number;
  readonly row: TableRow;
  readonly onChangeRow: (idx: number, cells: readonly string[]) => void;
  readonly onRemoveRow: (idx: number) => void;
}) {
  const [rawText, setRawText] = useState(() => row.cells.join(" | "));
  const handleText = useCallback(
    (v: string) => {
      setRawText(v);
      onChangeRow(
        index,
        v.split("|").map((cell) => cell.trim()),
      );
    },
    [index, onChangeRow],
  );
  const handleRemove = useCallback(() => {
    onRemoveRow(index);
  }, [index, onRemoveRow]);
  return (
    <div className="flex items-end gap-2">
      <Field className="flex-1 space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Row {String(index + 1)} (pipe-separated)
        </FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={handleText} value={rawText} />
      </Field>
      <Button className={BTN_DANGER_PORCELAIN} onClick={handleRemove}>
        Remove
      </Button>
    </div>
  );
}

function useTableSpecHandlers(spec: TableChartSpec, onChange: (next: TableChartSpec) => void) {
  const { rowKeys, appendRowKey, removeRowKeyAt } = useStableRowKeys(spec.rows.length, "table-row");
  const [columnsRaw, setColumnsRaw] = useState(() => spec.columns.map((c) => c.label).join(" | "));
  const handleColumns = useCallback(
    (v: string) => {
      setColumnsRaw(v);
      const labels = v
        .split("|")
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      if (labels.length >= 2) {
        onChange({ ...spec, columns: labels.map((label) => ({ label, align: "left" as const })) });
      }
    },
    [onChange, spec],
  );
  const handleRowChange = useCallback(
    (idx: number, cells: readonly string[]) => {
      onChange({ ...spec, rows: spec.rows.map((r, i) => (i === idx ? { ...r, cells } : r)) });
    },
    [onChange, spec],
  );
  const handleRemoveRow = useCallback(
    (idx: number) => {
      removeRowKeyAt(idx);
      onChange({ ...spec, rows: spec.rows.filter((_, i) => i !== idx) });
    },
    [onChange, removeRowKeyAt, spec],
  );
  const handleAddRow = useCallback(() => {
    appendRowKey();
    onChange({
      ...spec,
      rows: [...spec.rows, { cells: spec.columns.map((_, i) => `Cell ${String(i + 1)}`) }],
    });
  }, [appendRowKey, onChange, spec]);
  return { rowKeys, columnsRaw, handleColumns, handleRowChange, handleRemoveRow, handleAddRow };
}

export function TableChartEditor({
  spec,
  onChange,
}: {
  readonly spec: TableChartSpec;
  readonly onChange: (next: TableChartSpec) => void;
}) {
  const h = useTableSpecHandlers(spec, onChange);
  return (
    <div className="space-y-2.5">
      <div className="flex items-end justify-between gap-2">
        <Field className="flex-1 space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Columns (pipe-separated, min 2)</FieldLabel>
          <Input className={PORCELAIN_INPUT} onValueChange={h.handleColumns} value={h.columnsRaw} />
        </Field>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={h.handleAddRow}>
          Add Row
        </Button>
      </div>
      {spec.rows.map((row, idx) => (
        <TableRowInput
          key={h.rowKeys[idx]}
          index={idx}
          onChangeRow={h.handleRowChange}
          onRemoveRow={h.handleRemoveRow}
          row={row}
        />
      ))}
    </div>
  );
}
