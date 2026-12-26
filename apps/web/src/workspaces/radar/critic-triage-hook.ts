import {
  type CriticTriageBucket,
  type CriticTriageResult,
  triageCriticComment,
} from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  type RadarPostDto,
  classifyCriticComment,
  copyWithCallback,
  createRadarPost,
  logHumanReply,
  queryKeys,
  sendPreciseCriticToV2Mine,
} from "../../lib";

async function executeCriticAction(
  bucket: CriticTriageBucket,
  criticHandle: string,
  commentText: string,
  funnyReplyDraft: string,
  sourcePost: RadarPostDto | undefined,
): Promise<CriticTriageBucket> {
  const cleanHandle = criticHandle.trim().replace(/^@+/u, "") || "critic";
  const trimmedComment = commentText.trim();
  const replyBody =
    bucket === "funny"
      ? funnyReplyDraft.trim() || `Good catch — ${trimmedComment.slice(0, 80)}`
      : bucket === "precise"
        ? `[V2 Backlog] ${trimmedComment}`
        : `[Muted] ${trimmedComment}`;
  await logHumanReply({
    targetHandle: cleanHandle,
    replyBody,
    criticTriageBucket: bucket,
    sourcePostId: sourcePost?.id ?? null,
  });
  if (bucket === "precise") {
    if (sourcePost !== undefined) {
      await sendPreciseCriticToV2Mine(sourcePost.id, trimmedComment);
    }
    await createRadarPost({
      kind: "v2",
      body: `V2 fix from @${cleanHandle}'s objection:\n\n"${trimmedComment}"\n\nWhat I missed:`,
      rawDraft: trimmedComment,
      parentPostId: sourcePost?.id ?? null,
    });
  }
  return bucket;
}

function criticSuccessMessage(bucket: CriticTriageBucket): string {
  if (bucket === "funny") {
    return "Logged funny critic exchange.";
  }
  if (bucket === "precise") {
    return "Sent precise objection to V2 backlog & comment mines (0 impact on your 80/day reply cap).";
  }
  return "Logged troll mute (0 impact on your 80/day reply cap). Mute on X and move on.";
}

function useCriticMutations(
  criticHandle: string,
  commentText: string,
  isAbusiveOverride: boolean,
  funnyReplyDraft: string,
  publishedPosts: readonly RadarPostDto[],
  onClassified: (res: CriticTriageResult) => void,
  onActionDone: (bucket: CriticTriageBucket) => void,
  onError: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const classifyMutation = useMutation({
    mutationFn: () => classifyCriticComment(commentText.trim(), isAbusiveOverride),
    onSuccess: onClassified,
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not classify comment.");
    },
  });
  const actionMutation = useMutation({
    mutationFn: (bucket: CriticTriageBucket) =>
      executeCriticAction(bucket, criticHandle, commentText, funnyReplyDraft, publishedPosts.at(0)),
    onSuccess: (bucket) => {
      onActionDone(bucket);
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarTriage });
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarReplies });
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not record critic triage.");
    },
  });
  return { classifyMutation, actionMutation };
}

function useCriticBucketHandlers(
  commentText: string,
  funnyReplyDraft: string,
  mutateBucket: (b: CriticTriageBucket) => void,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const onApplyFunny = useCallback(() => {
    if (funnyReplyDraft.trim().length === 0) {
      setErrorMessage("Write your witty human reply before logging a Funny response.");
      return;
    }
    mutateBucket("funny");
  }, [funnyReplyDraft, mutateBucket, setErrorMessage]);
  const onApplyPrecise = useCallback(() => {
    if (commentText.trim().length > 0) {
      mutateBucket("precise");
    }
  }, [commentText, mutateBucket]);
  const onApplyMute = useCallback(() => {
    if (commentText.trim().length > 0) {
      mutateBucket("mute");
    }
  }, [commentText, mutateBucket]);
  const onCopyFunny = useCallback(() => {
    const trimmed = funnyReplyDraft.trim();
    if (trimmed.length > 0) {
      copyWithCallback(trimmed, (copied) => {
        setSavedMessage(copied ? "Copied witty reply to clipboard." : "Copy reply manually.");
      });
    }
  }, [funnyReplyDraft, setSavedMessage]);
  return { onApplyFunny, onApplyPrecise, onApplyMute, onCopyFunny };
}

