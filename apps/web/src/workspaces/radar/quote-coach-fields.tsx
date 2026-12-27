import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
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
  readonly sourceQuotesCount: string;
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

function QuoteViewsAndQuotesRow({
  views,
  quotes,
  onViews,
  onQuotes,
}: {
  readonly views: string;
  readonly quotes: string;
  readonly onViews: (v: string) => void;
  readonly onQuotes: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Current Views</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          inputMode="numeric"
          onValueChange={onViews}
          placeholder="2400"
          value={views}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Existing Quotes</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          inputMode="numeric"
          onValueChange={onQuotes}
          placeholder="12"
          value={quotes}
        />
      </Field>
    </div>
  );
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
  const onQuotes = useCallback(
    (v: string) => {
      onUpdateField("sourceQuotesCount", v);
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
      <QuoteViewsAndQuotesRow
        onQuotes={onQuotes}
        onViews={onViews}
        quotes={form.sourceQuotesCount}
        views={form.sourceViews}
      />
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
