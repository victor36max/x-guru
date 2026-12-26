import type { MovingTrainQuoteValidation } from "@x-guru/core";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
  CheckIcon,
  CheckboxField,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";

export interface QuoteCoachFormState {
  readonly sourceUrl: string;
  readonly sourceText: string;
  readonly sourceAgeMinutes: string;
  readonly sourceViews: string;
  readonly topic: string;
  readonly sourceIsClimbing: boolean;
  readonly canStayForFirst20: boolean;
  readonly quoteText: string;
  readonly leftOutNote: string;
}

export type UpdateQuoteField = <K extends keyof QuoteCoachFormState>(
  key: K,
  value: QuoteCoachFormState[K],
) => void;

export function trainBadge(status: MovingTrainQuoteValidation["trainStatus"]) {
  if (status === "moving_train") {
    return {
      label: "Moving Train (<2h climbing)",
      className: "border-[#22b14c] bg-[#f0fdf4] text-[#14532d]",
    };
  }
  if (status === "slowing") {
    return {
      label: "Slowing Train (2-6h)",
      className: "border-[#b45309] bg-[#fffbeb] text-[#92400e]",
    };
  }
  return {
    label: "Station (>=6h or flat — skip)",
    className: "border-[#e21d2d] bg-[#fef2f2] text-[#7f1d1d]",
  };
}

function QuoteSourceMetaFields({
  form,
  onUpdateField,
}: {
  readonly form: QuoteCoachFormState;
  readonly onUpdateField: UpdateQuoteField;
}) {
  const onAge = useCallback(
    (v: string) => {
      onUpdateField("sourceAgeMinutes", v);
    },
    [onUpdateField],
  );
  const onViews = useCallback(
    (v: string) => {
      onUpdateField("sourceViews", v);
    },
    [onUpdateField],
  );
  return (
    <>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Source Post Age (minutes)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          inputMode="numeric"
          onValueChange={onAge}
          placeholder="35"
          value={form.sourceAgeMinutes}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Prime moving-train window is strictly &lt;120 minutes.
        </FieldDescription>
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Current Views (optional)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          inputMode="numeric"
          onValueChange={onViews}
          placeholder="2400"
          value={form.sourceViews}
        />
      </Field>
    </>
  );
}

interface QuoteFieldsProps {
  readonly form: QuoteCoachFormState;
  readonly onUpdateField: UpdateQuoteField;
}

function QuoteSourceTextFields({ form, onUpdateField }: QuoteFieldsProps) {
  const onTopic = useCallback(
    (v: string) => {
      onUpdateField("topic", v);
    },
    [onUpdateField],
  );
  const onText = useCallback(
    (v: string) => {
      onUpdateField("sourceText", v);
    },
    [onUpdateField],
  );
  return (
    <>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Topic (with pulse)</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onTopic}
          placeholder="Money, love, status, cars, cities, kids, startups"
          value={form.topic}
        />
      </Field>
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Source Post Text / Context (optional)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={onText}
          placeholder="Paste the original post text to confirm your quote works alone."
          rows={2}
          value={form.sourceText}
        />
      </Field>
    </>
  );
}

export function QuoteSourceFields({ form, onUpdateField }: QuoteFieldsProps) {
  const onUrl = useCallback(
    (v: string) => {
      onUpdateField("sourceUrl", v);
    },
    [onUpdateField],
  );
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field className="space-y-1 sm:col-span-2">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Source X Post URL</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onUrl}
          placeholder="https://x.com/handle/status/1234567890"
          value={form.sourceUrl}
        />
      </Field>
      <QuoteSourceMetaFields form={form} onUpdateField={onUpdateField} />
      <QuoteSourceTextFields form={form} onUpdateField={onUpdateField} />
    </div>
  );
}

function QuoteTogglePair({ form, onUpdateField }: QuoteFieldsProps) {
  const onClimbing = useCallback(
    (c: CheckedState) => {
      onUpdateField("sourceIsClimbing", c === true);
    },
    [onUpdateField],
  );
  const onStay = useCallback(
    (c: CheckedState) => {
      onUpdateField("canStayForFirst20", c === true);
    },
    [onUpdateField],
  );
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <CheckboxField
        checked={form.sourceIsClimbing}
        label="Source post is actively climbing"
        onCheckedChange={onClimbing}
      />
      <CheckboxField
        checked={form.canStayForFirst20}
        label="I can stay for the first 20 replies"
        onCheckedChange={onStay}
      />
    </div>
  );
}

export function QuoteDraftSection({ form, onUpdateField }: QuoteFieldsProps) {
  const onQuote = useCallback(
    (v: string) => {
      onUpdateField("quoteText", v);
    },
    [onUpdateField],
  );
  const onLeftOut = useCallback(
    (v: string) => {
      onUpdateField("leftOutNote", v);
    },
    [onUpdateField],
  );
  return (
    <div className="space-y-3">
      <QuoteTogglePair form={form} onUpdateField={onUpdateField} />
      <Field className="space-y-1.5">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Your Standalone Quote (Human-Written)
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          onValueChange={onQuote}
          placeholder='Pick a clear side + bring a number, story, joke, or "no, and here is why"...'
          rows={3}
          value={form.quoteText}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          The Thing You Left Out (for Next-Day 18–24h Self-Quote)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={onLeftOut}
          placeholder="e.g. The one exception I cut to keep this quote under two lines"
          value={form.leftOutNote}
        />
      </Field>
    </div>
  );
}

export function PreflightChecklist({
  validation,
}: {
  readonly validation: MovingTrainQuoteValidation;
}) {
  return (
    <div
      aria-label="6-point quote preflight checks"
      className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5"
      data-testid="quote-preflight-checklist"
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-bold tracking-[0.03em] text-[#0f172a] uppercase">
          Preflight Score
        </span>
        <span
          className={`tnum text-[14px] font-bold ${
            validation.passed ? "text-[#14532d]" : "text-[#b45309]"
          }`}
          data-testid="quote-preflight-score"
        >
          {String(validation.score)} / {String(validation.total)}
        </span>
      </div>
      <ul className="space-y-1.5">
        {validation.checks.map((check) => (
          <li key={check.key} className="flex items-start gap-2 text-[12px]">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                check.passed ? "bg-[#22b14c] text-white" : "bg-[#e2e8f0] text-[#475569]"
              }`}
            >
              {check.passed ? <CheckIcon className="h-2.5 w-2.5" /> : "·"}
            </span>
            <div>
              <span className="font-semibold text-[#0f172a]">{check.label}: </span>
              <span className="text-[#475569]">{check.detail}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
