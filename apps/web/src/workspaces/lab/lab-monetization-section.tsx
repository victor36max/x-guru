import {
  CREATOR_STUDIO_MAX_APPEALS,
  CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS,
  CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D,
  CREATOR_STUDIO_RETRY_WAIT_DAYS,
} from "@x-guru/core";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  CheckboxField,
  ChevronDownIcon,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  ProgressBarField,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type ConversionsResponseDto,
  type HealthHistoryResponseDto,
  type IntroVersionDto,
  type VaultLabPostDto,
  formatPlanLabel,
} from "../../lib";
import { LabProfileFunnelAndConversions } from "./lab-conversions-section";
import { useMonetizationState } from "./lab-monetization-hooks";
import {
  AssetRunwayCard,
  DayZeroPaperworkCard,
  QualifiedVolatilityPanel,
} from "./lab-monetization-panels";

function CreatorStudioProgressBars({
  profile,
  m,
}: {
  readonly profile: AccountProfileDto;
  readonly m: ReturnType<typeof useMonetizationState>;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <ProgressBarField
        label={`Verified Followers (Bar: ${String(CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS)})`}
        max={CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS}
        tone={m.readiness.checks.meetsFollowersBar ? "green" : "cobalt"}
        value={profile.verifiedFollowerCount}
        valueText={`${String(profile.verifiedFollowerCount)} / ${String(CREATOR_STUDIO_MIN_VERIFIED_FOLLOWERS)}`}
      />
      <ProgressBarField
        label="Verified Home Timeline Original Impressions 90d (Excl. Replies)"
        max={CREATOR_STUDIO_MIN_VERIFIED_IMPRESSIONS_90D}
        tone={m.readiness.checks.meetsImpressionsBar ? "green" : "cobalt"}
        value={m.parsedImpressions}
        valueText={`${String(m.parsedImpressions)} / 500,000`}
      />
    </div>
  );
}

function CreatorStudioRetryControls({
  m,
}: {
  readonly m: ReturnType<typeof useMonetizationState>;
}) {
  const { retryTracker } = m.readiness;
  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <p className="text-[12px] font-bold text-[#0f172a]">
        Ch 17 Application Rules ({String(CREATOR_STUDIO_MAX_APPEALS)} appeal ·{" "}
        {String(CREATOR_STUDIO_RETRY_WAIT_DAYS)}-day retry cooldown)
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-end">
        <Field className="space-y-1" name="csLastRejectionDate">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>
            Last Rejection Date (optional, YYYY-MM-DD)
          </FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={m.setLastRejectionDate}
            placeholder="YYYY-MM-DD"
            type="date"
            value={m.lastRejectionDate}
          />
        </Field>
        <CheckboxField
          checked={m.appealUsed}
          description={`Max ${String(CREATOR_STUDIO_MAX_APPEALS)} appeal allowed per rejection.`}
          label="1 appeal already used"
          onCheckedChange={m.onAppealUsedToggle}
        />
      </div>
      {retryTracker.hasPriorRejection ? (
        <p
          className="text-[12px] font-semibold text-[#1548cc]"
          data-testid="creator-studio-retry-status"
        >
          {retryTracker.canAppeal ? "1 appeal available" : "Appeal already used"} ·{" "}
          {retryTracker.canReapplyNow
            ? "42-day retry window open — eligible to reapply."
            : `${String(retryTracker.daysUntilRetry)} day(s) remaining in 42-day retry cooldown.`}
        </p>
      ) : null}
    </div>
  );
}

function CreatorStudioEligibilityGrid({
  profile,
  m,
}: {
  readonly profile: AccountProfileDto;
  readonly m: ReturnType<typeof useMonetizationState>;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:items-end">
      <Field className="space-y-1" name="csVerifiedImpressions">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          90d Verified Home Timeline Original Impressions (excl. replies)
        </FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={m.setVerifiedImpressions}
          type="number"
          value={m.verifiedImpressions}
        />
      </Field>
      <CheckboxField
        checked={m.ageCountryOk}
        description={`Plan: ${formatPlanLabel(profile.planTier)}`}
        label="18+ &amp; eligible country"
        onCheckedChange={m.onAgeCountryToggle}
      />
      <CheckboxField
        checked={m.originalPostsOnly}
        description="Copies &amp; light edits do not earn."
        label="Original posts only"
        onCheckedChange={m.onOriginalPostsToggle}
      />
    </div>
  );
}

