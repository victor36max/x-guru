import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import {
  type PostDto,
  fetchIntros,
  fetchPosts,
  fetchProfile,
  fetchStarters,
  fetchStories,
  queryKeys,
} from "../../lib";
import {
  useHookAndStarterCallbacks,
  useLoadAndPatchCallbacks,
  useStudioTransferCallbacks,
  useStudioViewCallbacks,
} from "./studio-actions";
import { useStudioMutations } from "./studio-mutations";
import { type StudioDraftState, type StudioTabId, buildEmptyDraft } from "./studio-state";
import { useStudioAgentBridge } from "./use-studio-agent-bridge";
import { findBreakoutCandidates } from "./v2/v2-helpers";

function useStudioQueries() {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 15_000,
  });
  const postsQuery = useQuery({
    queryKey: queryKeys.posts,
    queryFn: () => fetchPosts(),
    staleTime: 10_000,
  });
  const startersQuery = useQuery({
    queryKey: queryKeys.starters,
    queryFn: fetchStarters,
    staleTime: 300_000,
  });
  const storiesQuery = useQuery({
    queryKey: queryKeys.stories,
    queryFn: fetchStories,
    staleTime: 30_000,
  });
  const introsQuery = useQuery({
    queryKey: queryKeys.intros,
    queryFn: fetchIntros,
    staleTime: 30_000,
  });
  const retryAll = useCallback(() => {
    void profileQuery.refetch();
    void postsQuery.refetch();
    void startersQuery.refetch();
    void storiesQuery.refetch();
    void introsQuery.refetch();
  }, [introsQuery, postsQuery, profileQuery, startersQuery, storiesQuery]);
  return { profileQuery, postsQuery, startersQuery, storiesQuery, introsQuery, retryAll };
}

function useStudioPostLists(allPosts: readonly PostDto[], nowMs: number) {
  const scratchPosts = useMemo(
    () => allPosts.filter((p) => p.status === "scratch_24h"),
    [allPosts],
  );
  const queuedPosts = useMemo(
    () => allPosts.filter((p) => p.status === "spaced_queue"),
    [allPosts],
  );
  const recentPublishedPosts = useMemo(
    () =>
      allPosts.filter(
        (p) =>
          p.status === "published" &&
          p.publishedAt !== null &&
          nowMs - Date.parse(p.publishedAt) <= 86_400_000,
      ),
    [allPosts, nowMs],
  );
  const testedStarterIds = useMemo(
    () => allPosts.map((p) => p.starterId).filter((id): id is string => id !== null),
    [allPosts],
  );
  const existingScheduledMs = useMemo(
    () =>
      [
        ...recentPublishedPosts.map((p) => Date.parse(p.publishedAt ?? p.createdAt)),
        ...queuedPosts.map((p) => Date.parse(p.scheduledFor ?? p.createdAt)),
      ].filter((ms) => !Number.isNaN(ms)),
    [queuedPosts, recentPublishedPosts],
  );
  return { scratchPosts, queuedPosts, recentPublishedPosts, testedStarterIds, existingScheduledMs };
}

function useStudioMutationHandlers(
  m: ReturnType<typeof useStudioMutations>,
  postId: string | null,
) {
  const onTrashPost = useCallback(
    (id: string) => {
      m.trashMutation.mutate(id);
    },
    [m.trashMutation],
  );
  const onTrashCurrent = useCallback(() => {
    if (postId !== null) {
      m.trashMutation.mutate(postId);
    }
  }, [m.trashMutation, postId]);
  const onSaveScratch = useCallback(() => {
    m.saveScratchMutation.mutate();
  }, [m.saveScratchMutation]);
  const onPersistHooks = useCallback(() => {
    m.persistHooksMutation.mutate();
  }, [m.persistHooksMutation]);
  return { onTrashPost, onTrashCurrent, onSaveScratch, onPersistHooks };
}

function useStudioUiState() {
  const [activeTab, setActiveTab] = useState<StudioTabId>("composer");
  const [draft, setDraft] = useState<StudioDraftState>(buildEmptyDraft);
  const [gateOpen, setGateOpen] = useState(false);
  const [promptDrawerOpen, setPromptDrawerOpen] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onOpenPromptDrawer = useCallback(() => {
    setPromptDrawerOpen(true);
  }, []);
  const onOpenV2Studio = useCallback(() => {
    setActiveTab("v2_studio");
  }, []);
  return {
    activeTab,
    setActiveTab,
    draft,
    setDraft,
    gateOpen,
    setGateOpen,
    promptDrawerOpen,
    setPromptDrawerOpen,
    onOpenPromptDrawer,
    onOpenV2Studio,
    savedMessage,
    setSavedMessage,
    errorMessage,
    setErrorMessage,
  };
}

function useStudioAllCallbacks(
  ui: ReturnType<typeof useStudioUiState>,
  m: ReturnType<typeof useStudioMutations>,
) {
  return {
    ...useLoadAndPatchCallbacks(
      ui.setDraft,
      ui.setActiveTab,
      ui.setSavedMessage,
      ui.setErrorMessage,
    ),
    ...useHookAndStarterCallbacks(ui.setDraft, ui.setActiveTab, ui.setSavedMessage),
    ...useStudioViewCallbacks(
      ui.setDraft,
      ui.setActiveTab,
      ui.setGateOpen,
      ui.setSavedMessage,
      ui.setErrorMessage,
    ),
    ...useStudioTransferCallbacks(ui.setDraft, ui.setActiveTab, ui.setSavedMessage),
    ...useStudioMutationHandlers(m, ui.draft.postId),
  };
}

export function useStudioController(nowMs: number) {
  const queries = useStudioQueries();
  const ui = useStudioUiState();
  const allPosts = useMemo(
    () => queries.postsQuery.data?.posts ?? [],
    [queries.postsQuery.data?.posts],
  );
  const lists = useStudioPostLists(allPosts, nowMs);
  const breakouts = useMemo(
    () => findBreakoutCandidates(allPosts, nowMs).breakouts,
    [allPosts, nowMs],
  );
  const m = useStudioMutations(ui.draft, ui.setDraft, ui.setSavedMessage, ui.setErrorMessage);
  useStudioAgentBridge({ allPosts, ...ui });
  const callbacks = useStudioAllCallbacks(ui, m);
  return {
    queries,
    allPosts,
    lists,
    breakouts,
    activeTab: ui.activeTab,
    draft: ui.draft,
    gateOpen: ui.gateOpen,
    setGateOpen: ui.setGateOpen,
    promptDrawerOpen: ui.promptDrawerOpen,
    setPromptDrawerOpen: ui.setPromptDrawerOpen,
    onOpenPromptDrawer: ui.onOpenPromptDrawer,
    onOpenV2Studio: ui.onOpenV2Studio,
    savedMessage: ui.savedMessage,
    errorMessage: ui.errorMessage,
    persistDraftNow: m.persistDraftNow,
    savePending: m.saveScratchMutation.isPending,
    trashPending: m.trashMutation.isPending,
    hooksSavePending: m.persistHooksMutation.isPending,
    ...callbacks,
  };
}
