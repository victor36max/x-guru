import { useQuery } from "@tanstack/react-query";
import { DAY_46_PATIENCE_ANCHOR, type StageTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useCallback, useState } from "react";
import { BTN_SECONDARY, ENAMEL_CARD, SKELETON_ENAMEL, TAB_ITEM_ENAMEL } from "../components/ui";
import {
  type AccountProfileDto,
  type InterviewsResponseDto,
  type IntroVersionDto,
  type StoryDto,
  type TopicPillarDto,
  type VaultLabPostDto,
  type VaultStageTabId,
  countHiddenTabs,
  fetchInterviews,
  fetchIntros,
  fetchProfile,
  fetchPublishedPostRecords,
  fetchStories,
  formatHandle,
  formatStageTierBadge,
  getVisibleTabs,
  queryKeys,
  resolveActiveVisibleTab,
  resolveStageTier,
  useAgentRouteTab,
  useShowAllTools,
} from "../lib";
import {
  VaultInterviewSection,
  VaultMatrixSection,
  VaultProfileSection,
  VaultStoriesSection,
  VaultTopicsSection,
} from "./vault/index";

const EMPTY_TOPICS: readonly TopicPillarDto[] = [];
const EMPTY_STORIES: readonly StoryDto[] = [];
const EMPTY_POSTS: readonly VaultLabPostDto[] = [];

function VaultHeader({
  handle,
  stageLabel,
  pillarCount,
  storyCount,
}: {
  readonly handle: string;
  readonly stageLabel: string;
  readonly pillarCount: number;
  readonly storyCount: number;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
          Vault
        </h1>
        <p className="mt-1 text-[14px] text-[#94a3b8]">
          {handle} · {stageLabel} · Turn lived life into concrete stories, lock 3 topics, and find
          your winning shape.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          {String(pillarCount)} / 3 Pillars
        </span>
        <span className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          {String(storyCount)} {storyCount === 1 ? "Story" : "Stories"}
        </span>
        <span className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          Day {String(DAY_46_PATIENCE_ANCHOR)} Patience Anchor
        </span>
      </div>
    </div>
  );
}

const VAULT_TABS: readonly VaultStageTabId[] = ["interview", "stories", "identity", "matrix"];

function isVaultTab(value: string): value is VaultStageTabId {
  return (VAULT_TABS as readonly string[]).includes(value);
}

function useVaultActiveTab() {
  const [activeTab, setActiveTab] = useState<VaultStageTabId>("interview");
  const handleTabChange = useCallback((next: string | null) => {
    if (next !== null && isVaultTab(next)) {
      setActiveTab(next);
    }
  }, []);
  useAgentRouteTab("/vault", handleTabChange);
  return { activeTab, handleTabChange };
}

function formatVaultTabLabel(tabId: VaultStageTabId, storyCount: number): string {
  if (tabId === "interview") return "Life Interview";
  if (tabId === "stories") return `Story Bank (${String(storyCount)})`;
  if (tabId === "identity") return "3-Topic Lock & Profile";
  return "3×10 Matrix";
}

function VaultTabListBar({
  visibleTabs,
  storyCount,
  hiddenCount,
  showAllTools,
  onRevealAll,
}: {
  readonly visibleTabs: readonly VaultStageTabId[];
  readonly storyCount: number;
  readonly hiddenCount: number;
  readonly showAllTools: boolean;
  readonly onRevealAll: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5">
      <TabsList aria-label="Vault workspaces" className="flex flex-wrap gap-1.5">
        {visibleTabs.map((tabId) => (
          <TabsTab key={tabId} className={TAB_ITEM_ENAMEL} value={tabId}>
            {formatVaultTabLabel(tabId, storyCount)}
          </TabsTab>
        ))}
      </TabsList>
      {!showAllTools && hiddenCount > 0 ? (
        <Button
          className="cursor-pointer rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 py-1.5 text-[11px] font-semibold text-[#94a3b8] transition-colors hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          data-testid="vault-reveal-all-tabs"
          onClick={onRevealAll}
        >
          +{String(hiddenCount)} stage-gated tab · Show all
        </Button>
      ) : null}
    </div>
  );
}

interface VaultTabsProps {
  readonly profile: AccountProfileDto;
  readonly stageTier: StageTier;
  readonly topics: readonly TopicPillarDto[];
  readonly interviews: InterviewsResponseDto;
  readonly stories: readonly StoryDto[];
  readonly pinnedIntro: IntroVersionDto | null;
  readonly posts: readonly VaultLabPostDto[];
  readonly mutualCount?: number;
  readonly serverPinnedPostText?: string | null;
}

