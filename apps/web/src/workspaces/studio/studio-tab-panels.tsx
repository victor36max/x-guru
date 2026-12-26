import type { AvailabilityWindow, PostStarter } from "@x-guru/core";
import { TabsPanel } from "@ui-sdk/react/tabs";
import type { IntroVersionDto, StoryDto, TopicPillarDto } from "../../lib";
import {
  StudioComposerSection,
  StudioHookLabSection,
  StudioIntroSection,
  StudioListCleanerSection,
  StudioMultiplierSection,
  StudioSpacingQueueSection,
  StudioStartersSection,
  StudioStorySeriesSection,
  StudioV2Section,
  StudioVisualCanvasSection,
} from "./index";
import type { useStudioController } from "./use-studio-controller";

const EMPTY_TOPICS: readonly TopicPillarDto[] = [];
const EMPTY_STARTERS: readonly PostStarter[] = [];
const EMPTY_STORIES: readonly StoryDto[] = [];
const EMPTY_INTROS: readonly IntroVersionDto[] = [];
const EMPTY_WINDOWS: readonly AvailabilityWindow[] = [];

type StudioCtrl = ReturnType<typeof useStudioController>;

function StudioWritingPanels({ ctrl }: { readonly ctrl: StudioCtrl }) {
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

function StudioIntroAndListPanels({ ctrl }: { readonly ctrl: StudioCtrl }) {
  const versions = ctrl.queries.introsQuery.data?.versions ?? EMPTY_INTROS;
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
    </>
  );
}

function StudioVisualsAndPipelinePanels({ ctrl }: { readonly ctrl: StudioCtrl }) {
  const profile = ctrl.queries.profileQuery.data?.profile;
  const stories = ctrl.queries.storiesQuery.data?.stories ?? EMPTY_STORIES;
  return (
    <>
      <TabsPanel value="visual_canvas">
        <StudioVisualCanvasSection
          activePostId={ctrl.draft.postId}
          handle={profile?.handle ?? ""}
        />
      </TabsPanel>
      <TabsPanel value="story_series">
        <StudioStorySeriesSection
          onTransferToComposer={ctrl.onLoadGeneratedDraft}
          stories={stories}
        />
      </TabsPanel>
    </>
  );
}

function StudioV2AndQueuePanels({
  ctrl,
  nowMs,
}: {
  readonly ctrl: StudioCtrl;
  readonly nowMs: number;
}) {
  const profile = ctrl.queries.profileQuery.data?.profile;
  const windows = profile?.availabilityWindowsJson ?? EMPTY_WINDOWS;
  return (
    <>
      <TabsPanel value="v2_studio">
        <StudioV2Section
          allPosts={ctrl.allPosts}
          nowMs={nowMs}
          onCreateV2Draft={ctrl.onLoadGeneratedDraft}
          xApiEnabled={profile?.xApiEnabled ?? false}
        />
      </TabsPanel>
      <TabsPanel value="multiplier">
        <StudioMultiplierSection
          allPosts={ctrl.allPosts}
          currentDraftBody={ctrl.draft.body}
          nowMs={nowMs}
          onLoadDerivative={ctrl.onLoadGeneratedDraft}
          onOpenPromptDrawer={ctrl.onOpenPromptDrawer}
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

export function StudioAllTabPanels({
  ctrl,
  nowMs,
}: {
  readonly ctrl: StudioCtrl;
  readonly nowMs: number;
}) {
  return (
    <>
      <StudioWritingPanels ctrl={ctrl} />
      <StudioIntroAndListPanels ctrl={ctrl} />
      <StudioVisualsAndPipelinePanels ctrl={ctrl} />
      <StudioV2AndQueuePanels ctrl={ctrl} nowMs={nowMs} />
    </>
  );
}
