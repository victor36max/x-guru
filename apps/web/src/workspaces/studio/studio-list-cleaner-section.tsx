import { type BookmarkableListEvaluation, evaluateBookmarkableList } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import { BilingualCleanerCard } from "./studio-bilingual-card";

interface SpiceItemChipProps {
  readonly index: number;
  readonly isSpicy: boolean;
  readonly onToggle: (idx: number) => void;
}

function SpiceItemChip({ index, isSpicy, onToggle }: SpiceItemChipProps) {
  const handleClick = useCallback(() => {
    onToggle(index);
  }, [index, onToggle]);
  const cls = isSpicy
    ? "tnum rounded-[4px] border border-[#b45309] bg-[#fffbeb] px-2.5 py-1 text-[11px] font-bold text-[#92400e]"
    : "tnum rounded-[4px] border border-[#cbd5e1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569] hover:border-[#1e5bff]";
  return (
    <Button
      aria-label={`Toggle item ${String(index + 1)} spicy`}
      aria-pressed={isSpicy}
      className={cls}
      onClick={handleClick}
    >
      #{String(index + 1)} {isSpicy ? "Spicy" : "Plain"}
    </Button>
  );
}

interface SpiceCadenceBoxProps {
  readonly evaluation: BookmarkableListEvaluation;
  readonly onToggleSpicy: (idx: number) => void;
}

