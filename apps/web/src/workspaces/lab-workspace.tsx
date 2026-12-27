import type { RepairTableRow } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback, useState } from "react";
import {
  BTN_SECONDARY,
  ENAMEL_CARD,
  SKELETON_ENAMEL,
  TAB_ITEM_ENAMEL,
  TAB_LIST_ENAMEL,
} from "../components/ui";
import {
  type ConversionsResponseDto,
  type VaultLabPostDto,
  formatHandle,
  formatStageLabel,
  useAgentRouteTab,
  useLiveEvents,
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

function LabPrimaryPanels({ q }: { readonly q: ReturnType<typeof useLabWorkspaceQueries> }) {
  const profile = q.profileQuery.data?.profile;
  const batchesData = q.batchesQuery.data;
  if (profile === undefined || batchesData === undefined) return null;
  const posts = q.postsQuery.data?.posts ?? EMPTY_POSTS;
  const hasByok = (q.profileQuery.data?.credentials.byokProvidersConfigured.length ?? 0) > 0;
  return (
    <>
      <TabsPanel value="batches">
        <LabBatchesSection batchesData={batchesData} hasByokConfigured={hasByok} posts={posts} />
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

const LAB_TABS = ["batches", "funnels", "repair", "health", "monetization"] as const;

function LabTabsShell({
  q,
  repliesToday,
  nowMs,
}: {
  readonly q: ReturnType<typeof useLabWorkspaceQueries>;
  readonly repliesToday: number;
  readonly nowMs: number;
}) {
  const [activeTab, setActiveTab] = useState<string>("batches");
  const handleTabChange = useCallback((next: string | null) => {
    if (next !== null && (LAB_TABS as readonly string[]).includes(next)) {
      setActiveTab(next);
    }
  }, []);
  useAgentRouteTab("/lab", handleTabChange);
  return (
    <Tabs className="space-y-4" onValueChange={handleTabChange} value={activeTab}>
      <TabsList aria-label="Lab workspaces" className={TAB_LIST_ENAMEL}>
        <TabsTab className={TAB_ITEM_ENAMEL} value="batches">
          Batches &amp; S/F
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="funnels">
          Funnels &amp; Split
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="repair">
          Stall, Repair &amp; Retry
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="health">
          Health &amp; Shadowban
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="monetization">
          Monetization &amp; Runway
        </TabsTab>
      </TabsList>
      <LabPrimaryPanels q={q} />
      <LabRepairAndHealthPanels nowMs={nowMs} q={q} repliesToday={repliesToday} />
      <LabMonetizationPanel nowMs={nowMs} q={q} />
    </Tabs>
  );
}

export function LabWorkspace() {
  const { snapshot, nowMs } = useLiveEvents();
  const q = useLabWorkspaceQueries();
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
  const profile = q.profileQuery.data?.profile;
  return (
    <div className="space-y-5">
      <LabHeader
        activeExpCount={
          q.experimentsQuery.data?.active === null || q.experimentsQuery.data === undefined ? 0 : 1
        }
        handle={profile === undefined ? "@loading" : formatHandle(profile.handle)}
        stageLabel={profile === undefined ? "Pre-1K" : formatStageLabel(profile.currentStage)}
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
        <LabTabsShell nowMs={nowMs} q={q} repliesToday={snapshot?.dailyReplyCap.count ?? 0} />
      )}
    </div>
  );
}
