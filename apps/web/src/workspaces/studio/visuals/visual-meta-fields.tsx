import type { ChartKind, ChartSpec, WatermarkPosition } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SelectField,
  type SelectOption,
} from "../../../components/ui";
import { HUMOROUS_DISCLAIMER_PRESETS, VISUAL_TEMPLATE_OPTIONS } from "./visual-canvas-defaults";

const TEMPLATE_ITEMS: SelectOption<ChartKind>[] = VISUAL_TEMPLATE_OPTIONS.map((opt) => ({
  value: opt.value,
  label: opt.label,
}));
const WATERMARK_POS_ITEMS: SelectOption<WatermarkPosition>[] = [
  { value: "top-right", label: "Top-Right Corner" },
  { value: "top-left", label: "Top-Left Corner" },
];

function usePrimaryMetaHandlers(spec: ChartSpec, onUpdateSpec: (next: ChartSpec) => void) {
  const handleTitle = useCallback(
    (title: string) => {
      onUpdateSpec({ ...spec, title });
    },
    [onUpdateSpec, spec],
  );
  const handleWatermark = useCallback(
    (watermarkHandle: string) => {
      onUpdateSpec({ ...spec, watermarkHandle });
    },
    [onUpdateSpec, spec],
  );
  const handleWatermarkPos = useCallback(
    (pos: string | null) => {
      if (pos === "top-right" || pos === "top-left") {
        onUpdateSpec({ ...spec, watermarkPosition: pos });
      }
    },
    [onUpdateSpec, spec],
  );
  return { handleTitle, handleWatermark, handleWatermarkPos };
}

export function VisualMetaRowPrimary({
  kind,
  spec,
  onKindChange,
  onUpdateSpec,
}: {
  readonly kind: ChartKind;
  readonly spec: ChartSpec;
  readonly onKindChange: (v: string | null) => void;
  readonly onUpdateSpec: (next: ChartSpec) => void;
}) {
  const h = usePrimaryMetaHandlers(spec, onUpdateSpec);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          items={TEMPLATE_ITEMS}
          label="Visual Shape Template"
          onValueChange={onKindChange}
          value={kind}
        />
        <SelectField
          items={WATERMARK_POS_ITEMS}
          label="Watermark Position"
          onValueChange={h.handleWatermarkPos}
          value={spec.watermarkPosition ?? "top-right"}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Chart Title</FieldLabel>
          <Input className={PORCELAIN_INPUT} onValueChange={h.handleTitle} value={spec.title} />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>@handle Corner Watermark</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleWatermark}
            value={spec.watermarkHandle}
          />
        </Field>
      </div>
    </>
  );
}

function useSecondaryMetaHandlers(spec: ChartSpec, onUpdateSpec: (next: ChartSpec) => void) {
  const handleSubtitle = useCallback(
    (subtitle: string) => {
      onUpdateSpec({ ...spec, subtitle });
    },
    [onUpdateSpec, spec],
  );
  const handleDisclaimer = useCallback(
    (disclaimer: string) => {
      onUpdateSpec({ ...spec, disclaimer });
    },
    [onUpdateSpec, spec],
  );
  const handleCycle = useCallback(() => {
    const idx = HUMOROUS_DISCLAIMER_PRESETS.indexOf(spec.disclaimer ?? "");
    const next = HUMOROUS_DISCLAIMER_PRESETS[(idx + 1) % HUMOROUS_DISCLAIMER_PRESETS.length];
    if (next !== undefined) {
      onUpdateSpec({ ...spec, disclaimer: next });
    }
  }, [onUpdateSpec, spec]);
  return { handleSubtitle, handleDisclaimer, handleCycle };
}

export function VisualMetaRowSecondary({
  spec,
  onUpdateSpec,
}: {
  readonly spec: ChartSpec;
  readonly onUpdateSpec: (next: ChartSpec) => void;
}) {
  const h = useSecondaryMetaHandlers(spec, onUpdateSpec);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Subtitle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={h.handleSubtitle}
          value={spec.subtitle ?? ""}
        />
      </Field>
      <div className="flex items-end gap-2">
        <Field className="flex-1 space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Humorous Small-Print Disclaimer</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleDisclaimer}
            value={spec.disclaimer ?? ""}
          />
        </Field>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={h.handleCycle}>
          Swap
        </Button>
      </div>
    </div>
  );
}
