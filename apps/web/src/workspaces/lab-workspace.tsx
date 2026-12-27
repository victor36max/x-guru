import type { RepairTableRow, StageTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsPanel } from "@ui-sdk/react/tabs";
import { useCallback, useState } from "react";
import { BTN_SECONDARY, ENAMEL_CARD, SKELETON_ENAMEL } from "../components/ui";
import {
  type ConversionsResponseDto,
  type LabStageTabId,
  type VaultLabPostDto,
  countHiddenTabs,
  formatHandle,
  formatStageTierBadge,
  getVisibleTabs,
  resolveActiveVisibleTab,
  resolveStageTier,
  useAgentRouteTab,
  useLiveEvents,
  useShowAllTools,
} from "../lib";
import {
  LabBatchesSection,
  LabChecklistAndRatesSection,
  LabFunnelsSection,
  LabHealthSection,
  LabMonetizationSection,
  LabRepairSection,
  LabResurrectionSection,
  LabStallSection,
} from "./lab/index";
import { LabStageGatedNotice, LabTabListBar } from "./lab/lab-stage-bar";
import { useLabWorkspaceQueries } from "./lab/use-lab-queries";

const EMPTY_POSTS: readonly VaultLabPostDto[] = [];
const EMPTY_REPAIR_ROWS: readonly RepairTableRow[] = [];
const EMPTY_CONVERSIONS: ConversionsResponseDto = { conversions: [] };

function LabHeader({
  handle,
  stageLabel,
  totalPublished,
  activeExpCount,
  xApiEnabled,
}: {
  readonly handle: string;
  readonly stageLabel: string;
  readonly totalPublished: number;
  readonly activeExpCount: number;
  readonly xApiEnabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
          Lab
        </h1>
        <p className="mt-1 text-[14px] text-[#94a3b8]">
          {handle} · {stageLabel} · Diagnose in batches of 30, run 1-variable 10-post experiments,
          and verify account health.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          {String(totalPublished)} Published Posts
        </span>
        <span className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          {activeExpCount > 0 ? "1 Active 10-Post Lock" : "0 Active Experiments"}
        </span>
        <span className="rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          {xApiEnabled ? "Manual Sync Ready" : "Offline · CSV & Manual Ready"}
        </span>
      </div>
    </div>
  );
}

function LabPrimaryPanels({
  q,
  nowMs,
}: {
  readonly q: ReturnType<typeof useLabWorkspaceQueries>;
  readonly nowMs: number;
}) {
  const profile = q.profileQuery.data?.profile;
  const batchesData = q.batchesQuery.data;
  if (profile === undefined || batchesData === undefined) return null;
  const posts = q.postsQuery.data?.posts ?? EMPTY_POSTS;
  return (
    <>
      <TabsPanel value="batches">
        <LabBatchesSection batchesData={batchesData} nowMs={nowMs} posts={posts} />
      </TabsPanel>
      <TabsPanel value="funnels">
        <LabFunnelsSection
          dualEngine={batchesData.dualEngine}
          posts={posts}
          stage={profile.currentStage}
        />
      </TabsPanel>
    </>
  );
}

function LabRepairAndHealthPanels({
  q,
  repliesToday,
  nowMs,
}: {
  readonly q: ReturnType<typeof useLabWorkspaceQueries>;
  readonly repliesToday: number;
  readonly nowMs: number;
}) {
  const profile = q.profileQuery.data?.profile;
  const healthData = q.healthQuery.data;
  const experimentsData = q.experimentsQuery.data;
  if (profile === undefined || healthData === undefined || experimentsData === undefined)
    return null;
  const latestMedian = q.batchesQuery.data?.batches.at(-1)?.medianViews ?? 0;
  return (
    <>
      <TabsPanel value="repair">
        <div className="space-y-5">
          <LabStallSection matrixData={q.matrixQuery.data} />
          <LabRepairSection
            baselineMedianViews={latestMedian}
            experimentsData={experimentsData}
            posts={q.postsQuery.data?.posts ?? EMPTY_POSTS}
            rows={q.repairQuery.data?.rows ?? EMPTY_REPAIR_ROWS}
          />
          <LabResurrectionSection
            candidates={q.resurrectionQuery.data?.posts ?? EMPTY_POSTS}
            nowMs={nowMs}
          />
        </div>
      </TabsPanel>
      <TabsPanel value="health">
        <div className="space-y-5">
          <LabHealthSection healthHistory={healthData} profile={profile} />
          <LabChecklistAndRatesSection
            baselineMedianViews={latestMedian}
            planTier={profile.planTier}
            repliesToday={repliesToday}
          />
        </div>
      </TabsPanel>
    </>
  );
}

