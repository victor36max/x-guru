import type {
  FieldGuidePipelineStep,
  FieldGuideSlideChartSpec,
  FieldGuideTocItem,
} from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../../components/ui";
import { useStableRowKeys } from "./use-stable-row-keys";
import { parseSummaryParagraphs, patchItemAt } from "./visual-field-guide-rule-rows";

interface CoverRowProps<T> {
  readonly index: number;
  readonly item: T;
  readonly onPatch: (idx: number, patch: Partial<T>) => void;
  readonly onRemove: (idx: number) => void;
}

function useRowHandlers<T>(
  index: number,
  buildA: (v: string) => Partial<T>,
  buildB: (v: string) => Partial<T>,
  onPatch: (idx: number, patch: Partial<T>) => void,
  onRemove: (idx: number) => void,
) {
  const onA = useCallback(
    (v: string) => {
      onPatch(index, buildA(v));
    },
    [buildA, index, onPatch],
  );
  const onB = useCallback(
    (v: string) => {
      onPatch(index, buildB(v));
    },
    [buildB, index, onPatch],
  );
  const onRm = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);
  return { onA, onB, onRm };
}

const patchLabel = (label: string) => ({ label });
const patchDetail = (detail: string) => ({ detail });
const patchNumber = (number: string) => ({ number });

function CoverStepRow({
  index,
  item: step,
  onPatch,
  onRemove,
}: CoverRowProps<FieldGuidePipelineStep>) {
  const h = useRowHandlers(index, patchLabel, patchDetail, onPatch, onRemove);
  return (
    <div className="grid items-end gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-5">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Pipeline Step {String(index + 1)}</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={h.onA} value={step.label} />
      </Field>
      <Field className="space-y-1 sm:col-span-5">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Detail</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={h.onB} value={step.detail ?? ""} />
      </Field>
      <div className="sm:col-span-2">
        <Button
          aria-label={`Remove Pipeline Step ${String(index + 1)}`}
          className={BTN_DANGER_PORCELAIN}
          onClick={h.onRm}
        >
          Remove
        </Button>
      </div>
    </div>
  );
}

function TocItemRow({ index, item, onPatch, onRemove }: CoverRowProps<FieldGuideTocItem>) {
  const h = useRowHandlers(index, patchNumber, patchLabel, onPatch, onRemove);
  return (
    <div className="grid items-end gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-2.5 sm:grid-cols-12">
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>No.</FieldLabel>
        <Input className={`${PORCELAIN_INPUT} tnum`} onValueChange={h.onA} value={item.number} />
      </Field>
      <Field className="space-y-1 sm:col-span-8">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>TOC Entry {String(index + 1)}</FieldLabel>
        <Input className={PORCELAIN_INPUT} onValueChange={h.onB} value={item.label} />
      </Field>
      <div className="sm:col-span-2">
        <Button
          aria-label={`Remove TOC Entry ${String(index + 1)}`}
          className={BTN_DANGER_PORCELAIN}
          onClick={h.onRm}
        >
          Remove
        </Button>
      </div>
    </div>
  );
}

function useCoverTextHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const externalJoined = (spec.summaryParagraphs ?? []).join("\n");
  const [summaryRaw, setSummaryRaw] = useState(externalJoined);
  const [lastSyncedJoined, setLastSyncedJoined] = useState(externalJoined);
  if (externalJoined !== lastSyncedJoined) {
    setLastSyncedJoined(externalJoined);
    if (parseSummaryParagraphs(summaryRaw).join("\n") !== externalJoined) {
      setSummaryRaw(externalJoined);
    }
  }

  const handleEdition = useCallback(
    (editionTag: string) => {
      onChange({ ...spec, editionTag });
    },
    [onChange, spec],
  );
  const handleTocHeading = useCallback(
    (tocHeading: string) => {
      onChange({ ...spec, tocHeading });
    },
    [onChange, spec],
  );
  const handleSummary = useCallback(
    (raw: string) => {
      setSummaryRaw(raw);
      onChange({ ...spec, summaryParagraphs: parseSummaryParagraphs(raw) });
    },
    [onChange, spec],
  );
  return { summaryRaw, handleEdition, handleTocHeading, handleSummary };
}

function useCoverPipelineHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const steps = spec.pipelineSteps ?? [];
  const stepKeys = useStableRowKeys(steps.length, "fg-step");
  const handlePatchStep = useCallback(
    (idx: number, patch: Partial<FieldGuidePipelineStep>) => {
      onChange({ ...spec, pipelineSteps: patchItemAt(spec.pipelineSteps ?? [], idx, patch) });
    },
    [onChange, spec],
  );
  const handleRemoveStep = useCallback(
    (idx: number) => {
      stepKeys.removeRowKeyAt(idx);
      onChange({ ...spec, pipelineSteps: (spec.pipelineSteps ?? []).filter((_, i) => i !== idx) });
    },
    [onChange, spec, stepKeys],
  );
  const handleAddStep = useCallback(() => {
    const cur = spec.pipelineSteps ?? [];
    if (cur.length >= 4) return;
    stepKeys.appendRowKey();
    onChange({
      ...spec,
      pipelineSteps: [...cur, { label: `Step ${String(cur.length + 1)}`, detail: "Short action" }],
    });
  }, [onChange, spec, stepKeys]);
  return { steps, stepKeys, handlePatchStep, handleRemoveStep, handleAddStep };
}

function useCoverTocHandlers(
  spec: FieldGuideSlideChartSpec,
  onChange: (next: FieldGuideSlideChartSpec) => void,
) {
  const tocItems = spec.tocItems ?? [];
  const tocKeys = useStableRowKeys(tocItems.length, "fg-toc");
  const handlePatchToc = useCallback(
    (idx: number, patch: Partial<FieldGuideTocItem>) => {
      onChange({ ...spec, tocItems: patchItemAt(spec.tocItems ?? [], idx, patch) });
    },
    [onChange, spec],
  );
  const handleRemoveToc = useCallback(
    (idx: number) => {
      tocKeys.removeRowKeyAt(idx);
      onChange({ ...spec, tocItems: (spec.tocItems ?? []).filter((_, i) => i !== idx) });
    },
    [onChange, spec, tocKeys],
  );
  const handleAddToc = useCallback(() => {
    const cur = spec.tocItems ?? [];
    tocKeys.appendRowKey();
    const num = String(cur.length + 1).padStart(2, "0");
    onChange({ ...spec, tocItems: [...cur, { number: num, label: `Rule ${num}` }] });
  }, [onChange, spec, tocKeys]);
  return { tocItems, tocKeys, handlePatchToc, handleRemoveToc, handleAddToc };
}

function CoverListsSection({
  pipe,
  toc,
}: {
  readonly pipe: ReturnType<typeof useCoverPipelineHandlers>;
  readonly toc: ReturnType<typeof useCoverTocHandlers>;
}) {
  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className={FIELD_LABEL_PORCELAIN}>Horizontal Pipeline Steps (3–4)</span>
          <Button
            className={BTN_PORCELAIN_SECONDARY}
            disabled={pipe.steps.length >= 4}
            onClick={pipe.handleAddStep}
          >
            Add Pipeline Step
          </Button>
        </div>
        {pipe.steps.map((step, idx) => (
          <CoverStepRow
            key={pipe.stepKeys.rowKeys[idx]}
            index={idx}
            item={step}
            onPatch={pipe.handlePatchStep}
            onRemove={pipe.handleRemoveStep}
          />
        ))}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className={FIELD_LABEL_PORCELAIN}>INSIDE Table of Contents</span>
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={toc.handleAddToc}>
            Add TOC Entry
          </Button>
        </div>
        {toc.tocItems.map((item, idx) => (
          <TocItemRow
            key={toc.tocKeys.rowKeys[idx]}
            index={idx}
            item={item}
            onPatch={toc.handlePatchToc}
            onRemove={toc.handleRemoveToc}
          />
        ))}
      </div>
    </>
  );
}

export function FieldGuideCoverFields({
  spec,
  onChange,
}: {
  readonly spec: FieldGuideSlideChartSpec;
  readonly onChange: (next: FieldGuideSlideChartSpec) => void;
}) {
  const txt = useCoverTextHandlers(spec, onChange);
  const pipe = useCoverPipelineHandlers(spec, onChange);
  const toc = useCoverTocHandlers(spec, onChange);
  return (
    <div className="space-y-3" data-testid="field-guide-cover-fields">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Edition Tag (Top Right)</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={txt.handleEdition}
            value={spec.editionTag ?? ""}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>TOC Column Heading</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={txt.handleTocHeading}
            value={spec.tocHeading ?? "INSIDE"}
          />
        </Field>
      </div>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Summary Paragraphs (one per line)</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={txt.handleSummary}
          rows={3}
          value={txt.summaryRaw}
        />
      </Field>
      <CoverListsSection pipe={pipe} toc={toc} />
    </div>
  );
}