function VaultTabs(p: VaultTabsProps) {
  const { activeTab, handleTabChange } = useVaultActiveTab();
  const [showAllTools, setShowAllTools] = useShowAllTools();
  const visibleTabs = getVisibleTabs("vault", p.stageTier, showAllTools);
  const effectiveTab = resolveActiveVisibleTab("vault", activeTab, p.stageTier, showAllTools);
  const handleRevealAll = useCallback(() => {
    setShowAllTools(true);
  }, [setShowAllTools]);

  return (
    <Tabs className="space-y-4" onValueChange={handleTabChange} value={effectiveTab}>
      <VaultTabListBar
        hiddenCount={countHiddenTabs("vault", p.stageTier)}
        onRevealAll={handleRevealAll}
        showAllTools={showAllTools}
        storyCount={p.stories.length}
        visibleTabs={visibleTabs}
      />
      <TabsPanel value="interview">
        <VaultInterviewSection data={p.interviews} />
      </TabsPanel>
      <TabsPanel value="stories">
        <VaultStoriesSection stories={p.stories} topics={p.topics} />
      </TabsPanel>
      <TabsPanel value="identity">
        <div className="space-y-5">
          <VaultTopicsSection topics={p.topics} />
          <VaultProfileSection
            mutualCount={p.mutualCount}
            pinnedIntro={p.pinnedIntro}
            profile={p.profile}
            recentPosts={p.posts}
            serverPinnedPostText={p.serverPinnedPostText}
          />
        </div>
      </TabsPanel>
      <TabsPanel value="matrix">
        <VaultMatrixSection posts={p.posts} />
      </TabsPanel>
    </Tabs>
  );
}

function useVaultWorkspaceData() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 15_000,
    retryOnMount: false,
  });
  const interviewsQuery = useQuery({
    queryKey: queryKeys.interviews,
    queryFn: fetchInterviews,
    staleTime: 15_000,
  });
  const storiesQuery = useQuery({
    queryKey: queryKeys.stories,
    queryFn: fetchStories,
    staleTime: 15_000,
  });
  const introsQuery = useQuery({
    queryKey: queryKeys.intros,
    queryFn: fetchIntros,
    staleTime: 30_000,
  });
  const postsQuery = useQuery({
    queryKey: queryKeys.postsPublished,
    queryFn: fetchPublishedPostRecords,
    staleTime: 30_000,
  });
  const handleRetry = useCallback(() => {
    void profileQuery.refetch();
    void interviewsQuery.refetch();
    void storiesQuery.refetch();
  }, [interviewsQuery, profileQuery, storiesQuery]);
  return { profileQuery, interviewsQuery, storiesQuery, introsQuery, postsQuery, handleRetry };
}

function VaultErrorAlert({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load Vault data from the local X-Guru server.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function VaultWorkspace() {
  const q = useVaultWorkspaceData();
  const isLoading =
    q.profileQuery.isLoading || q.interviewsQuery.isLoading || q.storiesQuery.isLoading;
  const hasError = q.profileQuery.isError || q.interviewsQuery.isError || q.storiesQuery.isError;
  const profile = q.profileQuery.data?.profile;
  const stageTier = resolveStageTier(q.profileQuery.data);
  const topics = q.profileQuery.data?.topics ?? EMPTY_TOPICS;
  const stories = q.storiesQuery.data?.stories ?? EMPTY_STORIES;
  const posts = q.postsQuery.data?.posts ?? EMPTY_POSTS;

  return (
    <div className="space-y-5">
      <VaultHeader
        handle={profile === undefined ? "@loading" : formatHandle(profile.handle)}
        pillarCount={topics.length}
        stageLabel={formatStageTierBadge(stageTier)}
        storyCount={stories.length}
      />
      {hasError ? <VaultErrorAlert onRetry={q.handleRetry} /> : null}
      {isLoading || profile === undefined || q.interviewsQuery.data === undefined ? (
        <div className={`${ENAMEL_CARD} space-y-3 p-5`}>
          <div className={`h-8 w-80 ${SKELETON_ENAMEL}`} />
          <div className={`h-44 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <VaultTabs
          interviews={q.interviewsQuery.data}
          mutualCount={q.profileQuery.data?.mutualCircle?.mutualCount}
          pinnedIntro={q.introsQuery.data?.pinned ?? null}
          posts={posts}
          profile={profile}
          serverPinnedPostText={q.profileQuery.data?.pinnedPostText ?? null}
          stageTier={stageTier}
          stories={stories}
          topics={topics}
        />
      )}
    </div>
  );
}