function SpiceCadenceBox({ evaluation, onToggleSpicy }: SpiceCadenceBoxProps) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#0f172a]">
          Spice Cadence Meter (1 spicy item every 3–4)
        </span>
        <span className="tnum text-[12px] font-semibold text-[#475569]">
          {String(evaluation.itemCount)} items · max gap {String(evaluation.maxSpiceGap)}
        </span>
      </div>
      {evaluation.items.length === 0 ? (
        <p className="mt-1.5 text-[12px] text-[#475569]">
          Add numbered or bulleted items (1., 2., -) to see your Spice Cadence Meter.
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5" data-testid="spice-cadence-meter">
          {evaluation.items.map((itemText, idx) => (
            <SpiceItemChip
              key={`${String(idx)}-${itemText.slice(0, 16)}`}
              index={idx}
              isSpicy={evaluation.spicyIndices.includes(idx)}
              onToggle={onToggleSpicy}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ListTenRulesGrid({ evaluation }: { readonly evaluation: BookmarkableListEvaluation }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {evaluation.checks.map((item) => (
        <li
          key={item.key}
          className={
            item.passed
              ? "rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] px-3 py-2 text-[12px]"
              : "rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px]"
          }
        >
          <p className="font-bold text-[#0f172a]">
            {String(item.ruleNumber)}. {item.label}
          </p>
          <p className="mt-0.5 text-[#475569]">{item.detail}</p>
        </li>
      ))}
    </ul>
  );
}

interface BookmarkableListBodyProps {
  readonly listBody: string;
  readonly deliberateOmission: string;
  readonly evaluation: BookmarkableListEvaluation;
  readonly onChangeBody: (value: string) => void;
  readonly onChangeOmission: (value: string) => void;
  readonly onStripHashtags: () => void;
  readonly onToggleSpicy: (idx: number) => void;
}

function BookmarkableListBody(p: BookmarkableListBodyProps) {
  return (
    <div className="space-y-4 p-5">
      <Field className="space-y-1.5" name="bookmarkableListBody">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Single Long-Post List Draft</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          onValueChange={p.onChangeBody}
          placeholder="Things I learned after 4 kids and $3,000 of shitty baby gear:&#10;1. Don't buy a baby crib. Put a firm $180 mattress on the floor instead.&#10;2. Buy 12 cheap zip onesies under $8 — snaps at 3 am break people."
          rows={8}
          value={p.listBody}
        />
        {p.evaluation.hashtagsFound.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[12px] text-[#b31623]">
            <span>
              Hashtags found ({p.evaluation.hashtagsFound.join(", ")}) — it isn&rsquo;t 2012.
            </span>
            <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onStripHashtags}>
              Auto-Strip #Hashtags
            </Button>
          </div>
        ) : null}
      </Field>
      <SpiceCadenceBox evaluation={p.evaluation} onToggleSpicy={p.onToggleSpicy} />
      <Field className="space-y-1.5" name="deliberateOmission">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Deliberate Omission Scratchpad (Auto-Seeds Tomorrow&rsquo;s V2)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onChangeOmission}
          placeholder="e.g., Deliberately left out white-noise machine so parents mention it in replies"
          value={p.deliberateOmission}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          People love correcting a list even more than reading it.
        </FieldDescription>
      </Field>
      <ListTenRulesGrid evaluation={p.evaluation} />
    </div>
  );
}

interface BookmarkableListCardProps {
  readonly listBody: string;
  readonly deliberateOmission: string;
  readonly onChangeBody: (value: string) => void;
  readonly onChangeOmission: (value: string) => void;
  readonly onLoadListToComposer: (body: string, omission: string) => void;
}

function BookmarkableListHeader({
  passed,
  score,
  total,
}: {
  readonly passed: boolean;
  readonly score: number;
  readonly total: number;
}) {
  const badgeCls = passed
    ? "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-3 py-1 text-[12px] font-bold text-[#125c28]"
    : "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-3 py-1 text-[12px] font-bold text-[#92400e]";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Bookmarkable List Editor (&ldquo;Build for Thursday&rdquo; · Ch 9)
        </h2>
        <p className="mt-0.5 text-[12px] text-[#475569]">
          Single long post (no 1/17 threads), zero hashtags, spicy take every 3–4 items, and one
          deliberate omission to seed V2.
        </p>
      </div>
      <span className={badgeCls} data-testid="list-rules-score">
        {String(score)} / {String(total)} rules
      </span>
    </div>
  );
}

function BookmarkableListFooter({
  disabled,
  onSend,
}: {
  readonly disabled: boolean;
  readonly onSend: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <span className="text-[12px] text-[#475569]">
        Zero hashtags &amp; single long post enforced automatically.
      </span>
      <Button className={BTN_PRIMARY} disabled={disabled} onClick={onSend}>
        <span>Load List into Composer</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function BookmarkableListCard(p: BookmarkableListCardProps) {
  const [explicitSpicy, setExplicitSpicy] = useState<readonly number[]>([]);
  const evaluation = useMemo(
    () =>
      evaluateBookmarkableList({
        body: p.listBody,
        deliberateOmission: p.deliberateOmission,
        spicyItemIndices: explicitSpicy,
      }),
    [explicitSpicy, p.deliberateOmission, p.listBody],
  );
  const onToggleSpicy = useCallback((idx: number) => {
    setExplicitSpicy((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx],
    );
  }, []);
  const handleStrip = useCallback(() => {
    p.onChangeBody(evaluation.cleanedBody);
  }, [evaluation.cleanedBody, p]);
  const handleSend = useCallback(() => {
    p.onLoadListToComposer(evaluation.cleanedBody, p.deliberateOmission);
  }, [evaluation.cleanedBody, p]);

  return (
    <section className={PORCELAIN_CARD} data-testid="bookmarkable-list-editor">
      <BookmarkableListHeader
        passed={evaluation.passed}
        score={evaluation.score}
        total={evaluation.total}
      />
      <BookmarkableListBody
        deliberateOmission={p.deliberateOmission}
        evaluation={evaluation}
        listBody={p.listBody}
        onChangeBody={p.onChangeBody}
        onChangeOmission={p.onChangeOmission}
        onStripHashtags={handleStrip}
        onToggleSpicy={onToggleSpicy}
      />
      <BookmarkableListFooter disabled={p.listBody.trim().length === 0} onSend={handleSend} />
    </section>
  );
}

export interface StudioListCleanerSectionProps {
  readonly body: string;
  readonly deliberateOmission: string;
  readonly hasByokConfigured: boolean;
  readonly onUpdateBody: (body: string) => void;
  readonly onUpdateOmission: (omission: string) => void;
  readonly onLoadListToComposer: (body: string, omission: string) => void;
  readonly onApplyCleanedText: (cleanedText: string) => void;
}

export function StudioListCleanerSection(props: StudioListCleanerSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <BookmarkableListCard
        deliberateOmission={props.deliberateOmission}
        listBody={props.body}
        onChangeBody={props.onUpdateBody}
        onChangeOmission={props.onUpdateOmission}
        onLoadListToComposer={props.onLoadListToComposer}
      />
      <BilingualCleanerCard
        hasByokConfigured={props.hasByokConfigured}
        onApplyCleanedText={props.onApplyCleanedText}
      />
    </div>
  );
}
