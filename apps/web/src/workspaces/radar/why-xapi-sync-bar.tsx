import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useState } from "react";
import { BTN_PRIMARY, BTN_SECONDARY, ENAMEL_CARD } from "../../components/ui";
import {
  type XApiCallEstimateDto,
  estimateRepliesSync,
  extractXPostIdFromUrl,
  queryKeys,
  syncPostReplies,
} from "../../lib";

export interface IncomingCommentItem {
  readonly id: string;
  readonly handle: string;
  readonly text: string;
  readonly isMutual: boolean;
  readonly askedQuestion: boolean;
  readonly xPostId: string | null;
  readonly ageMinutes: number;
}

function computeReplyAgeMinutes(createdAt: string | null, nowMs: number): number {
  if (createdAt === null || createdAt.trim().length === 0) {
    return 0;
  }
  const parsedMs = Date.parse(createdAt);
  if (Number.isNaN(parsedMs)) {
    return 0;
  }
  return Math.max(0, Math.round((nowMs - parsedMs) / 60_000));
}

function useXApiRepliesSync(
  cleanConvId: string,
  onLoadedReplies: (items: readonly IncomingCommentItem[]) => void,
) {
  const queryClient = useQueryClient();
  const [estimate, setEstimate] = useState<XApiCallEstimateDto | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const estimateMutation = useMutation({
    mutationFn: () => estimateRepliesSync(cleanConvId, 25),
    onSuccess: (res) => {
      setEstimate(res);
      setSyncError(res.blockedReason);
    },
    onError: (err) => {
      setSyncError(err instanceof Error ? err.message : "Could not estimate reply sync.");
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => syncPostReplies(cleanConvId, 25),
    onSuccess: (res) => {
      if (!res.ok) {
        setSyncError(res.error ?? "Reply sync blocked.");
        return;
      }
      const syncedAtMs = Date.now();
      const fetched = (res.data ?? []).map((reply, idx) => ({
        id: reply.id,
        handle: reply.authorId === null ? `replier_${String(idx + 1)}` : `user_${reply.authorId}`,
        text: reply.text,
        isMutual: false,
        askedQuestion: reply.text.includes("?"),
        xPostId: reply.id,
        ageMinutes: computeReplyAgeMinutes(reply.createdAt, syncedAtMs),
      }));
      onLoadedReplies(fetched);
      setSyncError(null);
      setSyncNote(`Fetched ${String(fetched.length)} replies (${res.mode} mode).`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
    },
    onError: (err) => {
      setSyncError(err instanceof Error ? err.message : "Could not fetch post replies.");
    },
  });

  return { estimate, syncError, setSyncError, syncNote, estimateMutation, syncMutation };
}

function SyncBarMessages({
  estimate,
  syncError,
  syncNote,
}: {
  readonly estimate: XApiCallEstimateDto | null;
  readonly syncError: string | null;
  readonly syncNote: string | null;
}) {
  return (
    <>
      {estimate === null ? null : (
        <p className="tnum text-[12px] text-[#dbe4f5]">
          Estimate: {String(estimate.billableCalls)} billable call · {String(estimate.cacheHits)}{" "}
          cache hit · {String(estimate.remainingBudget)} units left today.
        </p>
      )}
      {syncError === null ? null : (
        <p className="text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {syncError}
        </p>
      )}
      {syncNote === null ? null : <p className="text-[12px] text-[#86efac]">{syncNote}</p>}
    </>
  );
}

interface XApiRepliesSyncBarProps {
  readonly conversationId: string;
  readonly onConversationIdChange: (value: string) => void;
  readonly onLoadedReplies: (items: readonly IncomingCommentItem[]) => void;
}

function SyncBarControls(p: {
  readonly conversationId: string;
  readonly estimatePending: boolean;
  readonly syncPending: boolean;
  readonly onConversationIdChange: (v: string) => void;
  readonly onEstimate: () => void;
  readonly onSync: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field className="min-w-[200px] flex-1 space-y-1">
        <FieldLabel className="block text-[12px] font-semibold text-[#dbe4f5]">
          Post URL or Conversation ID (Manual Sync)
        </FieldLabel>
        <Input
          className="w-full rounded-[6px] border border-[#36497a] bg-[#080e24] px-3 py-2 text-[13px] text-[#f8fafc] placeholder:text-[#94a3b8] focus-visible:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          onValueChange={p.onConversationIdChange}
          placeholder="e.g. 2134111191274328459"
          value={p.conversationId}
        />
      </Field>
      <Button className={BTN_SECONDARY} disabled={p.estimatePending} onClick={p.onEstimate}>
        {p.estimatePending ? "Estimating…" : "Preview 1-Call Estimate"}
      </Button>
      <Button className={BTN_PRIMARY} disabled={p.syncPending} onClick={p.onSync}>
        {p.syncPending ? "Fetching…" : "Fetch Replies"}
      </Button>
    </div>
  );
}

export function XApiRepliesSyncBar({
  conversationId,
  onConversationIdChange,
  onLoadedReplies,
}: XApiRepliesSyncBarProps) {
  const cleanConvId = extractXPostIdFromUrl(conversationId) ?? conversationId.trim();
  const state = useXApiRepliesSync(cleanConvId, onLoadedReplies);
  const handleEstimate = useCallback(() => {
    if (cleanConvId.length === 0) {
      state.setSyncError("Enter a post URL or X conversation ID first.");
      return;
    }
    state.estimateMutation.mutate();
  }, [cleanConvId, state]);
  const handleSync = useCallback(() => {
    if (cleanConvId.length === 0) {
      state.setSyncError("Enter a post URL or X conversation ID first.");
      return;
    }
    state.syncMutation.mutate();
  }, [cleanConvId, state]);

  return (
    <div className={`${ENAMEL_CARD} space-y-2.5 p-3.5`} data-testid="xapi-replies-sync-bar">
      <SyncBarControls
        conversationId={conversationId}
        estimatePending={state.estimateMutation.isPending}
        onConversationIdChange={onConversationIdChange}
        onEstimate={handleEstimate}
        onSync={handleSync}
        syncPending={state.syncMutation.isPending}
      />
      <SyncBarMessages
        estimate={state.estimate}
        syncError={state.syncError}
        syncNote={state.syncNote}
      />
    </div>
  );
}