interface CriticDraftState {
  readonly criticHandle: string;
  readonly commentText: string;
  readonly isAbusiveOverride: boolean;
  readonly serverVerdict: CriticTriageResult | null;
  readonly funnyReplyDraft: string;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
}

const INITIAL_CRITIC: CriticDraftState = {
  criticHandle: "",
  commentText: "",
  isAbusiveOverride: false,
  serverVerdict: null,
  funnyReplyDraft: "",
  savedMessage: null,
  errorMessage: null,
};

function useCriticDraftSetters(setDraft: React.Dispatch<React.SetStateAction<CriticDraftState>>) {
  const setField = useCallback(
    <K extends keyof CriticDraftState>(key: K, value: CriticDraftState[K]) => {
      setDraft((prev) => ({ ...prev, [key]: value }));
    },
    [setDraft],
  );
  const setCriticHandle = useCallback(
    (v: string) => {
      setField("criticHandle", v);
    },
    [setField],
  );
  const setFunnyReplyDraft = useCallback(
    (v: string) => {
      setField("funnyReplyDraft", v);
    },
    [setField],
  );
  const setSavedMessage = useCallback(
    (v: string | null) => {
      setField("savedMessage", v);
    },
    [setField],
  );
  const setErrorMessage = useCallback(
    (v: string | null) => {
      setField("errorMessage", v);
    },
    [setField],
  );
  return { setCriticHandle, setFunnyReplyDraft, setSavedMessage, setErrorMessage };
}

function useCriticDraftInputHandlers(
  commentText: string,
  setDraft: React.Dispatch<React.SetStateAction<CriticDraftState>>,
  setErrorMessage: (v: string | null) => void,
  classifyMutate: () => void,
) {
  const onCommentChange = useCallback(
    (v: string) => {
      setDraft((prev) => ({ ...prev, serverVerdict: null, commentText: v }));
    },
    [setDraft],
  );
  const onAbusiveChange = useCallback(
    (c: boolean | "indeterminate") => {
      setDraft((prev) => ({ ...prev, serverVerdict: null, isAbusiveOverride: c === true }));
    },
    [setDraft],
  );
  const onClassify = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (commentText.trim().length === 0) {
        setErrorMessage("Paste the critic comment before classifying.");
        return;
      }
      classifyMutate();
    },
    [classifyMutate, commentText, setErrorMessage],
  );
  return { onCommentChange, onAbusiveChange, onClassify };
}

function computeVerdict(draft: CriticDraftState): CriticTriageResult | null {
  if (draft.serverVerdict !== null) {
    return draft.serverVerdict;
  }
  return draft.commentText.trim().length === 0
    ? null
    : triageCriticComment({ text: draft.commentText, isAbusiveOverride: draft.isAbusiveOverride });
}

export function useCriticTriage(publishedPosts: readonly RadarPostDto[]) {
  const [draft, setDraft] = useState<CriticDraftState>(INITIAL_CRITIC);
  const s = useCriticDraftSetters(setDraft);
  const onClassified = useCallback((res: CriticTriageResult) => {
    setDraft((prev) => ({ ...prev, serverVerdict: res, errorMessage: null }));
  }, []);
  const onActionDone = useCallback((bucket: CriticTriageBucket) => {
    setDraft({ ...INITIAL_CRITIC, savedMessage: criticSuccessMessage(bucket) });
  }, []);
  const { classifyMutation, actionMutation } = useCriticMutations(
    draft.criticHandle,
    draft.commentText,
    draft.isAbusiveOverride,
    draft.funnyReplyDraft,
    publishedPosts,
    onClassified,
    onActionDone,
    s.setErrorMessage,
  );
  const fieldHandlers = useCriticDraftInputHandlers(
    draft.commentText,
    setDraft,
    s.setErrorMessage,
    classifyMutation.mutate,
  );
  const bucketHandlers = useCriticBucketHandlers(
    draft.commentText,
    draft.funnyReplyDraft,
    actionMutation.mutate,
    s.setSavedMessage,
    s.setErrorMessage,
  );
  return {
    ...draft,
    setCriticHandle: s.setCriticHandle,
    setFunnyReplyDraft: s.setFunnyReplyDraft,
    verdict: useMemo(() => computeVerdict(draft), [draft]),
    classifyPending: classifyMutation.isPending,
    actionPending: actionMutation.isPending,
    ...fieldHandlers,
    ...bucketHandlers,
  };
}
