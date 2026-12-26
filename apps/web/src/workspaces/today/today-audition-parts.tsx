import { Button } from "@ui-sdk/react/button";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import {
  AUDITION_MAX_HOME_VIEWS,
  SELF_COMPETITION_MULTIPLIERS,
  evaluateSelfCompetitionSpacing,
} from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import { BTN_SECONDARY, PORCELAIN_INPUT } from "../../components/ui";
import { type LiveAuditionItemDto, formatCountdownMs } from "../../lib";

const AUDITION_SWITCH_CLASS =
  "tnum cursor-pointer rounded-[4px] border border-transparent px-2.5 py-1 text-[11px] font-semibold text-[#94a3b8] transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-checked:border-[#1e5bff] data-checked:bg-[#1e5bff] data-checked:text-white";

export const DECAY_CHAIN = SELF_COMPETITION_MULTIPLIERS.map(
  (m) => `${String(Math.round(m * 100))}%`,
).join(" → ");

export interface ConcurrentAuditionEntry {
  readonly item: LiveAuditionItemDto;
  readonly scorePercent: number;
}

export function computeAuditionDecayEntries(
  activeAuditions: readonly LiveAuditionItemDto[],
): readonly ConcurrentAuditionEntry[] {
  const indexed = activeAuditions.map((item, idx) => ({
    item,
    publishedMs: Number.isNaN(Date.parse(item.publishedAt)) ? idx : Date.parse(item.publishedAt),
  }));
  const sorted = indexed.toSorted((left, right) => left.publishedMs - right.publishedMs);
  const analysis = evaluateSelfCompetitionSpacing(sorted.map((entry) => entry.publishedMs));
  const scoreById = new Map<string, number>();
  for (const [idx, entry] of sorted.entries()) {
    scoreById.set(entry.item.postId, analysis.slots[idx]?.effectiveScorePercent ?? 100);
  }
  return activeAuditions.map((item) => ({
    item,
    scorePercent: scoreById.get(item.postId) ?? 100,
  }));
}

export function EligibilityChip({
  label,
  passed,
}: {
  readonly label: string;
  readonly passed: boolean;
}) {
  const chipClass = passed
    ? "inline-flex items-center gap-1 rounded-full border border-[#22b14c]/50 bg-[#080e24] px-2 py-0.5 text-[11px] font-semibold text-[#7ede99]"
    : "inline-flex items-center gap-1 rounded-full border border-[#e21d2d]/60 bg-[#080e24] px-2 py-0.5 text-[11px] font-semibold text-[#fcc2c7]";
  return (
    <span className={chipClass}>
      <span
        aria-hidden="true"
        className={
          passed ? "h-1.5 w-1.5 rounded-full bg-[#22b14c]" : "h-1.5 w-1.5 rounded-full bg-[#e21d2d]"
        }
      />
      {label}
    </span>
  );
}

export interface AuditionViewsUpdateFormProps {
  readonly postId: string;
  readonly currentViews: number;
  readonly isPending: boolean;
  readonly onUpdateViews: (postId: string, views: number) => void;
}

export function AuditionViewsUpdateForm(p: AuditionViewsUpdateFormProps) {
  const [viewsDraft, setViewsDraft] = useState(String(p.currentViews));
  const [syncedViews, setSyncedViews] = useState(p.currentViews);
  const [viewsError, setViewsError] = useState<string | null>(null);
  if (syncedViews !== p.currentViews) {
    setSyncedViews(p.currentViews);
    setViewsDraft(String(p.currentViews));
  }
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const parsed = Number(viewsDraft.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        setViewsError("Enter a non-negative view count.");
        return;
      }
      setViewsError(null);
      p.onUpdateViews(p.postId, Math.floor(parsed));
    },
    [p, viewsDraft],
  );
  return (
    <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={onSubmit}>
      <Field className="min-w-0 flex-1" invalid={viewsError !== null}>
        <FieldLabel className="sr-only">Manual 2-hour view count</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          inputMode="numeric"
          onValueChange={setViewsDraft}
          placeholder="Log current views (X API OFF friendly)"
          value={viewsDraft}
        />
        {viewsError === null ? null : (
          <FieldError className="mt-1 text-[12px] font-semibold text-[#fcc2c7]" match>
            {viewsError}
          </FieldError>
        )}
      </Field>
      <Button className={BTN_SECONDARY} disabled={p.isPending} focusableWhenDisabled type="submit">
        Log Views
      </Button>
    </form>
  );
}

export function AuditionMetricsTiles({
  item,
  remainingMs,
  graduated,
}: {
  readonly item: LiveAuditionItemDto;
  readonly remainingMs: number;
  readonly graduated: boolean;
}) {
  const likeRatePct = (item.audition.likeToViewRate * 100).toFixed(1);
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
          Time Left
        </p>
        <p className="tnum mt-1 text-[22px] font-bold leading-[1.15] text-[#f8fafc]">
          {formatCountdownMs(remainingMs)}
        </p>
        <p className="tnum mt-1 text-[11px] text-[#94a3b8]">
          Boost ~pos #{String(item.audition.targetFeedPosition)}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
        <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
          Audition Views
        </p>
        <p className="tnum mt-1 text-[22px] font-bold leading-[1.15] text-[#f8fafc]">
          {String(item.views)} / {String(AUDITION_MAX_HOME_VIEWS)}
        </p>
        <p className="tnum mt-1 text-[11px] text-[#94a3b8]">
          {graduated ? "Graduated 200-view door" : `${likeRatePct}% like/view`}
        </p>
      </div>
    </div>
  );
}

export function ConcurrentAuditionSwitcher({
  entries,
  selectedPostId,
  onSelectPost,
}: {
  readonly entries: readonly ConcurrentAuditionEntry[];
  readonly selectedPostId: string;
  readonly onSelectPost: (next: string | null) => void;
}) {
  if (entries.length <= 1) {
    return null;
  }
  return (
    <div
      className="space-y-2 rounded-[6px] border border-[#ffc20e]/60 bg-[#080e24] p-2.5"
      data-testid="concurrent-auditions-switcher"
    >
      <span className="tnum block text-[11px] font-bold text-[#fde07a]">
        {String(entries.length)} concurrent &lt;2h posts · Self-competition decay ({DECAY_CHAIN})
      </span>
      <SegmentedControl
        aria-label="Select active 2-hour audition"
        className="inline-flex flex-wrap items-center gap-1 rounded-[6px] border border-[#24345e] bg-[#111b3e] p-0.5"
        onValueChange={onSelectPost}
        value={selectedPostId}
      >
        {entries.map((entry, idx) => (
          <SegmentedControlItem
            key={entry.item.postId}
            className={AUDITION_SWITCH_CLASS}
            value={entry.item.postId}
          >
            Post #{String(idx + 1)} ({String(entry.scorePercent)}%)
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}
