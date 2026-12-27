import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { useCallback } from "react";
import {
  BTN_DANGER_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SWITCH_THUMB,
  SWITCH_TRACK,
  TrashIcon,
} from "../../components/ui";
import type { CustomModelDraftRow, HeaderDraftRow } from "./ai-custom-provider-helpers";

interface HeaderRowEditorProps {
  readonly row: HeaderDraftRow;
  readonly index: number;
  readonly onChange: (key: string, field: "headerName" | "headerValue", value: string) => void;
  readonly onRemove: (key: string) => void;
}

function useHeaderRowHandlers(
  rowKey: string,
  onChange: HeaderRowEditorProps["onChange"],
  onRemove: HeaderRowEditorProps["onRemove"],
) {
  const handleName = useCallback(
    (value: string) => {
      onChange(rowKey, "headerName", value);
    },
    [onChange, rowKey],
  );
  const handleValue = useCallback(
    (value: string) => {
      onChange(rowKey, "headerValue", value);
    },
    [onChange, rowKey],
  );
  const handleRemove = useCallback(() => {
    onRemove(rowKey);
  }, [onRemove, rowKey]);
  return { handleName, handleValue, handleRemove };
}

export function HeaderRowEditor({ row, index, onChange, onRemove }: HeaderRowEditorProps) {
  const cb = useHeaderRowHandlers(row.key, onChange, onRemove);
  const num = String(index + 1);

  return (
    <div className="grid grid-cols-1 gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3 md:grid-cols-[1fr_1.4fr_auto]">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Header Name #{num}</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={cb.handleName}
          placeholder="X-Custom-Header"
          value={row.headerName}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Header Value #{num}</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={cb.handleValue}
          placeholder="Value or $ENV_VAR"
          value={row.headerValue}
        />
      </Field>
      <div className="flex items-end">
        <Button
          aria-label={`Remove header ${num}`}
          className={BTN_DANGER_PORCELAIN}
          onClick={cb.handleRemove}
        >
          <TrashIcon className="h-3.5 w-3.5" />
          Remove
        </Button>
      </div>
    </div>
  );
}

function ModelLimitsRow({
  num,
  row,
  onContext,
  onMaxTokens,
  onReasoning,
}: {
  readonly num: string;
  readonly row: CustomModelDraftRow;
  readonly onContext: (v: string) => void;
  readonly onMaxTokens: (v: string) => void;
  readonly onReasoning: (v: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1fr_auto]">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Context Window #{num}</FieldLabel>
        <Input
          className={`tnum ${PORCELAIN_INPUT}`}
          inputMode="numeric"
          onValueChange={onContext}
          placeholder="128000"
          value={row.contextWindow}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Max Tokens #{num}</FieldLabel>
        <Input
          className={`tnum ${PORCELAIN_INPUT}`}
          inputMode="numeric"
          onValueChange={onMaxTokens}
          placeholder="8192"
          value={row.maxTokens}
        />
      </Field>
      <Field className="flex items-center gap-2.5 self-end pb-2">
        <Switch checked={row.reasoning} className={SWITCH_TRACK} onCheckedChange={onReasoning}>
          <SwitchThumb className={SWITCH_THUMB} />
        </Switch>
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Reasoning #{num}</FieldLabel>
      </Field>
    </div>
  );
}

function useModelRowCallbacks(
  rowKey: string,
  onChange: (key: string, patch: Partial<Omit<CustomModelDraftRow, "key">>) => void,
  onRemove: (key: string) => void,
) {
  const handleId = useCallback(
    (id: string) => {
      onChange(rowKey, { id });
    },
    [onChange, rowKey],
  );
  const handleName = useCallback(
    (name: string) => {
      onChange(rowKey, { name });
    },
    [onChange, rowKey],
  );
  const handleContext = useCallback(
    (contextWindow: string) => {
      onChange(rowKey, { contextWindow });
    },
    [onChange, rowKey],
  );
  const handleMaxTokens = useCallback(
    (maxTokens: string) => {
      onChange(rowKey, { maxTokens });
    },
    [onChange, rowKey],
  );
  const handleReasoning = useCallback(
    (reasoning: boolean) => {
      onChange(rowKey, { reasoning });
    },
    [onChange, rowKey],
  );
  const handleRemove = useCallback(() => {
    onRemove(rowKey);
  }, [onRemove, rowKey]);
  return { handleId, handleName, handleContext, handleMaxTokens, handleReasoning, handleRemove };
}

interface ModelRowEditorProps {
  readonly row: CustomModelDraftRow;
  readonly index: number;
  readonly canRemove: boolean;
  readonly onChange: (key: string, patch: Partial<Omit<CustomModelDraftRow, "key">>) => void;
  readonly onRemove: (key: string) => void;
}

export function ModelRowEditor({ row, index, canRemove, onChange, onRemove }: ModelRowEditorProps) {
  const cb = useModelRowCallbacks(row.key, onChange, onRemove);
  const num = String(index + 1);

  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#0f172a]">Model #{num}</span>
        {canRemove ? (
          <Button
            aria-label={`Remove model ${num}`}
            className={BTN_DANGER_PORCELAIN}
            onClick={cb.handleRemove}
          >
            <TrashIcon className="h-3.5 w-3.5" />
            Remove
          </Button>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Model ID #{num}</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={cb.handleId}
            placeholder="llama3.2"
            value={row.id}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Display Name #{num}</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={cb.handleName}
            placeholder="Llama 3.2 (optional)"
            value={row.name}
          />
        </Field>
      </div>
      <ModelLimitsRow
        num={num}
        onContext={cb.handleContext}
        onMaxTokens={cb.handleMaxTokens}
        onReasoning={cb.handleReasoning}
        row={row}
      />
    </div>
  );
}