function CreatorStudioBarsBody({
  profile,
  m,
}: {
  readonly profile: AccountProfileDto;
  readonly m: ReturnType<typeof useMonetizationState>;
}) {
  return (
    <div className="space-y-4">
      <CreatorStudioProgressBars m={m} profile={profile} />
      <CreatorStudioEligibilityGrid m={m} profile={profile} />
      <CreatorStudioRetryControls m={m} />
      {m.readiness.blockingReasons.length === 0 ? (
        <p className="rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] px-3.5 py-2.5 text-[13px] font-bold text-[#125c28]">
          All Creator Studio thresholds met — eligible to apply.
        </p>
      ) : (
        <ul className="space-y-1 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 text-[12px] text-[#475569]">
          {m.readiness.blockingReasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      <QualifiedVolatilityPanel
        onAddPayout={m.onAddPayoutPeriod}
        onRemovePayout={m.onRemovePayoutPeriod}
        payouts={m.payouts}
      />
    </div>
  );
}

function StageAwareCreatorStudioCard({
  profile,
  m,
}: {
  readonly profile: AccountProfileDto;
  readonly m: ReturnType<typeof useMonetizationState>;
}) {
  if (profile.currentStage === "pre_1k") {
    return (
      <section className={`${PORCELAIN_CARD} p-5`}>
        <Collapsible defaultOpen={false}>
          <CollapsibleTrigger
            className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
            data-testid="creator-studio-collapsible-trigger"
          >
            <div>
              <h2 className="text-[15px] font-bold text-[#0f172a]">
                Creator Studio Readiness Bar &amp; Payout Volatility (Secondary in Pre-1K)
              </h2>
              <p className="mt-0.5 text-[12px] text-[#475569]">
                Collapsed by default while under 1K followers—expand anytime.
              </p>
            </div>
            <ChevronDownIcon className="h-4 w-4 shrink-0 text-[#475569]" />
          </CollapsibleTrigger>
          <CollapsiblePanel className="mt-4 border-t border-[#cbd5e1] pt-4">
            <CreatorStudioBarsBody m={m} profile={profile} />
          </CollapsiblePanel>
        </Collapsible>
      </section>
    );
  }
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <h2 className="text-[15px] font-bold text-[#0f172a]">
        Creator Studio Readiness Bar &amp; Payout Volatility (Ch 17)
      </h2>
      <CreatorStudioBarsBody m={m} profile={profile} />
    </section>
  );
}

export interface LabMonetizationSectionProps {
  readonly profile: AccountProfileDto;
  readonly healthHistory: HealthHistoryResponseDto;
  readonly conversionsData: ConversionsResponseDto;
  readonly pinnedIntro: IntroVersionDto | null;
  readonly posts: readonly VaultLabPostDto[];
  readonly storyCount: number;
  readonly regularsCount: number;
  readonly questCompletedCount: number;
  readonly nowMs: number;
}

export function LabMonetizationSection(p: LabMonetizationSectionProps) {
  const m = useMonetizationState(p.profile, p.healthHistory, p.nowMs);
  return (
    <div className="space-y-5">
      <AssetRunwayCard
        publishedCount={p.posts.length}
        questCompletedCount={p.questCompletedCount}
        regularsCount={p.regularsCount}
        storyCount={p.storyCount}
      />
      <DayZeroPaperworkCard
        errorMsg={m.errorMsg}
        identityVerified={m.identityVerified}
        isPending={m.isPending}
        onIdentityToggle={m.onIdentityToggle}
        onPayoutToggle={m.onPayoutToggle}
        onSave={m.onSaveReadiness}
        payoutConnected={m.payoutConnected}
        savedMsg={m.savedMsg}
      />
      <StageAwareCreatorStudioCard m={m} profile={p.profile} />
      <LabProfileFunnelAndConversions
        conversionsData={p.conversionsData}
        pinnedIntro={p.pinnedIntro}
        posts={p.posts}
        profile={p.profile}
      />
    </div>
  );
}
