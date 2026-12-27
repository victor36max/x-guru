import { useQuery } from "@tanstack/react-query";
import { type StageTier, evaluateMutualCircle } from "@x-guru/core";
import { Tabs, TabsPanel } from "@ui-sdk/react/tabs";
import { useCallback, useMemo, useState } from "react";
import { PostsBeforeRepliesNudge } from "../components/algorithm-guardrail-cards";
import { SKELETON_ENAMEL } from "../components/ui";
import {
  type RadarStageTabId,
  type ReplyLogEntryDto,
  countHiddenTabs,
  fetchCriticTriage,
  fetchProfile,
  fetchPublishedPosts,
  fetchRadarCrm,
  fetchRadarReplies,
  formatHandle,
  formatStageTierBadge,
  getVisibleTabs,
  isSentHumanReply,
  queryKeys,
  resolveActiveVisibleTab,
  resolveStageTier,
  useAgentRouteTab,
  useLiveEvents,
  useShowAllTools,
} from "../lib";
import {
  MovingTrainTab,
  RadarGuardrailBar,
  StrangerRoomsTab,
  WhyInboxTab,
  countWeeklyZeroPitchDms,
} from "./radar/index";
import { RadarErrorBanner, RadarHeader, RadarTabsHeader } from "./radar/radar-tabs-header";

const EMPTY_LIST: readonly never[] = [];

function useRadarQueries() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
    retryOnMount: false,
  });
  const repliesQuery = useQuery({
    queryKey: queryKeys.radarReplies,
    queryFn: fetchRadarReplies,
    staleTime: 10_000,
  });
  const crmQuery = useQuery({
    queryKey: queryKeys.radarCrm,
    queryFn: fetchRadarCrm,
    staleTime: 15_000,
  });
  const triageQuery = useQuery({
    queryKey: queryKeys.radarTriage,
    queryFn: fetchCriticTriage,
    staleTime: 15_000,
  });
  const postsQuery = useQuery({
    queryKey: queryKeys.publishedPosts,
    queryFn: fetchPublishedPosts,
    staleTime: 30_000,
  });
  const handleRetry = useCallback(() => {
    void profileQuery.refetch();
    void repliesQuery.refetch();
    void crmQuery.refetch();
    void triageQuery.refetch();
    void postsQuery.refetch();
  }, [crmQuery, postsQuery, profileQuery, repliesQuery, triageQuery]);
  return { profileQuery, repliesQuery, crmQuery, triageQuery, postsQuery, handleRetry };
}

function countDailyTargetsDone(
  dailyTargets: readonly { readonly handle: string }[],
  repliesToday: readonly ReplyLogEntryDto[],
): number {
  const replied = new Set(
    repliesToday.filter((e) => isSentHumanReply(e)).map((e) => e.targetHandle.toLowerCase()),
  );
  return dailyTargets.filter((t) => replied.has(t.handle.toLowerCase())).length;
}

function useRadarViewModel(
  q: ReturnType<typeof useRadarQueries>,
  snapshot: ReturnType<typeof useLiveEvents>["snapshot"],
  nowMs: number,
) {
  const profile = q.profileQuery.data?.profile;
  const topics = q.profileQuery.data?.topics ?? EMPTY_LIST;
  const repliesToday = q.repliesQuery.data?.replies ?? EMPTY_LIST;
  const dailyTargets = q.crmQuery.data?.dailyTargets ?? EMPTY_LIST;
  const regulars = q.crmQuery.data?.regulars ?? EMPTY_LIST;
  const allContacts = q.crmQuery.data?.allContacts ?? regulars;
  const dailyTargetsDone = useMemo(
    () => countDailyTargetsDone(dailyTargets, repliesToday),
    [dailyTargets, repliesToday],
  );
  const weeklyRegularsDone = useMemo(
    () => countWeeklyZeroPitchDms(regulars, nowMs),
    [nowMs, regulars],
  );
  const mutualCircle = useMemo(
    () =>
      q.crmQuery.data?.mutualCircle ??
      evaluateMutualCircle({
        mutualCount: allContacts.filter((c) => c.isMutual).length,
        followingCount: profile?.followingCount,
      }),
    [allContacts, profile?.followingCount, q.crmQuery.data?.mutualCircle],
  );
  return {
    profile,
    stageTier: resolveStageTier(q.profileQuery.data),
    topics,
    xApiEnabled: snapshot?.xApiEnabled ?? profile?.xApiEnabled ?? false,
    repliesToday,
    dailyReplyCount: q.repliesQuery.data?.count ?? snapshot?.dailyReplyCap.count ?? 0,
    capStatus: q.repliesQuery.data?.capStatus ?? snapshot?.dailyReplyCap.capStatus ?? "ok",
    pace: q.repliesQuery.data?.pace,
    dailyTargets,
    regulars,
    allContacts,
    mutualCircle,
    triageItems: q.triageQuery.data?.items ?? EMPTY_LIST,
    publishedPosts: q.postsQuery.data?.posts ?? EMPTY_LIST,
    defaultTopic: topics.at(0)?.label ?? "startups, money",
    dailyTargetsDone,
    weeklyRegularsDone,
  };
}

interface RadarTabsBodyProps {
  readonly vm: ReturnType<typeof useRadarViewModel>;
  readonly snapshot: ReturnType<typeof useLiveEvents>["snapshot"];
  readonly nowMs: number;
  readonly stageTier: StageTier;
}

const RADAR_TABS: readonly RadarStageTabId[] = ["trains", "rooms", "why"];

function isRadarTab(value: string): value is RadarStageTabId {
  return (RADAR_TABS as readonly string[]).includes(value);
}

