import { TransitStationTrack } from "../../components/transit-station-track";
import type {
  AccountProfileDto,
  ImportedPostDto,
  LiveAuditionItemDto,
  LiveSnapshotDto,
  QuestListResponseDto,
  TodayRecentPostDto,
  TodayResponseDto,
} from "../../lib";
import {
  AuditionHudCard,
  DailyLogCard,
  MonthFocusGuardCard,
  OfflineAnchorCard,
  PublicGoalScoreboardCard,
  ReplyCapPaceCard,
  SelfQuoteAndScratchCard,
  TodayQuestCard,
  TodaySprintCard,
  TomorrowLinesCard,
  type useDailyLogActions,
  type useQuestDayActions,
  type useTodayGuardrailMutations,
  type useTodaySprintActions,
  type useTomorrowLineForm,
} from "./index";

const EMPTY_LINES: readonly string[] = [];
const EMPTY_POSTS: readonly TodayRecentPostDto[] = [];
const EMPTY_IMPORTED: readonly ImportedPostDto[] = [];
const EMPTY_AUDITIONS: readonly LiveAuditionItemDto[] = [];

export interface TodayGridProps {
  readonly todayData: TodayResponseDto | undefined;
  readonly questData: QuestListResponseDto | undefined;
  readonly isLoading: boolean;
  readonly isQuestLoading: boolean;
  readonly isProfileLoading: boolean;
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

function TodaySecondaryRituals(p: TodayGridProps) {
  const secondaryLoading = p.isLoading || p.isProfileLoading;
  return (
    <>
      <TomorrowLinesCard
        isLoading={p.isLoading}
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
        isLoading={secondaryLoading}
        profile={p.profile}
        sprint={p.todayData?.sprint}
      />
      <OfflineAnchorCard
        isLoading={secondaryLoading}
        isPending={p.sprintActions.sprintPending}
        onToggleAnchor={p.sprintActions.onToggleAnchor}
        profile={p.profile}
        sprint={p.todayData?.sprint}
      />
    </>
  );
}

function TodaySecondaryColumn(p: TodayGridProps) {
  const effectiveLive = p.live ?? p.todayData?.live;
  return (
    <div className="space-y-5">
      <AuditionHudCard
        activeAuditions={effectiveLive?.activeAuditions ?? EMPTY_AUDITIONS}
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
        deleteError={p.guardrails.deleteError}
        expiredScratch={p.todayData?.expiredScratch ?? EMPTY_IMPORTED}
        isDeletingPost={p.guardrails.deletingPost}
        isLoading={p.isLoading}
        onDeletePost={p.guardrails.onDeletePost}
        selfQuoteDue={p.todayData?.selfQuoteDue ?? EMPTY_IMPORTED}
      />
      <TodaySecondaryRituals {...p} />
    </div>
  );
}

export function TodayFullCockpitBody(p: TodayGridProps) {
  return (
    <>
      <TransitStationTrack isLoading={p.isLoading} questSummary={p.todayData?.questSummary} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <TodayPrimaryColumn {...p} />
        <TodaySecondaryColumn {...p} />
      </div>
    </>
  );
}
