import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import {
  type PostDto,
  createPost,
  deletePost,
  patchPost,
  queryKeys,
  selectPostHook,
  upsertPostHooks,
} from "../../lib";
import { type StudioDraftState, buildEmptyDraft } from "./studio-state";

function buildPostPayload(draft: StudioDraftState) {
  const replyTrimmed = draft.replyText.trim();
  return {
    kind: draft.kind,
    shape: draft.shape,
    topicPillarId: draft.topicPillarId,
    storyId: draft.storyId,
    hookArchetype: draft.hookArchetype,
    starterId: draft.starterId,
    parentPostId: draft.parentPostId,
    seriesName: draft.seriesName,
    seriesPart: draft.seriesPart,
    rawDraft: draft.rawDraft.length > 0 ? draft.rawDraft : draft.body,
    body: draft.body,
    splitLinkReply: draft.replyIsSplitLink && replyTrimmed.length > 0 ? replyTrimmed : null,
    seededFirstComment: !draft.replyIsSplitLink && replyTrimmed.length > 0 ? replyTrimmed : null,
    deliberateOmission:
      draft.deliberateOmission.trim().length > 0 ? draft.deliberateOmission.trim() : null,
    sendabilityWho: draft.sendabilityWho.trim().length > 0 ? draft.sendabilityWho.trim() : null,
    sendabilityWhy: draft.sendabilityWhy.trim().length > 0 ? draft.sendabilityWhy.trim() : null,
    numericQaVerified: draft.numericQaVerified,
  };
}

export function usePersistDraft(
  draft: StudioDraftState,
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
) {
  const queryClient = useQueryClient();
  return useCallback(
    async (override?: Partial<StudioDraftState>): Promise<PostDto> => {
      const merged: StudioDraftState = override === undefined ? draft : { ...draft, ...override };
      const payload = buildPostPayload(merged);
      const res =
        merged.postId === null
          ? await createPost(payload)
          : await patchPost(merged.postId, payload);
      const nonEmptyHooks = merged.hooks.filter((h) => h.text.trim().length > 0);
      if (nonEmptyHooks.length > 0) {
        await upsertPostHooks(
          res.post.id,
          nonEmptyHooks.map((h) => ({
            slot: h.slot,
            text: h.text.trim(),
            archetype: h.archetype,
            selected: h.selected,
          })),
        );
      }
      setDraft({ ...merged, postId: res.post.id });
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
      return res.post;
    },
    [draft, queryClient, setDraft],
  );
}

function usePersistHooksMutation(
  draft: StudioDraftState,
  persistDraftNow: (override?: Partial<StudioDraftState>) => Promise<PostDto>,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  return useMutation({
    mutationFn: async () => {
      const saved = await persistDraftNow();
      const selected = draft.hooks.find((h) => h.selected && h.text.trim().length > 0);
      if (selected !== undefined) {
        await selectPostHook(saved.id, selected.slot);
      }
      return saved;
    },
    onSuccess: () => {
      setErrorMessage(null);
      setSavedMessage("5-Hook Lab candidates saved.");
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not save hook candidates.");
    },
  });
}

export function useStudioMutations(
  draft: StudioDraftState,
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const queryClient = useQueryClient();
  const persistDraftNow = usePersistDraft(draft, setDraft);
  const saveScratchMutation = useMutation({
    mutationFn: () => persistDraftNow(),
    onSuccess: () => {
      setErrorMessage(null);
      setSavedMessage("Saved to 24h scratchpad.");
    },
    onError: (err) => {
      setSavedMessage(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not save scratchpad.");
    },
  });
  const trashMutation = useMutation({
    mutationFn: (postId: string) => deletePost(postId),
    onSuccess: (res) => {
      if (draft.postId === res.id) {
        setDraft(buildEmptyDraft());
      }
      setSavedMessage("Scratchpad trashed — zero drafts graveyard.");
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not trash post.");
    },
  });
  const persistHooksMutation = usePersistHooksMutation(
    draft,
    persistDraftNow,
    setSavedMessage,
    setErrorMessage,
  );
  return { persistDraftNow, saveScratchMutation, trashMutation, persistHooksMutation };
}
