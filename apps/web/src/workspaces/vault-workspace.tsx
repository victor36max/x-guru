import { useQuery } from "@tanstack/react-query";
import { DAY_46_PATIENCE_ANCHOR } from "@x-guru/core";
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
  type AccountProfileDto,
  type InterviewsResponseDto,
  type IntroVersionDto,
  type VaultLabPostDto,
  type StoryDto,
  type TopicPillarDto,
  fetchInterviews,
  fetchIntros,
  fetchProfile,
  fetchPublishedPostRecords,
  fetchStories,
  formatHandle,
  formatStageLabel,
  queryKeys,
  useAgentRouteTab,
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

const VAULT_TABS = ["interview", "stories", "identity", "matrix"] as const;

function useVaultActiveTab() {
  const [activeTab, setActiveTab] = useState<string>("interview");
  const handleTabChange = useCallback((next: string | null) => {
    if (next !== null && (VAULT_TABS as readonly string[]).includes(next)) {
      setActiveTab(next);
    }
  }, []);
  useAgentRouteTab("/vault", handleTabChange);
  return { activeTab, handleTabChange };
}

function VaultTabs(p: {
  readonly profile: AccountProfileDto;
  readonly topics: readonly TopicPillarDto[];
  readonly interviews: InterviewsResponseDto;
  readonly stories: readonly StoryDto[];
  readonly pinnedIntro: IntroVersionDto | null;
  readonly posts: readonly VaultLabPostDto[];
}) {
  const { activeTab, handleTabChange } = useVaultActiveTab();
  return (
    <Tabs className="space-y-4" onValueChange={handleTabChange} value={activeTab}>
      <TabsList aria-label="Vault workspaces" className={TAB_LIST_ENAMEL}>
        <TabsTab className={TAB_ITEM_ENAMEL} value="interview">
          Life Interview
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="stories">
          Story Bank ({String(p.stories.length)})
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="identity">
          3-Topic Lock &amp; Profile
        </TabsTab>
        <TabsTab className={TAB_ITEM_ENAMEL} value="matrix">
          3×10 Matrix
        </TabsTab>
      </TabsList>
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
            pinnedIntro={p.pinnedIntro}
            profile={p.profile}
            recentPosts={p.posts}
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

export function VaultWorkspace() {
  const q = useVaultWorkspaceData();
  const isLoading =
    q.profileQuery.isLoading || q.interviewsQuery.isLoading || q.storiesQuery.isLoading;
  const hasError = q.profileQuery.isError || q.interviewsQuery.isError || q.storiesQuery.isError;
  const profile = q.profileQuery.data?.profile;
  const topics = q.profileQuery.data?.topics ?? EMPTY_TOPICS;
  const stories = q.storiesQuery.data?.stories ?? EMPTY_STORIES;
  const posts = q.postsQuery.data?.posts ?? EMPTY_POSTS;

  return (
    <div className="space-y-5">
      <VaultHeader
        handle={profile === undefined ? "@loading" : formatHandle(profile.handle)}
        pillarCount={topics.length}
        stageLabel={profile === undefined ? "Pre-1K" : formatStageLabel(profile.currentStage)}
        storyCount={stories.length}
      />
      {hasError ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
          role="alert"
        >
          <span>Could not load Vault data from the local X-Guru server.</span>
          <Button className={BTN_SECONDARY} onClick={q.handleRetry}>
            Retry
          </Button>
        </div>
      ) : null}
      {isLoading || profile === undefined || q.interviewsQuery.data === undefined ? (
        <div className={`${ENAMEL_CARD} space-y-3 p-5`}>
          <div className={`h-8 w-80 ${SKELETON_ENAMEL}`} />
          <div className={`h-44 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <VaultTabs
          interviews={q.interviewsQuery.data}
          pinnedIntro={q.introsQuery.data?.pinned ?? null}
          posts={posts}
          profile={profile}
          stories={stories}
          topics={topics}
        />
      )}
    </div>
  );
}
