import type { AvailabilityWindow } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback } from "react";
import { BTN_PRIMARY, BTN_SECONDARY, SKELETON_ENAMEL, SparkleAgentIcon } from "../components/ui";
import {
  buildStudioHeaderPrompt,
  formatHandle,
  formatStageLabel,
  useAskAgent,
  useLiveEvents,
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
  queuedCount,
  breakoutCount,
}: {
  readonly queuedCount: number;
  readonly breakoutCount: number;
}) {
  return (
    <TabsList
      aria-label="Studio tools"
      className="flex flex-wrap gap-1.5 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5"
    >
      <TabsTab className={TAB_CLASS} value="composer">
        Composer &amp; Linters
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="hooks">
        5-Hook Lab &amp; 40 Starters
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="intro">
        4-Line Intro (10:00)
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="list_cleaner">
        List Editor &amp; Bilingual Cleaner
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="visual_canvas">
        Visual Canvas (2000px)
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="story_series">
        Story -&gt; Series (9-Step)
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="v2_studio">
        V2 Breakout
        {breakoutCount > 0 ? <span className="tnum"> ({String(breakoutCount)})</span> : null}
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="multiplier">
        1-to-5 Multiplier
      </TabsTab>
      <TabsTab className={TAB_CLASS} value="queue">
        Spacing Queue <span className="tnum">({String(queuedCount)})</span>
      </TabsTab>
    </TabsList>
  );
}

function StudioTabsBody({ ctrl, nowMs }: { readonly ctrl: StudioCtrl; readonly nowMs: number }) {
  const profile = ctrl.queries.profileQuery.data?.profile;
  const windows = profile?.availabilityWindowsJson ?? EMPTY_WINDOWS;
  return (
    <>
      <StudioBreakoutBanner breakouts={ctrl.breakouts} onOpenV2={ctrl.onOpenV2Studio} />
      <StudioShipOrTrashStrip
        activePostId={ctrl.draft.postId}
        nowMs={nowMs}
        onLoadPost={ctrl.onLoadPost}
        onStartFresh={ctrl.onStartFresh}
        onTrashPost={ctrl.onTrashPost}
        scratchPosts={ctrl.lists.scratchPosts}
        trashPending={ctrl.trashPending}
      />
      <Tabs className="space-y-4" onValueChange={ctrl.onTabChange} value={ctrl.activeTab}>
        <StudioTabBar
          breakoutCount={ctrl.breakouts.length}
          queuedCount={ctrl.lists.queuedPosts.length}
        />
        <StudioAllTabPanels ctrl={ctrl} nowMs={nowMs} />
      </Tabs>
      <StudioPublishGateDialog
        availabilityWindows={windows}
        draft={ctrl.draft}
        existingScheduledMs={ctrl.lists.existingScheduledMs}
        nowMs={nowMs}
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

export function StudioWorkspace() {
  const { nowMs } = useLiveEvents();
  const { askAgent } = useAskAgent();
  const ctrl = useStudioController(nowMs);
  const profile = ctrl.queries.profileQuery.data?.profile;
  const subtitle =
    profile === undefined
      ? "Loading Studio writing desk…"
      : `${formatHandle(profile.handle)} · ${formatStageLabel(profile.currentStage)} · Porcelain writing desk · Visual Canvas & V2 Studio`;

  const handleAskStudioAgent = useCallback(() => {
    askAgent(buildStudioHeaderPrompt(ctrl.activeTab, ctrl.draft.postId, ctrl.draft.body));
  }, [askAgent, ctrl.activeTab, ctrl.draft.body, ctrl.draft.postId]);

  return (
    <div className="space-y-5">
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
        <Button
          className={BTN_PRIMARY}
          data-testid="studio-ask-agent-btn"
          onClick={handleAskStudioAgent}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Ask Agent</span>
        </Button>
      </div>
      {ctrl.queries.profileQuery.isError || ctrl.queries.postsQuery.isError ? (
        <StudioErrorBanner onRetry={ctrl.queries.retryAll} />
      ) : null}
      {ctrl.queries.profileQuery.isLoading ? (
        <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-5">
          <div className={`h-8 w-80 ${SKELETON_ENAMEL}`} />
          <div className={`h-48 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <StudioTabsBody ctrl={ctrl} nowMs={nowMs} />
      )}
    </div>
  );
}
