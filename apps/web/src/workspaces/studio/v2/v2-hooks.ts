import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type PostDto,
  type V2MineResponseDto,
  mineV2PostComments,
  syncPostRepliesFromX,
} from "../../../lib";
import { type StudioDraftState, copyTextToClipboard } from "../studio-state";
import { resolveBridgeReplyText } from "./v2-bridge-card";
import {
  SAMPLE_V2_COMMENTS,
  findBreakoutCandidates,
  formatElapsedCountdown,
  parsePastedComments,
} from "./v2-helpers";

function computeElapsedHours(selectedPost: PostDto | null, manualHoursAgo: string, nowMs: number) {
  if (selectedPost !== null) {
    const pubMs = Date.parse(selectedPost.publishedAt ?? selectedPost.createdAt);
    if (!Number.isNaN(pubMs)) {
      return Math.max(0, (nowMs - pubMs) / 3_600_000);
    }
  }
  const parsed = Number(manualHoursAgo);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 4;
}

function useMineCommentsMutation(params: {
  readonly commentsRaw: string;
  readonly selectedPost: PostDto | null;
  readonly manualV1Body: string;
  readonly setMined: (v: V2MineResponseDto) => void;
  readonly setBridgeReply: (v: string) => void;
  readonly setStatusMessage: (v: string | null) => void;
  readonly setErrorMessage: (v: string | null) => void;
}) {
  return useMutation({
    mutationFn: () =>
      mineV2PostComments({
        comments: parsePastedComments(params.commentsRaw),
        sourcePostId: params.selectedPost?.id,
        sourcePostBody: params.selectedPost?.body ?? params.manualV1Body,
        persist: params.selectedPost !== null,
      }),
    onSuccess: (res) => {
      params.setMined(res);
      params.setBridgeReply(res.suggestedBridgeReply);
      params.setErrorMessage(null);
      params.setStatusMessage(
        `Mined ${String(res.totalComments)} replies: ${String(res.youForgotCount)} "you forgot" gaps, ${String(res.thisIsWrongCount)} objections.`,
      );
    },
    onError: (err) => {
      params.setErrorMessage(err instanceof Error ? err.message : "Could not mine comments.");
    },
  });
}

function useSyncRepliesMutation(params: {
  readonly selectedPost: PostDto | null;
  readonly setCommentsRaw: (v: string) => void;
  readonly setStatusMessage: (v: string | null) => void;
  readonly setErrorMessage: (v: string | null) => void;
}) {
  return useMutation({
    mutationFn: () => syncPostRepliesFromX(params.selectedPost?.xPostId ?? "", 40, false),
    onSuccess: (res) => {
      if (!res.ok) {
        params.setErrorMessage(
          res.error ?? res.fallback?.reason ?? "Could not sync replies from X.",
        );
        return;
      }
      const replies = res.data ?? [];
      if (replies.length === 0) {
        params.setStatusMessage(
          "Synced 0 replies from X — paste additional replies manually below.",
        );
        return;
      }
      params.setCommentsRaw(
        replies
          .map((r) => {
            const handle = r.authorUsername ?? r.authorId;
            return handle !== undefined && handle.length > 0 ? `@${handle}: ${r.text}` : r.text;
          })
          .join("\n"),
      );
      params.setErrorMessage(null);
      params.setStatusMessage(`Loaded ${String(replies.length)} live replies from X (1 call).`);
    },
    onError: (err) => {
      params.setErrorMessage(err instanceof Error ? err.message : "Reply sync failed.");
    },
  });
}

function buildV2DraftBody(opener: string, mined: V2MineResponseDto | null): string {
  const notes =
    mined === null
      ? []
      : mined.clusters.flatMap((c) => c.sampleComments.slice(0, 2).map((s) => `- ${s}`));
  const detail =
    notes.length > 0
      ? `Key gaps & objections to address in your own words:\n${notes.join("\n")}`
      : "Add the missing items and sharpest reader points from V1 here.";
  return `${opener}\n\n${detail}`;
}

function useV2ClipboardAndDraftCallbacks(params: {
  readonly mined: V2MineResponseDto | null;
  readonly selectedPost: PostDto | null;
  readonly bridgeReply: string;
  readonly v2Url: string;
  readonly onCreateV2Draft: (patch: Partial<StudioDraftState>, message: string) => void;
  readonly setStatusMessage: (v: string | null) => void;
  readonly setBridgeCopied: (v: string | null) => void;
}) {
  const handleCopyPrompt = useCallback(() => {
    if (params.mined === null) {
      return;
    }
    const text = params.mined.promptText;
    void (async () => {
      const ok = await copyTextToClipboard(text);
      params.setStatusMessage(ok ? "Copied V2 Comment Miner prompt." : "Clipboard write blocked.");
    })();
  }, [params]);
  const handleUseOpener = useCallback(
    (opener: string) => {
      const body = buildV2DraftBody(opener, params.mined);
      params.onCreateV2Draft(
        {
          kind: "v2",
          parentPostId: params.selectedPost?.id ?? null,
          body,
          rawDraft: body,
          replyText: "",
          replyIsSplitLink: false,
        },
        "Loaded V2 Same-Day draft into Composer — finish in your own words and clear the 5-Check Gate.",
      );
    },
    [params],
  );
  const handleCopyBridge = useCallback(() => {
    const text = resolveBridgeReplyText(params.bridgeReply, params.v2Url);
    void (async () => {
      const ok = await copyTextToClipboard(text);
      params.setBridgeCopied(ok ? "Copied bridge reply." : "Clipboard blocked.");
    })();
  }, [params]);
  return { handleCopyPrompt, handleUseOpener, handleCopyBridge };
}

