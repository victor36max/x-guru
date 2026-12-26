import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/react/progress";
import { AUDITION_MAX_HOME_VIEWS } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  ArrowRightIcon,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  PORCELAIN_INPUT,
  SKELETON_ENAMEL,
} from "../../components/ui";
import { type LiveAuditionItemDto, formatCountdownMs } from "../../lib";

function EligibilityChip({ label, passed }: { readonly label: string; readonly passed: boolean }) {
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

function AuditionViewsUpdateForm({
  postId,
  currentViews,
  isPending,
  onUpdateViews,
}: {
  readonly postId: string;
  readonly currentViews: number;
  readonly isPending: boolean;
  readonly onUpdateViews: (postId: string, views: number) => void;
}) {
  const [viewsDraft, setViewsDraft] = useState(String(currentViews));
  const [viewsError, setViewsError] = useState<string | null>(null);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const parsed = Number(viewsDraft.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        setViewsError("Enter a non-negative view count.");
        return;
      }
      setViewsError(null);
      onUpdateViews(postId, Math.floor(parsed));
    },
    [onUpdateViews, postId, viewsDraft],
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
      <Button className={BTN_SECONDARY} disabled={isPending} type="submit">
        Log Views
      </Button>
    </form>
  );
}

function AuditionMetricsTiles({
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

interface ActiveAuditionBodyProps {
  readonly item: LiveAuditionItemDto;
  readonly nowMs: number;
  readonly isPending: boolean;
  readonly onUpdateViews: (postId: string, views: number) => void;
}

function ActiveAuditionBody(p: ActiveAuditionBodyProps) {
  const remainingMs = Math.max(0, Date.parse(p.item.auditionEndsAt) - p.nowMs);
  const clampedViews = Math.min(AUDITION_MAX_HOME_VIEWS, Math.max(0, p.item.views));
  const graduated = p.item.views >= AUDITION_MAX_HOME_VIEWS;
  const barClass = graduated
    ? "h-full rounded-full bg-[#22b14c] transition-[width] duration-200"
    : "h-full rounded-full bg-[#1e5bff] transition-[width] duration-200";

  return (
    <div className="mt-3 space-y-3">
      <AuditionMetricsTiles graduated={graduated} item={p.item} remainingMs={remainingMs} />
      <Progress className="space-y-1.5" max={AUDITION_MAX_HOME_VIEWS} value={clampedViews}>
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <ProgressLabel className="font-semibold text-[#dbe4f5]">
            200-View Audition Door
          </ProgressLabel>
          <span className="tnum font-bold text-[#f8fafc]">
            {String(p.item.views)} / {String(AUDITION_MAX_HOME_VIEWS)} views
          </span>
        </div>
        <ProgressTrack className="h-2.5 w-full overflow-hidden rounded-full bg-[#080e24]">
          <ProgressIndicator className={barClass} />
        </ProgressTrack>
      </Progress>
      <p className="rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[13px] leading-[1.45] text-[#dbe4f5]">
        &ldquo;{p.item.bodyPreview}&rdquo;
      </p>
      <div className="flex flex-wrap gap-1.5">
        <EligibilityChip label="Original" passed={p.item.audition.checks.isOriginal} />
        <EligibilityChip label="<=50K" passed={p.item.audition.checks.isSmallAccount} />
        <EligibilityChip label="<2h" passed={p.item.audition.checks.isWithinWindow} />
        <EligibilityChip label="<200 views" passed={p.item.audition.checks.isUnderViewCap} />
      </div>
      <AuditionViewsUpdateForm
        currentViews={p.item.views}
        isPending={p.isPending}
        onUpdateViews={p.onUpdateViews}
        postId={p.item.postId}
      />
    </div>
  );
}

function IdleAuditionEmptyState() {
  return (
    <div className="mt-3 space-y-3 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5">
      <p className="text-[13px] leading-[1.5] text-[#dbe4f5]">
        Original posts from accounts &lt;=50K followers get a 2-hour, 200-view Home Feed audition
        (~pos #16). Ship when you can stay around to answer early replies.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Link className={BTN_PRIMARY} to="/studio">
          <span>Draft Original Post</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
        <Link className={BTN_SECONDARY} to="/settings">
          2h Windows
        </Link>
      </div>
    </div>
  );
}

export interface AuditionHudCardProps {
  readonly activeAudition: LiveAuditionItemDto | undefined;
  readonly nowMs: number;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onUpdateViews: (postId: string, views: number) => void;
}

export function AuditionHudCard({
  activeAudition,
  nowMs,
  isLoading,
  isPending,
  errorMessage,
  onUpdateViews,
}: AuditionHudCardProps) {
  const pillClass =
    activeAudition === undefined
      ? "rounded-full border border-[#24345e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]"
      : "rounded-full border border-[#1e5bff] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#bfdbfe]";

  return (
    <section
      aria-label="Live 2-Hour Audition Timer"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="audition-hud-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">2-Hour Audition HUD</h2>
        <span className={pillClass}>{activeAudition === undefined ? "Idle" : "Window Open"}</span>
      </div>
      {errorMessage === null ? null : (
        <p className="mt-2 text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {errorMessage}
        </p>
      )}
      {isLoading ? (
        <div className="mt-3 space-y-2.5">
          <div className={`h-20 w-full ${SKELETON_ENAMEL}`} />
          <div className={`h-6 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : activeAudition === undefined ? (
        <IdleAuditionEmptyState />
      ) : (
        <ActiveAuditionBody
          isPending={isPending}
          item={activeAudition}
          nowMs={nowMs}
          onUpdateViews={onUpdateViews}
        />
      )}
    </section>
  );
}
