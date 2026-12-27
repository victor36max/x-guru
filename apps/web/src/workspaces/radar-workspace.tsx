import { useQuery } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback, useMemo, useState } from "react";
import { BTN_SECONDARY, SKELETON_ENAMEL } from "../components/ui";
import {
  fetchCriticTriage,
  fetchProfile,
  fetchPublishedPosts,
  fetchRadarCrm,
  fetchRadarReplies,
  formatHandle,
  formatStageLabel,
  isSentHumanReply,
  queryKeys,
  useAgentRouteTab,
  useLiveEvents,
} from "../lib";
import {
  MovingTrainTab,
  RadarGuardrailBar,
  StrangerRoomsTab,
  WhyInboxTab,
  countWeeklyZeroPitchDms,
} from "./radar/index";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";
const EMPTY_LIST: readonly never[] = [];

function RadarErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load Radar &amp; Rooms data from the local X-Guru server.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

function useRadarQueries() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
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

function RadarHeader({
  subtitle,
  xApiEnabled,
}: {
  readonly subtitle: string;
  readonly xApiEnabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ffc20e]" />
          <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
            Radar &amp; Rooms
          </h1>
        </div>
        <p className="mt-1 text-[14px] text-[#94a3b8]">{subtitle}</p>
      </div>
      <span
        className="inline-flex items-center gap-2 rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1.5 text-[12px] font-semibold text-[#dbe4f5]"
        data-testid="radar-xapi-mode"
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${xApiEnabled ? "bg-[#22b14c]" : "bg-[#94a3b8]"}`}
        />
        {xApiEnabled ? "X API ON · Manual Radar Sync" : "X API OFF · Local Mode"}
      </span>
    </div>
  );
}

function useRadarViewModel(
  q: ReturnType<typeof useRadarQueries>,
  snapshot: ReturnType<typeof useLiveEvents>["snapshot"],
  nowMs: number,
) {
  const profile = q.profileQuery.data?.profile;
  const topics = q.profileQuery.data?.topics ?? EMPTY_LIST;
  const xApiEnabled = snapshot?.xApiEnabled ?? profile?.xApiEnabled ?? false;
  const repliesToday = q.repliesQuery.data?.replies ?? EMPTY_LIST;
  const dailyTargets = q.crmQuery.data?.dailyTargets ?? EMPTY_LIST;
  const regulars = q.crmQuery.data?.regulars ?? EMPTY_LIST;
  const allContacts = q.crmQuery.data?.allContacts ?? regulars;
  const dailyTargetsDone = useMemo(() => {
    const replied = new Set(
      repliesToday.filter((e) => isSentHumanReply(e)).map((e) => e.targetHandle.toLowerCase()),
    );
    return dailyTargets.filter((t) => replied.has(t.handle.toLowerCase())).length;
  }, [dailyTargets, repliesToday]);
  const weeklyRegularsDone = useMemo(
    () => countWeeklyZeroPitchDms(regulars, nowMs),
    [nowMs, regulars],
  );
  return {
    profile,
    topics,
    xApiEnabled,
    repliesToday,
    dailyReplyCount: q.repliesQuery.data?.count ?? snapshot?.dailyReplyCap.count ?? 0,
    capStatus: q.repliesQuery.data?.capStatus ?? snapshot?.dailyReplyCap.capStatus ?? "ok",
    pace: q.repliesQuery.data?.pace,
    dailyTargets,
    regulars,
    allContacts,
    triageItems: q.triageQuery.data?.items ?? EMPTY_LIST,
    publishedPosts: q.postsQuery.data?.posts ?? EMPTY_LIST,
    defaultTopic: topics.at(0)?.label ?? "startups, money",
    dailyTargetsDone,
    weeklyRegularsDone,
  };
}

function RadarTabsHeader() {
  return (
    <TabsList
      aria-label="Radar & Rooms sections"
      className="flex flex-wrap gap-1.5 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5"
    >
      <TabsTab className={TAB_CLASS} value="trains">
        Moving-Train Quotes (&lt;2h)
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="rooms">
        Stranger Rooms &amp; Let&rsquo;s Connect
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="why">
        &ldquo;Why?&rdquo; Inbox, Triage &amp; CRM
      </TabsTab>
    </TabsList>
  );
}

interface RadarTabsBodyProps {
  readonly vm: ReturnType<typeof useRadarViewModel>;
  readonly snapshot: ReturnType<typeof useLiveEvents>["snapshot"];
  readonly nowMs: number;
}

const RADAR_TABS = ["trains", "rooms", "why"] as const;

function useRadarActiveTab() {
  const [activeTab, setActiveTab] = useState<string>("trains");
  const handleTabChange = useCallback((next: string | null) => {
    if (next !== null && (RADAR_TABS as readonly string[]).includes(next)) {
      setActiveTab(next);
    }
  }, []);
  useAgentRouteTab("/radar", handleTabChange);
  return { activeTab, handleTabChange };
}

function RadarTabsBody({ vm, snapshot, nowMs }: RadarTabsBodyProps) {
  const { activeTab, handleTabChange } = useRadarActiveTab();
  return (
    <Tabs className="space-y-4" onValueChange={handleTabChange} value={activeTab}>
      <RadarTabsHeader />
      <TabsPanel keepMounted value="trains">
        <MovingTrainTab
          capStatus={vm.capStatus}
          dailyReplyCount={vm.dailyReplyCount}
          defaultTopic={vm.defaultTopic}
          nowMs={nowMs}
          pace={vm.pace}
          publishedPosts={vm.publishedPosts}
          replies={vm.repliesToday}
          xApiEnabled={vm.xApiEnabled}
        />
      </TabsPanel>
      <TabsPanel keepMounted value="rooms">
        <StrangerRoomsTab
          capStatus={vm.capStatus}
          dailyReplyCount={vm.dailyReplyCount}
          pace={vm.pace}
          profile={vm.profile}
          replies={vm.repliesToday}
          topics={vm.topics}
        />
      </TabsPanel>
      <TabsPanel keepMounted value="why">
        <WhyInboxTab
          activeAuditions={snapshot?.activeAuditions ?? EMPTY_LIST}
          allContacts={vm.allContacts}
          capStatus={vm.capStatus}
          dailyReplyCount={vm.dailyReplyCount}
          dailyTargets={vm.dailyTargets}
          nowMs={nowMs}
          pace={vm.pace}
          publishedPosts={vm.publishedPosts}
          regulars={vm.regulars}
          repliesToday={vm.repliesToday}
          triageItems={vm.triageItems}
          xApiEnabled={vm.xApiEnabled}
        />
      </TabsPanel>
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
      : `${formatHandle(vm.profile.handle)} · ${formatStageLabel(vm.profile.currentStage)} · Ride <2h trains, open stranger rooms, and build names under 80/day`;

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
      {isInitialLoading ? (
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-9 w-96 ${SKELETON_ENAMEL}`} />
          <div className={`h-64 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <RadarTabsBody nowMs={nowMs} snapshot={snapshot} vm={vm} />
      )}
    </div>
  );
}