function useRadarActiveTab() {
  const [activeTab, setActiveTab] = useState<RadarStageTabId>("trains");
  const handleTabChange = useCallback((next: string | null) => {
    if (next !== null && isRadarTab(next)) setActiveTab(next);
  }, []);
  useAgentRouteTab("/radar", handleTabChange);
  return { activeTab, handleTabChange };
}

function RadarWhyPanel(p: {
  readonly vm: ReturnType<typeof useRadarViewModel>;
  readonly snapshot: ReturnType<typeof useLiveEvents>["snapshot"];
  readonly nowMs: number;
}) {
  return (
    <TabsPanel keepMounted value="why">
      <WhyInboxTab
        activeAuditions={p.snapshot?.activeAuditions ?? EMPTY_LIST}
        allContacts={p.vm.allContacts}
        capStatus={p.vm.capStatus}
        dailyReplyCount={p.vm.dailyReplyCount}
        dailyTargets={p.vm.dailyTargets}
        mutualCircle={p.vm.mutualCircle}
        nowMs={p.nowMs}
        pace={p.vm.pace}
        publishedPosts={p.vm.publishedPosts}
        regulars={p.vm.regulars}
        repliesToday={p.vm.repliesToday}
        triageItems={p.vm.triageItems}
        xApiEnabled={p.vm.xApiEnabled}
      />
    </TabsPanel>
  );
}

function RadarTabPanels(p: {
  readonly vm: ReturnType<typeof useRadarViewModel>;
  readonly snapshot: ReturnType<typeof useLiveEvents>["snapshot"];
  readonly nowMs: number;
  readonly visibleTabs: readonly RadarStageTabId[];
}) {
  const showWhy = p.visibleTabs.includes("why");
  return (
    <>
      {p.visibleTabs.includes("trains") ? (
        <TabsPanel keepMounted value="trains">
          <MovingTrainTab
            capStatus={p.vm.capStatus}
            dailyReplyCount={p.vm.dailyReplyCount}
            defaultTopic={p.vm.defaultTopic}
            nowMs={p.nowMs}
            pace={p.vm.pace}
            publishedPosts={p.vm.publishedPosts}
            replies={p.vm.repliesToday}
            xApiEnabled={p.vm.xApiEnabled}
          />
        </TabsPanel>
      ) : null}
      <TabsPanel keepMounted value="rooms">
        <StrangerRoomsTab
          capStatus={p.vm.capStatus}
          dailyReplyCount={p.vm.dailyReplyCount}
          dailyTargets={p.vm.dailyTargets}
          isWhyTabVisible={showWhy}
          pace={p.vm.pace}
          profile={p.vm.profile}
          replies={p.vm.repliesToday}
          topics={p.vm.topics}
        />
      </TabsPanel>
      {showWhy ? <RadarWhyPanel nowMs={p.nowMs} snapshot={p.snapshot} vm={p.vm} /> : null}
    </>
  );
}

function RadarTabsBody({ vm, snapshot, nowMs, stageTier }: RadarTabsBodyProps) {
  const { activeTab, handleTabChange } = useRadarActiveTab();
  const [showAllTools, setShowAllTools] = useShowAllTools();
  const visibleTabs = getVisibleTabs("radar", stageTier, showAllTools);
  const effectiveTab = resolveActiveVisibleTab("radar", activeTab, stageTier, showAllTools);
  const handleRevealAll = useCallback(() => {
    setShowAllTools(true);
  }, [setShowAllTools]);
  return (
    <Tabs className="space-y-4" onValueChange={handleTabChange} value={effectiveTab}>
      <RadarTabsHeader
        hiddenCount={countHiddenTabs("radar", stageTier)}
        onRevealAll={handleRevealAll}
        showAllTools={showAllTools}
        visibleTabs={visibleTabs}
      />
      <RadarTabPanels nowMs={nowMs} snapshot={snapshot} visibleTabs={visibleTabs} vm={vm} />
    </Tabs>
  );
}

export function RadarWorkspace() {
  const { snapshot, nowMs } = useLiveEvents();
  const q = useRadarQueries();
  const vm = useRadarViewModel(q, snapshot, nowMs);
  const isInitialLoading = q.repliesQuery.isLoading && q.crmQuery.isLoading;
  const hasError =
    q.repliesQuery.isError ||
    q.crmQuery.isError ||
    q.profileQuery.isError ||
    q.triageQuery.isError ||
    q.postsQuery.isError;
  const subtitle =
    vm.profile === undefined
      ? "Loading Moving-Train Quote Coach, Stranger Rooms, and Audience CRM…"
      : `${formatHandle(vm.profile.handle)} · ${formatStageTierBadge(vm.stageTier)} · Stranger rooms, replies, and human relationships under 80/day`;

  return (
    <div className="space-y-5">
      <RadarHeader subtitle={subtitle} xApiEnabled={vm.xApiEnabled} />
      {hasError ? <RadarErrorBanner onRetry={q.handleRetry} /> : null}
      <RadarGuardrailBar
        capStatus={vm.capStatus}
        dailyReplyCount={vm.dailyReplyCount}
        dailyTargetsDone={vm.dailyTargetsDone}
        isLoading={isInitialLoading}
        live={snapshot}
        nowMs={nowMs}
        pace={vm.pace}
        weeklyRegularsDone={vm.weeklyRegularsDone}
      />
      <PostsBeforeRepliesNudge compact />
      {isInitialLoading ? (
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-9 w-96 ${SKELETON_ENAMEL}`} />
          <div className={`h-64 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <RadarTabsBody nowMs={nowMs} snapshot={snapshot} stageTier={vm.stageTier} vm={vm} />
      )}
    </div>
  );
}
