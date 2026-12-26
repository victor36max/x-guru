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

export function useStudioController(nowMs: number) {
  const queries = useStudioQueries();
  const [activeTab, setActiveTab] = useState<StudioTabId>("composer");
  const [draft, setDraft] = useState<StudioDraftState>(buildEmptyDraft);
  const [gateOpen, setGateOpen] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const allPosts = useMemo(
    () => queries.postsQuery.data?.posts ?? [],
    [queries.postsQuery.data?.posts],
  );
  const lists = useStudioPostLists(allPosts, nowMs);
  const m = useStudioMutations(draft, setDraft, setSavedMessage, setErrorMessage);
  const mutationHandlers = useStudioMutationHandlers(m, draft.postId);

  return {
    queries,
    lists,
    activeTab,
    draft,
    gateOpen,
    setGateOpen,
    savedMessage,
    errorMessage,
    persistDraftNow: m.persistDraftNow,
    savePending: m.saveScratchMutation.isPending,
    trashPending: m.trashMutation.isPending,
    hooksSavePending: m.persistHooksMutation.isPending,
    ...useLoadAndPatchCallbacks(setDraft, setActiveTab, setSavedMessage, setErrorMessage),
    ...useHookAndStarterCallbacks(setDraft, setActiveTab, setSavedMessage),
    ...useStudioViewCallbacks(
      setDraft,
      setActiveTab,
      setGateOpen,
      setSavedMessage,
      setErrorMessage,
    ),
    ...useStudioTransferCallbacks(setDraft, setActiveTab, setSavedMessage),
    ...mutationHandlers,
  };
}
