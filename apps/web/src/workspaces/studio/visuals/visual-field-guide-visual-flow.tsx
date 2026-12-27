import type { FieldGuideVisualBlock, FieldGuideVisualFlowNode } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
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
import { DEFAULT_VISUAL_FLOW, patchItemAt } from "./visual-field-guide-rule-rows";

export function AccentAndRemoveCells({
  checked,
  removeAriaLabel,
  onAccent,
  onRemove,
}: {
  readonly checked: boolean;
  readonly removeAriaLabel: string;
  readonly onAccent: (checked: CheckedState) => void;
  readonly onRemove: () => void;
}) {
  return (
    <>
      <div className="sm:col-span-2">
        <CheckboxField
          checked={checked}
          className="flex items-center gap-1.5 py-2"
          label="Accent"
          onCheckedChange={onAccent}
        />
      </div>
      <div className="sm:col-span-2">
        <Button aria-label={removeAriaLabel} className={BTN_DANGER_PORCELAIN} onClick={onRemove}>
          Remove
        </Button>
      </div>
    </>
  );
}

interface FlowRowProps {
  readonly index: number;
  readonly node: FieldGuideVisualFlowNode;
  readonly onPatch: (idx: number, patch: Partial<FieldGuideVisualFlowNode>) => void;
  readonly onRemove: (idx: number) => void;
}

function useFlowRowHandlers({ index, onPatch, onRemove }: FlowRowProps) {
  const handleLabel = useCallback(
    (label: string) => {
      onPatch(index, { label });
    },
    [index, onPatch],
  );
  const handleSub = useCallback(
    (sub: string) => {
      onPatch(index, { sub });
    },
    [index, onPatch],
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
  return { handleLabel, handleSub, handleAccent, handleRemove };
}

function VisualFlowNodeRow(props: FlowRowProps) {
  const h = useFlowRowHandlers(props);
  const n = String(props.index + 1);
  return (
    <div className="grid items-end gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-4">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Flow Step {n}</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={h.handleLabel} value={props.node.label} />
      </Field>
      <Field className="space-y-1 sm:col-span-4">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Flow Step {n} Subtext</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleSub}
          value={props.node.sub ?? ""}
        />
      </Field>
      <AccentAndRemoveCells
        checked={props.node.accent === true}
        onAccent={h.handleAccent}
        onRemove={h.handleRemove}
        removeAriaLabel={`Remove Flow Step ${n}`}
      />
    </div>
  );
}

function useFlowListHandlers(
  visual: FieldGuideVisualBlock,
  onChange: (next: FieldGuideVisualBlock) => void,
) {
  const nodes = visual.flow ?? DEFAULT_VISUAL_FLOW;
  const keys = useStableRowKeys(nodes.length, "fg-vflow");
  const handlePatch = useCallback(
    (idx: number, patch: Partial<FieldGuideVisualFlowNode>) => {
      onChange({ ...visual, flow: patchItemAt(nodes, idx, patch) });
    },
    [nodes, onChange, visual],
  );
  const handleRemove = useCallback(
    (idx: number) => {
      keys.removeRowKeyAt(idx);
      onChange({ ...visual, flow: nodes.filter((_, i) => i !== idx) });
    },
    [keys, nodes, onChange, visual],
  );
  const handleAdd = useCallback(() => {
    if (nodes.length >= 4) return;
    keys.appendRowKey();
    onChange({
      ...visual,
      flow: [...nodes, { label: `Step ${String(nodes.length + 1)}`, sub: "Short detail" }],
    });
  }, [keys, nodes, onChange, visual]);
  return { nodes, keys, handlePatch, handleRemove, handleAdd };
}

export function VisualFlowEditor({
  visual,
  onChange,
}: {
  readonly visual: FieldGuideVisualBlock;
  readonly onChange: (next: FieldGuideVisualBlock) => void;
}) {
  const f = useFlowListHandlers(visual, onChange);
  return (
    <div className="space-y-2" data-testid="fg-visual-editor-flow">
      <div className="flex items-center justify-between gap-2">
        <span className={FIELD_LABEL_PORCELAIN}>Process Flow Nodes (up to 4)</span>
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={f.nodes.length >= 4}
          onClick={f.handleAdd}
        >
          Add Flow Node
        </Button>
      </div>
      {f.nodes.map((node, idx) => (
        <VisualFlowNodeRow
          key={f.keys.rowKeys[idx]}
          index={idx}
          node={node}
          onPatch={f.handlePatch}
          onRemove={f.handleRemove}
        />
      ))}
    </div>
  );
}
