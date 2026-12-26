import type { AvailabilityWindow, PostStarter } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { BTN_SECONDARY, SKELETON_ENAMEL } from "../components/ui";
import {
  type IntroVersionDto,
  type StoryDto,
  type TopicPillarDto,
  formatHandle,
  formatStageLabel,
  useLiveEvents,
} from "../lib";
import {
  StudioComposerSection,
  StudioHookLabSection,
  StudioIntroSection,
  StudioListCleanerSection,
  StudioPublishGateDialog,
  StudioShipOrTrashStrip,
  StudioSpacingQueueSection,
  StudioStartersSection,
} from "./studio/index";
import { useStudioController } from "./studio/use-studio-controller";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";

const EMPTY_TOPICS: readonly TopicPillarDto[] = [];
const EMPTY_STARTERS: readonly PostStarter[] = [];
const EMPTY_STORIES: readonly StoryDto[] = [];
const EMPTY_INTROS: readonly IntroVersionDto[] = [];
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

function StudioTabBar({ queuedCount }: { readonly queuedCount: number }) {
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
      <TabsTab className={TAB_CLASS} value="queue">
        Spacing Queue ({String(queuedCount)})
      </TabsTab>
    </TabsList>
  );
}

function StudioPrimaryPanels({ ctrl }: { readonly ctrl: StudioCtrl }) {
  const profile = ctrl.queries.profileQuery.data?.profile;
  const topics = ctrl.queries.profileQuery.data?.topics ?? EMPTY_TOPICS;
  const starters = ctrl.queries.startersQuery.data?.starters ?? EMPTY_STARTERS;
  const stories = ctrl.queries.storiesQuery.data?.stories ?? EMPTY_STORIES;
  return (
    <>
      <TabsPanel value="composer">
        <StudioComposerSection
          draft={ctrl.draft}
          errorMessage={ctrl.errorMessage}
          followerCount={profile?.followerCount ?? 0}
          onOpenHookLab={ctrl.onOpenHookLab}
          onOpenPublishGate={ctrl.onOpenPublishGate}
          onPatchDraft={ctrl.onPatchDraft}
          onSaveScratch={ctrl.onSaveScratch}
          onTrashCurrent={ctrl.onTrashCurrent}
          savePending={ctrl.savePending}
          savedMessage={ctrl.savedMessage}
          topics={topics}
          trashPending={ctrl.trashPending}
        />
      </TabsPanel>
      <TabsPanel className="space-y-5" value="hooks">
        <StudioHookLabSection
          body={ctrl.draft.body}
          handle={profile?.handle ?? ""}
          hooks={ctrl.draft.hooks}
          onPersistHooks={ctrl.onPersistHooks}
          onPromoteHookToComposer={ctrl.onPromoteHook}
          onUpdateHooks={ctrl.onUpdateHooks}
          savePending={ctrl.hooksSavePending}
        />
        <StudioStartersSection
          onLaunchStarter={ctrl.onLaunchStarter}
          starters={starters}
          stories={stories}
          testedStarterIds={ctrl.lists.testedStarterIds}
          topics={topics}
        />
      </TabsPanel>
    </>
  );
}

function StudioSecondaryPanels({ ctrl }: { readonly ctrl: StudioCtrl }) {
  const profile = ctrl.queries.profileQuery.data?.profile;
  const versions = ctrl.queries.introsQuery.data?.versions ?? EMPTY_INTROS;
  const windows = profile?.availabilityWindowsJson ?? EMPTY_WINDOWS;
  const hasByok =
    (ctrl.queries.profileQuery.data?.credentials.byokProvidersConfigured.length ?? 0) > 0;
  return (
    <>
      <TabsPanel value="intro">
        <StudioIntroSection onSendIntroToComposer={ctrl.onSendIntro} versions={versions} />
      </TabsPanel>
      <TabsPanel value="list_cleaner">
        <StudioListCleanerSection
          body={ctrl.draft.body}
          deliberateOmission={ctrl.draft.deliberateOmission}
          hasByokConfigured={hasByok}
          onApplyCleanedText={ctrl.onApplyCleaned}
          onLoadListToComposer={ctrl.onLoadList}
          onUpdateBody={ctrl.onUpdateListBody}
          onUpdateOmission={ctrl.onUpdateOmission}
        />
      </TabsPanel>
      <TabsPanel value="queue">
        <StudioSpacingQueueSection
          availabilityWindows={windows}
          onLoadPost={ctrl.onLoadPost}
          onTrashPost={ctrl.onTrashPost}
          queuedPosts={ctrl.lists.queuedPosts}
          recentPublishedPosts={ctrl.lists.recentPublishedPosts}
        />
      </TabsPanel>
    </>
  );
}

function StudioTabsBody({ ctrl, nowMs }: { readonly ctrl: StudioCtrl; readonly nowMs: number }) {
  const profile = ctrl.queries.profileQuery.data?.profile;
  const windows = profile?.availabilityWindowsJson ?? EMPTY_WINDOWS;
  return (
    <>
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
        <StudioTabBar queuedCount={ctrl.lists.queuedPosts.length} />
        <StudioPrimaryPanels ctrl={ctrl} />
        <StudioSecondaryPanels ctrl={ctrl} />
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
  const ctrl = useStudioController(nowMs);
  const profile = ctrl.queries.profileQuery.data?.profile;
  const subtitle =
    profile === undefined
      ? "Loading Studio writing desk…"
      : `${formatHandle(profile.handle)} · ${formatStageLabel(profile.currentStage)} · Porcelain writing desk · Zero passive drafts`;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#22b14c]" />
          <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
            Studio
          </h1>
        </div>
        <p className="mt-1 text-[14px] text-[#94a3b8]">{subtitle}</p>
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
