import type { ReplyCapStatus, ReplyPaceEvaluation } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import { FormStatusLine } from "../../components/ui";
import {
  type ReplyLogEntryDto,
  buildClientReplyIntentUrl,
  copyWithCallback,
  logHumanReply,
  promoteReplyToStudio,
  queryKeys,
} from "../../lib";
import { TodayLoggedRepliesPromoter } from "./logged-replies-promoter";
import { ReplyLinterPanel, checkHumanReplyQuality } from "./reply-linter-panel";
import { WhyComposerActions, WhyComposerFields } from "./why-reply-composer-parts";

const EMPTY_REPLIES: readonly ReplyLogEntryDto[] = [];

export interface WhyReplyComposerProps {
  readonly replyHandle: string;
  readonly replyParentText: string;
  readonly replyXPostId: string | null;
  readonly replyIsMutual: boolean;
  readonly activeAuditionPostId: string | null;
  readonly repliesToday?: readonly ReplyLogEntryDto[];
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly onReplyHandleChange: (v: string) => void;
  readonly onReplyIsMutualChange: (v: boolean) => void;
  readonly onSavedMessage: (m: string | null) => void;
  readonly onErrorMessage: (m: string | null) => void;
  readonly onReplyLogged: (targetHandle: string) => void;
}

function validateWhyReply(
  handle: string,
  body: string,
  parentPostText: string,
  capStatus: ReplyCapStatus,
  frictionConfirmed: boolean,
): string | null {
  if (handle.length === 0 || body.length === 0) {
    return "Enter a target @handle and your human reply.";
  }
  if (!checkHumanReplyQuality(body, parentPostText).clean) {
    return 'Receptionist ("Thanks!") or generic AI-slop detected — ask a short question like "Why?" to keep the door open.';
  }
  return capStatus === "friction" && !frictionConfirmed
    ? "Confirm the 80/day cap notice before logging another reply."
    : null;
}

function useWhyReplySubmit(
  p: WhyReplyComposerProps,
  replyBody: string,
  frictionConfirmed: boolean,
  resetBody: () => void,
) {
  const queryClient = useQueryClient();
  const logMutation = useMutation({
    mutationFn: logHumanReply,
    onSuccess: (res) => {
      resetBody();
      p.onReplyLogged(res.reply.targetHandle);
      p.onErrorMessage(null);
      p.onSavedMessage(
        `Logged human reply to @${res.reply.targetHandle} (${String(res.dailyCount)}/80 today).`,
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarReplies });
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      p.onErrorMessage(err instanceof Error ? err.message : "Could not log reply.");
    },
  });
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const handle = p.replyHandle.trim().replace(/^@+/u, "");
      const body = replyBody.trim();
      const err = validateWhyReply(handle, body, p.replyParentText, p.capStatus, frictionConfirmed);
      if (err !== null) {
        p.onErrorMessage(err);
        return;
      }
      logMutation.mutate({
        targetHandle: handle,
        targetXPostId: p.replyXPostId,
        replyBody: body,
        isMutual: p.replyIsMutual,
        scaffoldUsed: checkHumanReplyQuality(body, p.replyParentText).lint.detectedScaffold,
        sourcePostId: p.activeAuditionPostId,
      });
    },
    [frictionConfirmed, logMutation, p, replyBody],
  );
  return { isPending: logMutation.isPending, handleSubmit };
}

function useWhyComposerCallbacks(
  p: WhyReplyComposerProps,
  replyBody: string,
  setReplyBody: React.Dispatch<React.SetStateAction<string>>,
  setFrictionConfirmed: (v: boolean) => void,
) {
  const onMutualChange = useCallback(
    (c: boolean | "indeterminate") => {
      p.onReplyIsMutualChange(c === true);
    },
    [p],
  );
  const onFrictionChange = useCallback(
    (c: boolean | "indeterminate") => {
      setFrictionConfirmed(c === true);
    },
    [setFrictionConfirmed],
  );
  const onInsertQuestion = useCallback(
    (q: string) => {
      setReplyBody((prev) => (prev.trim().length === 0 ? q : `${prev.trim()} ${q}`));
    },
    [setReplyBody],
  );
  const onCopy = useCallback(() => {
    const body = replyBody.trim();
    if (body.length === 0) {
      p.onErrorMessage("Write your human reply before copying.");
      return;
    }
    copyWithCallback(body, (copied) => {
      p.onErrorMessage(null);
      p.onSavedMessage(copied ? "Copied human reply to clipboard." : "Copy reply manually.");
    });
  }, [p, replyBody]);
  const onPromote = useCallback(() => {
    const body = replyBody.trim();
    if (body.length === 0) {
      p.onErrorMessage("Write your reply first before promoting it into a standalone post.");
      return;
    }
    promoteReplyToStudio(body, "Promoted from Why? Reply");
  }, [p, replyBody]);
  return { onMutualChange, onFrictionChange, onInsertQuestion, onCopy, onPromote };
}

function useWhyComposerDraft(p: WhyReplyComposerProps) {
  const [replyBody, setReplyBody] = useState("");
  const [frictionConfirmed, setFrictionConfirmed] = useState(false);
  const resetBody = useCallback(() => {
    setReplyBody("");
    setFrictionConfirmed(false);
  }, []);
  const { isPending, handleSubmit } = useWhyReplySubmit(p, replyBody, frictionConfirmed, resetBody);
  const cbs = useWhyComposerCallbacks(p, replyBody, setReplyBody, setFrictionConfirmed);
  return { replyBody, setReplyBody, frictionConfirmed, isPending, handleSubmit, ...cbs };
}

export function WhyReplyComposer(p: WhyReplyComposerProps) {
  const d = useWhyComposerDraft(p);
  const replyIntentUrl = useMemo(
    () => buildClientReplyIntentUrl(d.replyBody, p.replyXPostId),
    [d.replyBody, p.replyXPostId],
  );
  return (
    <div className="space-y-3">
      <form
        className="space-y-3 rounded-[6px] border border-[#1e5bff] bg-white p-3.5"
        data-testid="why-reply-composer"
        onSubmit={d.handleSubmit}
      >
        <WhyComposerFields
          onMutualChange={d.onMutualChange}
          onReplyBodyChange={d.setReplyBody}
          onReplyHandleChange={p.onReplyHandleChange}
          replyBody={d.replyBody}
          replyHandle={p.replyHandle}
          replyIsMutual={p.replyIsMutual}
          replyParentText={p.replyParentText}
        />
        <ReplyLinterPanel
          capStatus={p.capStatus}
          dailyReplyCount={p.dailyReplyCount}
          frictionConfirmed={d.frictionConfirmed}
          onFrictionChange={d.onFrictionChange}
          onInsertQuestion={d.onInsertQuestion}
          pace={p.pace}
          parentPostText={p.replyParentText}
          text={d.replyBody}
        />
        <WhyComposerActions
          canPromote={d.replyBody.trim().length > 0}
          isPending={d.isPending}
          onCopy={d.onCopy}
          onPromote={d.onPromote}
          replyIntentUrl={replyIntentUrl}
        />
        <FormStatusLine
          errorMessage={p.errorMessage}
          idleMessage="Strict HITL: Zero auto-reply buttons. Copy or open x.com/intent to post manually."
          savedMessage={p.savedMessage}
        />
      </form>
      <TodayLoggedRepliesPromoter repliesToday={p.repliesToday ?? EMPTY_REPLIES} />
    </div>
  );
}
