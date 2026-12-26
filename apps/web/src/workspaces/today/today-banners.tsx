import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import type { V2BreakoutEvaluation } from "@x-guru/core";
import { ArrowRightIcon, BTN_PRIMARY, BTN_SECONDARY, CheckboxField } from "../../components/ui";
import type { AccountProfileDto, DailySprintDto, TodayRecentPostDto } from "../../lib";

export function TodayHeader({
  subtitle,
  isUncalibrated,
}: {
  readonly subtitle: string;
  readonly isUncalibrated: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
          Today
        </h1>
        <p className="mt-1 text-[14px] text-[#94a3b8]">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link className={BTN_SECONDARY} to="/calibration">
          {isUncalibrated ? "Start Day-Zero Calibration" : "Re-run Calibration"}
        </Link>
        <Link className={BTN_PRIMARY} to="/studio">
          <span>Open Studio</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function CalibrationCallout() {
  return (
    <section
      aria-label="Day-Zero Calibration prompt"
      className="flex flex-wrap items-center justify-between gap-4 rounded-[8px] border border-[#1e5bff] bg-[#111b3e] px-5 py-4"
    >
      <div className="max-w-[68ch] space-y-1">
        <h2 className="text-[15px] font-bold text-white">
          Run your 3-minute Day-Zero Calibration first
        </h2>
        <p className="text-[14px] leading-[1.55] text-[#dbe4f5]">
          Audit your last 10 posts for Stranger vs. Friend legibility, scan your 2-second profile
          match, check Premium readiness, and set your starting stage—100% offline or via 2
          previewed X API calls.
        </p>
      </div>
      <Link className={BTN_PRIMARY} to="/calibration">
        <span>Launch Day-Zero Calibration</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Link>
    </section>
  );
}

export function TodayErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load Today cockpit data from the local X-Guru server.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function TodayMutationErrorBanner({
  message,
  onDismiss,
}: {
  readonly message: string | null;
  readonly onDismiss: () => void;
}) {
  if (message === null) {
    return null;
  }
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-2.5 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>{message}</span>
      <Button className={BTN_SECONDARY} onClick={onDismiss}>
        Dismiss
      </Button>
    </div>
  );
}

function BreakoutStepsList({ steps }: { readonly steps: readonly string[] }) {
  if (steps.length === 0) {
    return null;
  }
  return (
    <ol className="grid grid-cols-1 gap-2 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px] text-[#dbe4f5] sm:grid-cols-2 lg:grid-cols-5">
      {steps.map((step, idx) => (
        <li key={step} className="leading-[1.4]">
          <span className="tnum font-bold text-[#fde07a]">{String(idx + 1)}. </span>
          {step}
        </li>
      ))}
    </ol>
  );
}

interface BreakoutV2BannerProps {
  readonly alerts: readonly V2BreakoutEvaluation[];
  readonly recentPosts: readonly TodayRecentPostDto[];
}

export function BreakoutV2Banner({ alerts, recentPosts }: BreakoutV2BannerProps) {
  const lead = alerts[0];
  if (lead === undefined) {
    return null;
  }
  const matchedPost = recentPosts.find((post) => post.id === lead.postId);
  const urgencyLabel =
    lead.urgency === "immediate_same_day"
      ? "Same-Day V2 Window Open (<24h)"
      : "Warm 48h Window — Ship V2 Before TTL";

  return (
    <section
      aria-label="Breakout V2 Same-Day Alert"
      className="space-y-3 rounded-[8px] border border-[#ffc20e] bg-[#111b3e] px-5 py-4"
      data-testid="breakout-v2-banner"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[68ch] space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tnum rounded-full border border-[#ffc20e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#fde07a]">
              {lead.multiplier.toFixed(1)}x Median Breakout
            </span>
            <span className="text-[12px] font-semibold text-[#fde07a]">{urgencyLabel}</span>
            {alerts.length > 1 ? (
              <span className="tnum text-[12px] text-[#94a3b8]">
                +{String(alerts.length - 1)} more
              </span>
            ) : null}
          </div>
          <h2 className="text-[16px] font-bold text-white">
            Drop today&apos;s plan — ship V2 on the same day
          </h2>
          <p className="tnum text-[13px] leading-[1.5] text-[#dbe4f5]">
            Rolling median is {String(Math.round(lead.rollingMedianViews))} views (elapsed{" "}
            {lead.elapsedHours.toFixed(1)}h).
            {matchedPost === undefined ? "" : ` Post: "${matchedPost.bodyPreview}"`}
          </p>
        </div>
        <Link className={BTN_PRIMARY} to="/studio">
          <span>Open V2 Same-Day Studio</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
      <BreakoutStepsList steps={lead.steps} />
    </section>
  );
}

function isSprintFinished(sprint: DailySprintDto): boolean {
  const allBlocksDone = sprint.block1Completed && sprint.block2Completed && sprint.block3Completed;
  const allSlotsDone =
    sprint.slotsJson.readAndSaveDone &&
    sprint.slotsJson.writeTwoPostsDone &&
    sprint.slotsJson.quoteClimbingDone &&
    sprint.slotsJson.answerAndFiveRepliesDone &&
    sprint.slotsJson.dailyLogDone &&
    sprint.slotsJson.tomorrowThreeLinesDone;
  return allBlocksDone || allSlotsDone;
}

interface SprintWrapUpBannerProps {
  readonly sprint: DailySprintDto | undefined;
  readonly profile: AccountProfileDto | undefined;
  readonly isPending: boolean;
  readonly onToggleAnchor: (checked: CheckedState) => void;
}

function resolveAnchorSummary(profile: AccountProfileDto | undefined, sprint: DailySprintDto) {
  const anchorText =
    profile === undefined || profile.offlineAnchor.trim().length === 0
      ? "Step away from X until tomorrow's morning block. Set a concrete offline grounding anchor in Settings before your first breakout week."
      : profile.offlineAnchor;
  const followersSummary =
    sprint.followersSnapshot === null
      ? "followers not logged"
      : `${String(sprint.followersSnapshot)} followers`;
  return { anchorText, followersSummary };
}

export function SprintWrapUpBanner(p: SprintWrapUpBannerProps) {
  if (p.sprint === undefined || !isSprintFinished(p.sprint)) {
    return null;
  }
  const { anchorText, followersSummary } = resolveAnchorSummary(p.profile, p.sprint);

  return (
    <section
      aria-label="60-Minute Sprint Wrap-Up"
      className="space-y-3 rounded-[8px] border border-[#22b14c] bg-[#111b3e] px-5 py-4"
      data-testid="sprint-wrapup-screen"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[68ch] space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22b14c] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#7ede99]">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#22b14c]" />
            60-Minute Sprint Complete
          </span>
          <h2 className="text-[16px] font-bold text-white">
            Close X — time for your offline grounding anchor
          </h2>
          <p className="text-[14px] leading-[1.55] text-[#dbe4f5]">{anchorText}</p>
          <p className="tnum text-[12px] text-[#94a3b8]">
            Today&apos;s log: {followersSummary} · Tomorrow&apos;s lines:{" "}
            {String(p.sprint.tomorrowThreeLinesJson.length)} / 3
          </p>
        </div>
        <Link className={BTN_SECONDARY} to="/settings">
          Edit Anchor
        </Link>
      </div>
      <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] px-3.5 py-2.5">
        <CheckboxField
          checked={p.sprint.offlineAnchorCompleted}
          className="flex items-start gap-2.5"
          disabled={p.isPending}
          label="Confirmed: 60 minutes done — stepped away from X today"
          onCheckedChange={p.onToggleAnchor}
          surface="enamel"
        />
      </div>
    </section>
  );
}
