import type { ChartTone, QuadrantChartSpec, QuadrantPoint } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_DANGER_PORCELAIN,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SelectField,
  type SelectOption,
} from "../../../components/ui";

const TONE_OPTIONS: SelectOption<ChartTone>[] = [
  { value: "cobalt", label: "Transit Cobalt" },
  { value: "green", label: "Signal Green" },
  { value: "amber", label: "Signal Amber" },
  { value: "scarlet", label: "Signal Scarlet" },
  { value: "neutral", label: "Neutral Slate" },
];

export const clampCoord = (value: number): number =>
  Math.max(-100, Math.min(100, Math.round(value)));

function parseTone(next: string | null): ChartTone | null {
  return TONE_OPTIONS.find((opt) => opt.value === next)?.value ?? null;
}

function useQuadrantAxisHandlers(
  spec: QuadrantChartSpec,
  onChange: (next: QuadrantChartSpec) => void,
) {
  const handleLeft = useCallback(
    (leftLabel: string) => {
      onChange({ ...spec, xAxis: { ...spec.xAxis, leftLabel } });
    },
    [onChange, spec],
  );
  const handleRight = useCallback(
    (rightLabel: string) => {
      onChange({ ...spec, xAxis: { ...spec.xAxis, rightLabel } });
    },
    [onChange, spec],
  );
  const handleTop = useCallback(
    (topLabel: string) => {
      onChange({ ...spec, yAxis: { ...spec.yAxis, topLabel } });
    },
    [onChange, spec],
  );
  const handleBottom = useCallback(
    (bottomLabel: string) => {
      onChange({ ...spec, yAxis: { ...spec.yAxis, bottomLabel } });
    },
    [onChange, spec],
  );
  return { handleLeft, handleRight, handleTop, handleBottom };
}

export function QuadrantAxisGrid({
  spec,
  onChange,
}: {
  readonly spec: QuadrantChartSpec;
  readonly onChange: (next: QuadrantChartSpec) => void;
}) {
  const h = useQuadrantAxisHandlers(spec, onChange);
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>X-Axis Left Label</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleLeft}
          value={spec.xAxis.leftLabel}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>X-Axis Right Label</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleRight}
          value={spec.xAxis.rightLabel}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Y-Axis Top Label</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleTop}
          value={spec.yAxis.topLabel}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Y-Axis Bottom Label</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleBottom}
          value={spec.yAxis.bottomLabel}
        />
      </Field>
    </div>
  );
}

function usePinCoordHandlers(
  pointId: string,
  onUpdate: (id: string, patch: Partial<QuadrantPoint>) => void,
) {
  const handleLabel = useCallback(
    (label: string) => {
      onUpdate(pointId, { label });
    },
    [onUpdate, pointId],
  );
  const handleX = useCallback(
    (v: string) => {
      const n = Number(v);
      if (!Number.isNaN(n)) {
        onUpdate(pointId, { x: clampCoord(n) });
      }
    },
    [onUpdate, pointId],
  );
  const handleY = useCallback(
    (v: string) => {
      const n = Number(v);
      if (!Number.isNaN(n)) {
        onUpdate(pointId, { y: clampCoord(n) });
      }
    },
    [onUpdate, pointId],
  );
  return { handleLabel, handleX, handleY };
}

function PinToneControls({
  point,
  onUpdate,
}: {
  readonly point: QuadrantPoint;
  readonly onUpdate: (id: string, patch: Partial<QuadrantPoint>) => void;
}) {
  const handleDebatable = useCallback(
    (c: boolean | "indeterminate") => {
      onUpdate(point.id, { debatable: c === true });
    },
    [onUpdate, point.id],
  );
  const handleTone = useCallback(
    (next: string | null) => {
      const parsed = parseTone(next);
      if (parsed !== null) {
        onUpdate(point.id, { tone: parsed });
      }
    },
    [onUpdate, point.id],
  );
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      <SelectField
        items={TONE_OPTIONS}
        label="Pin Line Ink"
        onValueChange={handleTone}
        value={point.tone ?? (point.debatable === true ? "amber" : "cobalt")}
      />
      <CheckboxField
        checked={point.debatable === true}
        description="Marks pin in Signal Amber (!) so readers argue."
        label="Debatable placement"
        onCheckedChange={handleDebatable}
      />
    </div>
  );
}

export function SelectedPinEditor({
  point,
  onUpdate,
  onDelete,
}: {
  readonly point: QuadrantPoint;
  readonly onUpdate: (id: string, patch: Partial<QuadrantPoint>) => void;
  readonly onDelete: (id: string) => void;
}) {
  const h = usePinCoordHandlers(point.id, onUpdate);
  const handleDelete = useCallback(() => {
    onDelete(point.id);
  }, [onDelete, point.id]);
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#0f172a]">Selected Pin</span>
        <Button className={BTN_DANGER_PORCELAIN} onClick={handleDelete}>
          Remove Pin
        </Button>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-3">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Pin Label</FieldLabel>
          <Input className={PORCELAIN_INPUT} onValueChange={h.handleLabel} value={point.label} />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>X (-100..100)</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={h.handleX}
            type="number"
            value={String(point.x)}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Y (-100..100)</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={h.handleY}
            type="number"
            value={String(point.y)}
          />
        </Field>
      </div>
      <PinToneControls onUpdate={onUpdate} point={point} />
    </div>
  );
}
