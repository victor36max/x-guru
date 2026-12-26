import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { V2BreakoutEvaluation } from "@x-guru/core";
import { useCallback } from "react";
import { TransitStationTrack } from "../components/transit-station-track";
import { ArrowRightIcon, BTN_PRIMARY, BTN_SECONDARY } from "../components/ui";
import {
  type AccountProfileDto,
  type ImportedPostDto,
  type LiveSnapshotDto,
  type QuestListResponseDto,
  type TodayRecentPostDto,
  type TodayResponseDto,
  fetchProfile,
  fetchToday,
  fetchTodayQuest,
  formatHandle,
  formatStageLabel,
  queryKeys,
  useLiveEvents,
} from "../lib";
import {
  AuditionHudCard,
  BreakoutV2Banner,
  CalibrationCallout,
  DailyLogCard,
  MonthFocusGuardCard,
  OfflineAnchorCard,
  PublicGoalScoreboardCard,
  ReplyCapPaceCard,
  SelfQuoteAndScratchCard,
  SprintWrapUpBanner,
  TodayErrorBanner,
  TodayMutationErrorBanner,
  TodayQuestCard,
  TodaySprintCard,
  TomorrowLinesCard,
  useDailyLogActions,
  useQuestDayActions,
  useTodayGuardrailMutations,
  useTodaySprintActions,
  useTomorrowLineForm,
} from "./today";

const EMPTY_LINES: readonly string[] = [];
const EMPTY_POSTS: readonly TodayRecentPostDto[] = [];
const EMPTY_IMPORTED: readonly ImportedPostDto[] = [];
const EMPTY_ALERTS: readonly V2BreakoutEvaluation[] = [];

function TodayHeader({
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

interface TodayGridProps {
  readonly todayData: TodayResponseDto | undefined;
  readonly questData: QuestListResponseDto | undefined;
  readonly isLoading: boolean;
  readonly isQuestLoading: boolean;
  readonly profile: AccountProfileDto | undefined;
  readonly live: LiveSnapshotDto | undefined;
  readonly nowMs: number;
  readonly sprintActions: ReturnType<typeof useTodaySprintActions>;
  readonly dailyLogActions: ReturnType<typeof useDailyLogActions>;
  readonly questActions: ReturnType<typeof useQuestDayActions>;
  readonly lineForm: ReturnType<typeof useTomorrowLineForm>;
  readonly guardrails: ReturnType<typeof useTodayGuardrailMutations>;
}

function TodayPrimaryColumn(p: TodayGridProps) {
  return (
    <div className="space-y-5">
      <TodaySprintCard
        isLoading={p.isLoading}
        isPending={p.sprintActions.sprintPending}
        onToggleBlock1={p.sprintActions.onToggleBlock1}
        onToggleBlock2={p.sprintActions.onToggleBlock2}
        onToggleBlock3={p.sprintActions.onToggleBlock3}
        onToggleSlot={p.sprintActions.onToggleSlot}
        sprint={p.todayData?.sprint}
      />
      <TodayQuestCard
        errorMessage={p.questActions.errorMessage}
        isLoading={p.isLoading && p.isQuestLoading}
        isPending={p.questActions.isPending}
        onUpdateDay={p.questActions.onUpdateDay}
        questData={p.questData}
        questSummary={p.todayData?.questSummary}
      />
      <MonthFocusGuardCard isLoading={p.isLoading} monthFocus={p.todayData?.monthFocus} />
      <DailyLogCard
        errorMessage={p.dailyLogActions.errorMessage}
        isLoading={p.isLoading}
        isPending={p.dailyLogActions.isPending}
        onSave={p.dailyLogActions.onSave}
        profile={p.profile}
        recentPosts={p.todayData?.recentPosts ?? EMPTY_POSTS}
        savedMessage={p.dailyLogActions.savedMessage}
        sprint={p.todayData?.sprint}
      />
    </div>
  );
}

function TodaySecondaryColumn(p: TodayGridProps) {
  const effectiveLive = p.live ?? p.todayData?.live;
  return (
    <div className="space-y-5">
      <AuditionHudCard
        activeAudition={effectiveLive?.activeAuditions[0]}
        errorMessage={p.guardrails.auditionError}
        isLoading={p.isLoading}
        isPending={p.guardrails.auditionPending}
        nowMs={p.nowMs}
        onUpdateViews={p.guardrails.onUpdateViews}
      />
      <ReplyCapPaceCard
        errorMessage={p.guardrails.replyError}
        isLoading={p.isLoading}
        isPending={p.guardrails.replyPending}
        live={effectiveLive}
        onLogReply={p.guardrails.onLogReply}
        replyPace={p.todayData?.replyPace}
      />
      <SelfQuoteAndScratchCard
        expiredScratch={p.todayData?.expiredScratch ?? EMPTY_IMPORTED}
        isDeletingPost={p.guardrails.deletingPost}
        isLoading={p.isLoading}
        onDeletePost={p.guardrails.onDeletePost}
        selfQuoteDue={p.todayData?.selfQuoteDue ?? EMPTY_IMPORTED}
      />
      <TomorrowLinesCard
        isPending={p.lineForm.linePending || p.sprintActions.sprintPending}
        lineDraft={p.lineForm.lineDraft}
        lineError={p.lineForm.lineError}
        lines={p.todayData?.sprint.tomorrowThreeLinesJson ?? EMPTY_LINES}
        onDraftChange={p.lineForm.setLineDraft}
        onRemoveLine={p.sprintActions.onRemoveTomorrowLine}
        onSubmit={p.lineForm.onSubmitLine}
      />
      <PublicGoalScoreboardCard
        currentQuestDay={p.todayData?.questSummary.nextDay?.day ?? 30}
        profile={p.profile}
        sprint={p.todayData?.sprint}
      />
      <OfflineAnchorCard
        isPending={p.sprintActions.sprintPending}
        onToggleAnchor={p.sprintActions.onToggleAnchor}
        profile={p.profile}
        sprint={p.todayData?.sprint}
      />
    </div>
  );
}

function useTodayWorkspaceState() {
  const { snapshot, nowMs } = useLiveEvents();
  const todayQuery = useQuery({
    queryKey: queryKeys.today,
    queryFn: fetchToday,
    staleTime: 15_000,
  });
  const questQuery = useQuery({
    queryKey: queryKeys.todayQuest,
    queryFn: fetchTodayQuest,
    staleTime: 30_000,
  });
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
  });
  const sprintActions = useTodaySprintActions(todayQuery.data?.sprint);
  const dailyLogActions = useDailyLogActions(todayQuery.data?.sprint);
  const questActions = useQuestDayActions();
  const lineForm = useTomorrowLineForm();
  const guardrails = useTodayGuardrailMutations();
  const onRetry = useCallback(() => {
    void todayQuery.refetch();
    void questQuery.refetch();
    void profileQuery.refetch();
  }, [profileQuery, questQuery, todayQuery]);

  return {
    snapshot,
    nowMs,
    todayQuery,
    questQuery,
    profile: profileQuery.data?.profile,
    sprintActions,
    dailyLogActions,
    questActions,
    lineForm,
    guardrails,
    onRetry,
  };
}

