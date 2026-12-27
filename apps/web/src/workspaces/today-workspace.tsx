import { useQuery } from "@tanstack/react-query";
import {
  type V2BreakoutEvaluation,
  evaluateMutualCircle,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import { useCallback, useMemo } from "react";
import {
  CircleOfFiftyCard,
  PostsBeforeRepliesNudge,
  WeeklyTopBookmarksCard,
} from "../components/algorithm-guardrail-cards";
import {
  STAGE_VISIBILITY_MAP,
  type TodayRecentPostDto,
  fetchProfile,
  fetchToday,
  fetchTodayQuest,
  formatHandle,
  formatStageTierBadge,
  queryKeys,
  resolveStageTier,
  useLiveEvents,
  useShowAllTools,
} from "../lib";
import {
  BreakoutV2Banner,
  CalibrationCallout,
  SprintWrapUpBanner,
  TodayErrorBanner,
  TodayFocusCards,
  TodayHeader,
  TodayMutationErrorBanner,
  TodayStageMissionCard,
  useDailyLogActions,
  useQuestDayActions,
  useTodayGuardrailMutations,
  useTodaySprintActions,
  useTomorrowLineForm,
} from "./today";
import { TodayFullCockpitBody } from "./today/today-cockpit-columns";
import { Stage0FocusedSection } from "./today/today-stage0-view";

const EMPTY_POSTS: readonly TodayRecentPostDto[] = [];
const EMPTY_ALERTS: readonly V2BreakoutEvaluation[] = [];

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
    retryOnMount: false,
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
    profileQuery,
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

function TodayCockpitSwitch({
  s,
  showFullCockpit,
}: {
  readonly s: ReturnType<typeof useTodayWorkspaceState>;
  readonly showFullCockpit: boolean;
}) {
  const body = (
    <TodayFullCockpitBody
      dailyLogActions={s.dailyLogActions}
      guardrails={s.guardrails}
      isLoading={s.todayQuery.isLoading}
      isProfileLoading={s.profileQuery.isLoading}
      isQuestLoading={s.questQuery.isLoading}
      lineForm={s.lineForm}
      live={s.snapshot}
      nowMs={s.nowMs}
      profile={s.profile}
      questActions={s.questActions}
      questData={s.questQuery.data}
      sprintActions={s.sprintActions}
      todayData={s.todayQuery.data}
    />
  );
  if (showFullCockpit) return body;
  return (
    <Stage0FocusedSection
      guardrails={s.guardrails}
      isLoading={s.todayQuery.isLoading}
      isProfileLoading={s.profileQuery.isLoading}
      live={s.snapshot}
      profile={s.profile}
      sprintActions={s.sprintActions}
      todayData={s.todayQuery.data}
    >
      {body}
    </Stage0FocusedSection>
  );
}

function useTodayAlgorithmCards(s: ReturnType<typeof useTodayWorkspaceState>) {
  const mutualCircle = useMemo(
    () =>
      s.todayQuery.data?.mutualCircle ??
      s.profileQuery.data?.mutualCircle ??
      evaluateMutualCircle({ mutualCount: 0, followingCount: s.profile?.followingCount }),
    [s.profile?.followingCount, s.profileQuery.data?.mutualCircle, s.todayQuery.data?.mutualCircle],
  );
  const topBookmarks = useMemo(
    () =>
      s.todayQuery.data?.topBookmarks ??
      selectWeeklyTopBookmarkedPosts(
        (s.todayQuery.data?.recentPosts ?? EMPTY_POSTS).map((post) => ({
          id: post.id,
          body: post.bodyPreview,
          bookmarks: post.bookmarks,
          views: post.views,
          likes: post.likes,
          publishedAt: post.publishedAt,
          shape: post.shape,
        })),
        s.nowMs,
      ),
    [s.nowMs, s.todayQuery.data?.recentPosts, s.todayQuery.data?.topBookmarks],
  );
  return { mutualCircle, topBookmarks };
}

export function TodayWorkspace() {
  const s = useTodayWorkspaceState();
  const [showAllTools] = useShowAllTools();
  const stageTier = resolveStageTier(s.profileQuery.data);
  const showFullCockpit =
    showAllTools ||
    STAGE_VISIBILITY_MAP[stageTier].showFullTodayCockpit ||
    s.profileQuery.isLoading;
  const isUncalibrated = s.profile !== undefined && s.profile.handle.trim().length === 0;
  const isStageZeroOrOne = stageTier === "stage_0_foundation" || stageTier === "stage_1_signal";
  const { mutualCircle, topBookmarks } = useTodayAlgorithmCards(s);
  const subtitle =
    s.profile === undefined
      ? "Loading your stage-focused daily loop…"
      : `${formatHandle(s.profile.handle)} · ${formatStageTierBadge(stageTier)} · Stage-focused daily cockpit`;
  return (
    <div className="space-y-5">
      <TodayHeader isUncalibrated={isUncalibrated} subtitle={subtitle} />
      <TodayBanners isUncalibrated={isUncalibrated} s={s} />
      <PostsBeforeRepliesNudge />
      <TodayStageMissionCard
        isLoading={s.profileQuery.isLoading}
        profileData={s.profileQuery.data}
        recentPosts={s.todayQuery.data?.recentPosts ?? EMPTY_POSTS}
        stageTier={stageTier}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {isStageZeroOrOne ? (
          <CircleOfFiftyCard mutualCircle={mutualCircle} surface="enamel" />
        ) : null}
        <div className={isStageZeroOrOne ? "" : "lg:col-span-2"}>
          <WeeklyTopBookmarksCard topBookmarks={topBookmarks} workspace="today" />
        </div>
      </div>
      <TodayFocusCards stageTier={stageTier} />
      <TodayCockpitSwitch s={s} showFullCockpit={showFullCockpit} />
    </div>
  );
}