function useV2LocalFields(initialPostId: string) {
  const [selectedPostId, setSelectedPostId] = useState(initialPostId);
  const [manualV1Body, setManualV1Body] = useState(
    "How cooked is your local dev setup? 2x2 matrix of tools we still rely on.",
  );
  const [manualHoursAgo, setManualHoursAgo] = useState("4");
  const [commentsRaw, setCommentsRaw] = useState("");
  const [mined, setMined] = useState<V2MineResponseDto | null>(null);
  const [v2Url, setV2Url] = useState("");
  const [bridgeReply, setBridgeReply] = useState(
    "Read every comment here and built V2 with everything you said was missing -> [link V2 post]",
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bridgeCopied, setBridgeCopied] = useState<string | null>(null);
  return {
    selectedPostId,
    setSelectedPostId,
    manualV1Body,
    setManualV1Body,
    manualHoursAgo,
    setManualHoursAgo,
    commentsRaw,
    setCommentsRaw,
    mined,
    setMined,
    v2Url,
    setV2Url,
    bridgeReply,
    setBridgeReply,
    statusMessage,
    setStatusMessage,
    errorMessage,
    setErrorMessage,
    bridgeCopied,
    setBridgeCopied,
  };
}

function useV2FormActions(
  f: ReturnType<typeof useV2LocalFields>,
  runMine: () => void,
  runSync: () => void,
) {
  const handleSelectPost = useCallback(
    (next: string | null) => {
      if (next !== null) {
        f.setSelectedPostId(next);
        f.setStatusMessage(null);
        f.setErrorMessage(null);
      }
    },
    [f],
  );
  const handleLoadSamples = useCallback(() => {
    f.setCommentsRaw(SAMPLE_V2_COMMENTS);
    f.setErrorMessage(null);
  }, [f]);
  const handleRunMine = useCallback(() => {
    if (parsePastedComments(f.commentsRaw).length === 0) {
      f.setErrorMessage("Paste at least one reply (or load sample replies) before mining.");
      return;
    }
    runMine();
  }, [f, runMine]);
  const handleSyncReplies = useCallback(() => {
    runSync();
  }, [runSync]);
  return { handleSelectPost, handleLoadSamples, handleRunMine, handleSyncReplies };
}

export function useV2StudioController(
  allPosts: readonly PostDto[],
  nowMs: number,
  onCreateV2Draft: (patch: Partial<StudioDraftState>, message: string) => void,
) {
  const [liveNowMs, setLiveNowMs] = useState(() => Math.max(nowMs, Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNowMs(Date.now());
    }, 15_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  const effectiveNowMs = Math.max(nowMs, liveNowMs);

  const { rollingMedian, publishedPosts, breakouts } = useMemo(
    () => findBreakoutCandidates(allPosts, effectiveNowMs),
    [allPosts, effectiveNowMs],
  );
  const f = useV2LocalFields(breakouts[0]?.post.id ?? publishedPosts[0]?.id ?? "__manual__");
  const selectedPost = useMemo(
    () => publishedPosts.find((p) => p.id === f.selectedPostId) ?? null,
    [publishedPosts, f.selectedPostId],
  );
  const countdown = useMemo(
    () =>
      formatElapsedCountdown(computeElapsedHours(selectedPost, f.manualHoursAgo, effectiveNowMs)),
    [effectiveNowMs, f.manualHoursAgo, selectedPost],
  );
  const mineMutation = useMineCommentsMutation({ ...f, selectedPost });
  const syncRepliesMutation = useSyncRepliesMutation({ ...f, selectedPost });
  const actions = useV2ClipboardAndDraftCallbacks({ ...f, selectedPost, onCreateV2Draft });
  const formActions = useV2FormActions(f, mineMutation.mutate, syncRepliesMutation.mutate);

  return {
    rollingMedian,
    publishedPosts,
    breakouts,
    selectedPost,
    countdown,
    ...f,
    minePending: mineMutation.isPending,
    syncPending: syncRepliesMutation.isPending,
    ...formActions,
    ...actions,
  };
}