function LabMonetizationPanel({
  q,
  nowMs,
}: {
  readonly q: ReturnType<typeof useLabWorkspaceQueries>;
  readonly nowMs: number;
}) {
  const profile = q.profileQuery.data?.profile;
  const healthData = q.healthQuery.data;
  if (profile === undefined || healthData === undefined) return null;
  return (
    <TabsPanel value="monetization">
      <LabMonetizationSection
        conversionsData={q.conversionsQuery.data ?? EMPTY_CONVERSIONS}
        healthHistory={healthData}
        nowMs={nowMs}
        pinnedIntro={q.introsQuery.data?.pinned ?? null}
        posts={q.postsQuery.data?.posts ?? EMPTY_POSTS}
        profile={profile}
        questCompletedCount={q.todayQuery.data?.questSummary.completedCount ?? 0}
        regularsCount={q.crmQuery.data?.regulars.length ?? 0}
        storyCount={q.storiesQuery.data?.stories.length ?? 0}
      />
    </TabsPanel>
  );
}

const LAB_TABS: readonly LabStageTabId[] = [
  "batches",
  "funnels",
  "repair",
  "health",
  "monetization",
];

function isLabTab(value: string): value is LabStageTabId {
  return (LAB_TABS as readonly string[]).includes(value);
}

function LabTabsShell({
  q,
  repliesToday,
  nowMs,
  stageTier,
}: {
  readonly q: ReturnType<typeof useLabWorkspaceQueries>;
  readonly repliesToday: number;
  readonly nowMs: number;
  readonly stageTier: StageTier;
}) {
  const [activeTab, setActiveTab] = useState<LabStageTabId>("batches");
  const [showAllTools, setShowAllTools] = useShowAllTools();
  const handleTabChange = useCallback((next: string | null) => {
    if (next !== null && isLabTab(next)) setActiveTab(next);
  }, []);
  useAgentRouteTab("/lab", handleTabChange);
  const visibleTabs = getVisibleTabs("lab", stageTier, showAllTools);
  const handleRevealAll = useCallback(() => {
    setShowAllTools(true);
  }, [setShowAllTools]);
  if (visibleTabs.length === 0) {
    return <LabStageGatedNotice onRevealAll={handleRevealAll} stageTier={stageTier} />;
  }
  const effectiveTab = resolveActiveVisibleTab("lab", activeTab, stageTier, showAllTools);
  return (
    <Tabs className="space-y-4" onValueChange={handleTabChange} value={effectiveTab}>
      <LabTabListBar
        hiddenCount={countHiddenTabs("lab", stageTier)}
        onRevealAll={handleRevealAll}
        showAllTools={showAllTools}
        visibleTabs={visibleTabs}
      />
      <LabPrimaryPanels nowMs={nowMs} q={q} />
      <LabRepairAndHealthPanels nowMs={nowMs} q={q} repliesToday={repliesToday} />
      <LabMonetizationPanel nowMs={nowMs} q={q} />
    </Tabs>
  );
}

function getLabQueryFlags(q: ReturnType<typeof useLabWorkspaceQueries>) {
  const isLoading =
    q.profileQuery.isLoading ||
    q.batchesQuery.isLoading ||
    q.postsQuery.isLoading ||
    q.healthQuery.isLoading ||
    q.experimentsQuery.isLoading;
  const hasError =
    q.profileQuery.isError ||
    q.batchesQuery.isError ||
    q.postsQuery.isError ||
    q.healthQuery.isError ||
    q.experimentsQuery.isError;
  return { isLoading, hasError };
}

export function LabWorkspace() {
  const { snapshot, nowMs } = useLiveEvents();
  const q = useLabWorkspaceQueries();
  const { isLoading, hasError } = getLabQueryFlags(q);
  const profile = q.profileQuery.data?.profile;
  const stageTier = resolveStageTier(q.profileQuery.data);
  const activeExpCount =
    q.experimentsQuery.data?.active === null || q.experimentsQuery.data === undefined ? 0 : 1;
  return (
    <div className="space-y-5">
      <LabHeader
        activeExpCount={activeExpCount}
        handle={profile === undefined ? "@loading" : formatHandle(profile.handle)}
        stageLabel={formatStageTierBadge(stageTier)}
        totalPublished={q.batchesQuery.data?.totalPublished ?? 0}
        xApiEnabled={profile?.xApiEnabled ?? false}
      />
      {hasError ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
          role="alert"
        >
          <span>Could not load Lab analytics from the local X-Guru server.</span>
          <Button className={BTN_SECONDARY} onClick={q.refetchCore}>
            Retry
          </Button>
        </div>
      ) : null}
      {isLoading || profile === undefined ? (
        <div className={`${ENAMEL_CARD} space-y-3 p-5`}>
          <div className={`h-8 w-80 ${SKELETON_ENAMEL}`} />
          <div className={`h-44 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <LabTabsShell
          nowMs={nowMs}
          q={q}
          repliesToday={snapshot?.dailyReplyCap.count ?? 0}
          stageTier={stageTier}
        />
      )}
    </div>
  );
}