function TodayBanners({
  s,
  isUncalibrated,
}: {
  readonly s: ReturnType<typeof useTodayWorkspaceState>;
  readonly isUncalibrated: boolean;
}) {
  const effectiveLive = s.snapshot ?? s.todayQuery.data?.live;
  return (
    <>
      {s.todayQuery.isError ? <TodayErrorBanner onRetry={s.onRetry} /> : null}
      <TodayMutationErrorBanner
        message={s.sprintActions.mutationError}
        onDismiss={s.sprintActions.onDismissMutationError}
      />
      <BreakoutV2Banner
        alerts={effectiveLive?.breakoutAlerts ?? EMPTY_ALERTS}
        recentPosts={s.todayQuery.data?.recentPosts ?? EMPTY_POSTS}
      />
      <SprintWrapUpBanner
        isPending={s.sprintActions.sprintPending}
        onToggleAnchor={s.sprintActions.onToggleAnchor}
        profile={s.profile}
        sprint={s.todayQuery.data?.sprint}
      />
      {isUncalibrated ? <CalibrationCallout /> : null}
    </>
  );
}

export function TodayWorkspace() {
  const s = useTodayWorkspaceState();
  const isUncalibrated = s.profile !== undefined && s.profile.handle.trim().length === 0;
  const subtitle =
    s.profile === undefined
      ? "Loading your 60-minute daily loop…"
      : `${formatHandle(s.profile.handle)} · ${formatStageLabel(s.profile.currentStage)} · 60-minute daily operating loop`;
  const gridProps: TodayGridProps = {
    dailyLogActions: s.dailyLogActions,
    guardrails: s.guardrails,
    isLoading: s.todayQuery.isLoading,
    isQuestLoading: s.questQuery.isLoading,
    lineForm: s.lineForm,
    live: s.snapshot,
    nowMs: s.nowMs,
    profile: s.profile,
    questActions: s.questActions,
    questData: s.questQuery.data,
    sprintActions: s.sprintActions,
    todayData: s.todayQuery.data,
  };

  return (
    <div className="space-y-5">
      <TodayHeader isUncalibrated={isUncalibrated} subtitle={subtitle} />
      <TodayBanners isUncalibrated={isUncalibrated} s={s} />
      <TransitStationTrack
        isLoading={s.todayQuery.isLoading}
        questSummary={s.todayQuery.data?.questSummary}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <TodayPrimaryColumn {...gridProps} />
        <TodaySecondaryColumn {...gridProps} />
      </div>
    </div>
  );
}
