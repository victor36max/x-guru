import type {
  FieldGuideAspectRatio,
  FieldGuideSlideChartSpec,
  FieldGuideVariant,
} from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback } from "react";
import {
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SelectField,
  type SelectOption,
} from "../../../components/ui";
import { buildFieldGuideSlideAgentPrompt, useAskAgent } from "../../../lib";
import { FieldGuideCoverFields } from "./visual-field-guide-cover-fields";
import { FieldGuideRuleFields } from "./visual-field-guide-rule-fields";

const VARIANT_ITEMS: SelectOption<FieldGuideVariant>[] = [
  { value: "rule", label: "Rule Slide (X OF N)" },
  { value: "cover", label: "Cover Slide (Pipeline + INSIDE)" },
];

const ASPECT_ITEMS: SelectOption<FieldGuideAspectRatio>[] = [
  { value: "1:1", label: "1:1 Square (2,000×2,000px)" },
  { value: "4:5", label: "4:5 Portrait Carousel (1,600×2,000px)" },
];

function useSlideModeHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const handleVariant = useCallback(
    (next: string | null) => {
      if (next === "cover" || next === "rule") {
        onChange({
          ...spec,
          variant: next,
          slideNumber: next === "cover" ? 1 : Math.max(2, spec.slideNumber),
        });
      }
    },
    [onChange, spec],
  );
  const handleAspect = useCallback(
    (next: string | null) => {
      if (next === "1:1" || next === "4:5") onChange({ ...spec, aspectRatio: next });
    },
    [onChange, spec],
  );
  return { handleVariant, handleAspect };
}

function useSlideMetaFieldsHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const handleEyebrow = useCallback(
    (eyebrow: string) => {
      onChange({ ...spec, eyebrow });
    },
    [onChange, spec],
  );
  const handleAccent = useCallback(
    (accentPhrase: string) => {
      onChange({ ...spec, accentPhrase });
    },
    [onChange, spec],
  );
  const handleSlideNum = useCallback(
    (raw: string) => {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 1) {
        onChange({ ...spec, slideNumber: n, totalSlides: Math.max(n, spec.totalSlides) });
      }
    },
    [onChange, spec],
  );
  const handleTotalSlides = useCallback(
    (raw: string) => {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 1) {
        onChange({ ...spec, totalSlides: n, slideNumber: Math.min(spec.slideNumber, n) });
      }
    },
    [onChange, spec],
  );
  return { handleEyebrow, handleAccent, handleSlideNum, handleTotalSlides };
}

function FieldGuideMetaRow({
  spec,
  meta,
}: {
  readonly spec: FieldGuideSlideChartSpec;
  readonly meta: ReturnType<typeof useSlideMetaFieldsHandlers>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-4">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Top Hairline Eyebrow</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={meta.handleEyebrow}
          value={spec.eyebrow}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-4">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Accented Italic Phrase</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={meta.handleAccent}
          value={spec.accentPhrase ?? ""}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Slide #</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={1}
          onValueChange={meta.handleSlideNum}
          type="number"
          value={String(spec.slideNumber)}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Of Total</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={1}
          onValueChange={meta.handleTotalSlides}
          type="number"
          value={String(spec.totalSlides)}
        />
      </Field>
    </div>
  );
}

function FieldGuideSharedFields({
  spec,
  onChange,
}: {
  readonly spec: FieldGuideSlideChartSpec;
  readonly onChange: (next: FieldGuideSlideChartSpec) => void;
}) {
  const mode = useSlideModeHandlers(spec, onChange);
  const meta = useSlideMetaFieldsHandlers(spec, onChange);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          items={VARIANT_ITEMS}
          label="Slide Variant"
          onValueChange={mode.handleVariant}
          value={spec.variant}
        />
        <SelectField
          items={ASPECT_ITEMS}
          label="Carousel Aspect Ratio"
          onValueChange={mode.handleAspect}
          value={spec.aspectRatio ?? "1:1"}
        />
      </div>
      <FieldGuideMetaRow meta={meta} spec={spec} />
    </>
  );
}

function FieldGuideBanner({ onAskAgent }: { readonly onAskAgent: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5">
      <div>
        <p className="text-[12px] font-bold tracking-[0.03em] text-[#0f172a]">
          Editorial Field Guide Carousel
        </p>
        <p className="text-[11px] text-[#475569]">
          Warm editorial paper (#f7f3eb), charcoal ink, vermilion accent &amp; crisp hairlines.
        </p>
      </div>
      <Button className={BTN_PRIMARY} data-testid="field-guide-ask-agent-btn" onClick={onAskAgent}>
        Ask Agent to draft a Field Guide slide
      </Button>
    </div>
  );
}

export function FieldGuideSlideEditor({
  spec,
  activePostId,
  onChange,
}: {
  readonly spec: FieldGuideSlideChartSpec;
  readonly activePostId: string | null;
  readonly onChange: (next: FieldGuideSlideChartSpec) => void;
}) {
  const { askAgent } = useAskAgent();
  const handleAskAgentDraft = useCallback(() => {
    askAgent(
      buildFieldGuideSlideAgentPrompt({
        title: spec.title,
        variant: spec.variant,
        aspectRatio: spec.aspectRatio ?? "1:1",
        eyebrow: spec.eyebrow,
        slideNumber: spec.slideNumber,
        totalSlides: spec.totalSlides,
        watermarkHandle: spec.watermarkHandle,
        postId: activePostId,
      }),
    );
  }, [activePostId, askAgent, spec]);

  return (
    <div className="space-y-3" data-testid="field-guide-slide-editor">
      <FieldGuideBanner onAskAgent={handleAskAgentDraft} />
      <FieldGuideSharedFields onChange={onChange} spec={spec} />
      {spec.variant === "cover" ? (
        <FieldGuideCoverFields onChange={onChange} spec={spec} />
      ) : (
        <FieldGuideRuleFields onChange={onChange} spec={spec} />
      )}
    </div>
  );
}
