import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QuestDayStatus } from "@x-guru/core";
import { useCallback, useState } from "react";
import {
  type LogQuickReplyPayload,
  deletePost,
  logQuickReply,
  patchQuestDay,
  queryKeys,
  updatePostMetrics,
} from "../../lib";

export function useQuestDayActions() {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: ({
      dayNumber,
      status,
      notes,
    }: {
      readonly dayNumber: number;
      readonly status: QuestDayStatus;
      readonly notes?: string | null;
    }) => patchQuestDay(dayNumber, { status, notes }),
    onSuccess: () => {
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.todayQuest });
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not update quest day.");
    },
  });

  const onUpdateDay = useCallback(
    (dayNumber: number, status: QuestDayStatus, notes?: string | null) => {
      setErrorMessage(null);
      mutation.mutate({ dayNumber, status, notes });
    },
    [mutation],
  );

  return { isPending: mutation.isPending, errorMessage, onUpdateDay };
}

function useAuditionMetricsMutation() {
  const queryClient = useQueryClient();
  const [auditionError, setAuditionError] = useState<string | null>(null);
  const metricsMutation = useMutation({
    mutationFn: ({ postId, views }: { readonly postId: string; readonly views: number }) =>
      updatePostMetrics(postId, { views }),
    onSuccess: () => {
      setAuditionError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setAuditionError(err instanceof Error ? err.message : "Could not update views.");
    },
  });
  const onUpdateViews = useCallback(
    (postId: string, views: number) => {
      setAuditionError(null);
      metricsMutation.mutate({ postId, views });
    },
    [metricsMutation],
  );
  return { auditionPending: metricsMutation.isPending, auditionError, onUpdateViews };
}

function useReplyAndTrashMutations() {
  const queryClient = useQueryClient();
  const [replyError, setReplyError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const replyMutation = useMutation({
    mutationFn: (payload: LogQuickReplyPayload) => logQuickReply(payload),
    onSuccess: () => {
      setReplyError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setReplyError(err instanceof Error ? err.message : "Could not log reply.");
    },
  });
  const deletePostMutation = useMutation({
    mutationFn: (postId: string) => deletePost(postId),
    onSuccess: () => {
      setDeleteError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : "Could not trash expired scratchpad.");
    },
  });
  const onLogReply = useCallback(
    (payload: LogQuickReplyPayload) => {
      setReplyError(null);
      replyMutation.mutate(payload);
    },
    [replyMutation],
  );
  const onDeletePost = useCallback(
    (postId: string) => {
      setDeleteError(null);
      deletePostMutation.mutate(postId);
    },
    [deletePostMutation],
  );
  return {
    replyPending: replyMutation.isPending,
    replyError,
    onLogReply,
    deletingPost: deletePostMutation.isPending,
    deleteError,
    onDeletePost,
  };
}

export function useTodayGuardrailMutations() {
  const audition = useAuditionMetricsMutation();
  const replyAndTrash = useReplyAndTrashMutations();
  return { ...audition, ...replyAndTrash };
}
