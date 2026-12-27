import type { AvailabilityWindow, StageTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback } from "react";
import { BTN_PRIMARY, BTN_SECONDARY, SKELETON_ENAMEL, SparkleAgentIcon } from "../components/ui";
import {
  type StudioStageTabId,
  buildStudioHeaderPrompt,
  countHiddenTabs,
  formatHandle,
  formatStageTierBadge,
  getVisibleTabs,
  isTabVisible,
  resolveActiveVisibleTab,
  resolveStageTier,
  useAskAgent,
  useLiveEvents,
  useShowAllTools,
} from "../lib";
import {
  StudioBreakoutBanner,
  StudioPublishGateDialog,
  StudioShipOrTrashStrip,
} from "./studio/index";
import { StudioAllTabPanels } from "./studio/studio-tab-panels";
import { useStudioController } from "./studio/use-studio-controller";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3 py-2 text-[12px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";
const EMPTY_WINDOWS: readonly AvailabilityWindow[] = [];

type StudioCtrl = ReturnType<typeof useStudioController>;

const STUDIO_TAB_LABELS: Readonly<Record<StudioStageTabId, string>> = {
  composer: "Composer & Linters",
  hooks: "5-Hook Lab & 40 Starters",
  intro: "4-Line Intro (10:00)",
  list_cleaner: "List Editor & Bilingual Cleaner",
  visual_canvas: "Visual Canvas (2000px)",
  story_series: "Story -> Series (9-Step)",
  v2_studio: "V2 Breakout",
  multiplier: "1-to-5 Multiplier",
  queue: "Spacing Queue",
};

function StudioErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load Studio data from the local X-Guru server.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

function StudioTabBar({
  visibleTabs,
  hiddenCount,
  showAllTools,
  queuedCount,
  breakoutCount,
  onRevealAll,
}: {
  readonly visibleTabs: readonly StudioStageTabId[];
  readonly hiddenCount: number;
  readonly showAllTools: boolean;
  readonly queuedCount: number;
  readonly breakoutCount: number;
  readonly onRevealAll: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5">
      <TabsList aria-label="Studio tools" className="flex flex-wrap gap-1.5">
        {visibleTabs.map((tabId) => (
          <TabsTab key={tabId} className={TAB_CLASS} value={tabId}>
            {STUDIO_TAB_LABELS[tabId]}
            {tabId === "v2_studio" && breakoutCount > 0 ? (
              <span className="tnum"> ({String(breakoutCount)})</span>
            ) : null}
            {tabId === "queue" ? <span className="tnum"> ({String(queuedCount)})</span> : null}
          </TabsTab>
        ))}
      </TabsList>
      {!showAllTools && hiddenCount > 0 ? (
        <Button
          className="cursor-pointer rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 py-1.5 text-[11px] font-semibold text-[#94a3b8] transition-colors hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          data-testid="studio-reveal-all-tabs"
          onClick={onRevealAll}
        >
          +{String(hiddenCount)} stage-gated tabs · Show all
        </Button>
      ) : null}
    </div>
  );
}

interface StudioTabsBodyProps {
  readonly ctrl: StudioCtrl;
  readonly nowMs: number;
  readonly stageTier: StageTier;
  readonly showAllTools: boolean;
  readonly effectiveTab: StudioStageTabId;
  readonly onRevealAll: () => void;
}

function StudioTabsBody(p: StudioTabsBodyProps) {
  const { ctrl } = p;
  const profile = ctrl.queries.profileQuery.data?.profile;
  const visibleTabs = getVisibleTabs("studio", p.stageTier, p.showAllTools);
  return (
    <>
      <StudioBreakoutBanner breakouts={ctrl.breakouts} onOpenV2={ctrl.onOpenV2Studio} />
      <StudioShipOrTrashStrip
        activePostId={ctrl.draft.postId}
        nowMs={p.nowMs}
        onLoadPost={ctrl.onLoadPost}
        onStartFresh={ctrl.onStartFresh}
        onTrashPost={ctrl.onTrashPost}
        scratchPosts={ctrl.lists.scratchPosts}
        trashPending={ctrl.trashPending}
      />
      <Tabs className="space-y-4" onValueChange={ctrl.onTabChange} value={p.effectiveTab}>
        <StudioTabBar
          breakoutCount={ctrl.breakouts.length}
          hiddenCount={countHiddenTabs("studio", p.stageTier)}
          onRevealAll={p.onRevealAll}
          queuedCount={ctrl.lists.queuedPosts.length}
          showAllTools={p.showAllTools}
          visibleTabs={visibleTabs}
        />
        <StudioAllTabPanels
          ctrl={ctrl}
          nowMs={p.nowMs}
          showHookLab={isTabVisible("studio", "hooks", p.stageTier, p.showAllTools)}
        />
      </Tabs>
      <StudioPublishGateDialog
        availabilityWindows={profile?.availabilityWindowsJson ?? EMPTY_WINDOWS}
        draft={ctrl.draft}
        existingScheduledMs={ctrl.lists.existingScheduledMs}
        nowMs={p.nowMs}
        onEnsurePostSaved={ctrl.persistDraftNow}
        onOpenChange={ctrl.setGateOpen}
        onPatchDraft={ctrl.onPatchDraft}
        onPublishedOrQueued={ctrl.onPublishedOrQueued}
        onTrashCurrent={ctrl.onTrashCurrent}
        open={ctrl.gateOpen}
        xApiEnabled={profile?.xApiEnabled ?? false}
      />
    </>
  );
}

function StudioHeader({
  subtitle,
  onAskAgent,
}: {
  readonly subtitle: string;
  readonly onAskAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#22b14c]" />
          <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
            Studio
          </h1>
        </div>
        <p className="mt-1 text-[14px] text-[#94a3b8]">{subtitle}</p>
      </div>
      <Button className={BTN_PRIMARY} data-testid="studio-ask-agent-btn" onClick={onAskAgent}>
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent</span>
      </Button>
    </div>
  );
}

export function StudioWorkspace() {
  const { nowMs } = useLiveEvents();
  const { askAgent } = useAskAgent();
  const [showAllTools, setShowAllTools] = useShowAllTools();
  const ctrl = useStudioController(nowMs);
  const profile = ctrl.queries.profileQuery.data?.profile;
  const stageTier = resolveStageTier(ctrl.queries.profileQuery.data);
  const effectiveTab = resolveActiveVisibleTab("studio", ctrl.activeTab, stageTier, showAllTools);
  const subtitle =
    profile === undefined
      ? "Loading Studio writing desk…"
      : `${formatHandle(profile.handle)} · ${formatStageTierBadge(stageTier)} · Porcelain writing desk`;
  const handleRevealAll = useCallback(() => {
    setShowAllTools(true);
  }, [setShowAllTools]);
  const handleAskStudioAgent = useCallback(() => {
    askAgent(buildStudioHeaderPrompt(effectiveTab, ctrl.draft.postId, ctrl.draft.body));
  }, [askAgent, ctrl.draft.body, ctrl.draft.postId, effectiveTab]);

  return (
    <div className="space-y-5">
      <StudioHeader onAskAgent={handleAskStudioAgent} subtitle={subtitle} />
      {ctrl.queries.profileQuery.isError || ctrl.queries.postsQuery.isError ? (
        <StudioErrorBanner onRetry={ctrl.queries.retryAll} />
      ) : null}
      {ctrl.queries.profileQuery.isLoading ? (
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-8 w-80 ${SKELETON_ENAMEL}`} />
          <div className={`h-48 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <StudioTabsBody
          ctrl={ctrl}
          effectiveTab={effectiveTab}
          nowMs={nowMs}
          onRevealAll={handleRevealAll}
          showAllTools={showAllTools}
          stageTier={stageTier}
        />
      )}
    </div>
  );
}
