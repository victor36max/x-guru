import type { ReplyCapStatus, ReplyPaceEvaluation } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ENAMEL_CARD,
  FormStatusLine,
  PORCELAIN_CARD,
} from "../../components/ui";
import {
  type ReplyLogEntryDto,
  buildClientReplyIntentUrl,
  copyWithCallback,
  logHumanReply,
  promoteReplyToStudio,
  queryKeys,
} from "../../lib";
import { FirstTwentyHeader, FirstTwentyInputs } from "./first-twenty-header";
import { ReplyLinterPanel, checkHumanReplyQuality } from "./reply-linter-panel";

export interface FirstTwentyTrackerProps {
  readonly replies: readonly ReplyLogEntryDto[];
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
}

function submitFirstTwentyReply(
  targetHandle: string,
  replyBody: string,
  isMutual: boolean,
  capStatus: ReplyCapStatus,
  frictionConfirmed: boolean,
  mutate: (input: Parameters<typeof logHumanReply>[0]) => void,
  setError: (msg: string | null) => void,
) {
  const handle = targetHandle.trim().replace(/^@+/u, "");
  const body = replyBody.trim();
  if (handle.length === 0 || body.length === 0) {
    setError("Enter the replier's @handle and your human reply.");
    return;
  }
  const check = checkHumanReplyQuality(body);
  if (!check.clean) {
    setError("Rewrite receptionist or generic AI-slop replies before logging.");
    return;
  }
  if (capStatus === "friction" && !frictionConfirmed) {
    setError("Confirm the 80/day cap notice before logging another reply.");
    return;
  }
  mutate({
    targetHandle: handle,
    replyBody: body,
    isMutual,
    isMovingTrain: true,
    scaffoldUsed: check.lint.detectedScaffold,
  });
}

function useFirstTwentyLogMutation(
  onLogged: (handle: string, dailyCount: number) => void,
  onFailed: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logHumanReply,
    onSuccess: (res) => {
      onLogged(res.reply.targetHandle, res.dailyCount);
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarReplies });
      void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      onFailed(err instanceof Error ? err.message : "Could not log moving-train reply.");
    },
  });
}

function useFirstTwentyHandlers(
  replyBody: string,
  setReplyBody: React.Dispatch<React.SetStateAction<string>>,
  setIsMutual: (v: boolean) => void,
  setFrictionConfirmed: (v: boolean) => void,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const onInsertQuestion = useCallback(
    (q: string) => {
      setReplyBody((prev) => (prev.trim().length === 0 ? q : `${prev.trim()} ${q}`));
    },
    [setReplyBody],
  );
  const onMutualChange = useCallback(
    (c: boolean | "indeterminate") => {
      setIsMutual(c === true);
    },
    [setIsMutual],
  );
  const onFrictionChange = useCallback(
    (c: boolean | "indeterminate") => {
      setFrictionConfirmed(c === true);
    },
    [setFrictionConfirmed],
  );
  const onCopyReply = useCallback(() => {
    const body = replyBody.trim();
    if (body.length === 0) {
      setErrorMessage("Write your reply first before copying.");
      return;
    }
    copyWithCallback(body, (copied) => {
      setErrorMessage(null);
      setSavedMessage(copied ? "Copied human reply to clipboard." : "Copy reply manually.");
    });
  }, [replyBody, setErrorMessage, setSavedMessage]);
  const onPromoteToPost = useCallback(() => {
    const body = replyBody.trim();
    if (body.length === 0) {
      setErrorMessage("Write your reply first before turning it into a post.");
      return;
    }
    promoteReplyToStudio(body, "Promoted from First-20 Reply");
  }, [replyBody, setErrorMessage]);
  return { onInsertQuestion, onMutualChange, onFrictionChange, onCopyReply, onPromoteToPost };
}

function useFirstTwentyController(capStatus: ReplyCapStatus) {
  const [targetHandle, setTargetHandle] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [isMutual, setIsMutual] = useState(false);
  const [frictionConfirmed, setFrictionConfirmed] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onLogged = useCallback((handle: string, dailyCount: number) => {
    setTargetHandle("");
    setReplyBody("");
    setFrictionConfirmed(false);
    setErrorMessage(null);
    setSavedMessage(`Logged moving-train reply to @${handle} (${String(dailyCount)}/80 today).`);
  }, []);
  const logMutation = useFirstTwentyLogMutation(onLogged, setErrorMessage);
  const h = useFirstTwentyHandlers(
    replyBody,
    setReplyBody,
    setIsMutual,
    setFrictionConfirmed,
    setSavedMessage,
    setErrorMessage,
  );
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      submitFirstTwentyReply(
        targetHandle,
        replyBody,
        isMutual,
        capStatus,
        frictionConfirmed,
        logMutation.mutate,
        setErrorMessage,
      );
    },
    [capStatus, frictionConfirmed, isMutual, logMutation.mutate, replyBody, targetHandle],
  );
  return {
    state: { targetHandle, replyBody, isMutual, frictionConfirmed, savedMessage, errorMessage },
    setTargetHandle,
    setReplyBody,
    isPending: logMutation.isPending,
    onSubmit,
    ...h,
  };
}

function FirstTwentyActions({
  isPending,
  replyBody,
  onCopyReply,
  onPromoteToPost,
}: {
  readonly isPending: boolean;
  readonly replyBody: string;
  readonly onCopyReply: () => void;
  readonly onPromoteToPost: () => void;
}) {
  const replyIntentUrl = useMemo(() => buildClientReplyIntentUrl(replyBody), [replyBody]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} disabled={isPending} type="submit">
        {isPending ? "Logging…" : "Log Human Reply (+1/20)"}
      </Button>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        data-testid="first-20-turn-into-post-btn"
        disabled={replyBody.trim().length === 0}
        onClick={onPromoteToPost}
      >
        Turn Into Post
      </Button>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={onCopyReply}>
        Copy Reply
      </Button>
      <a
        className={BTN_PORCELAIN_SECONDARY}
        href={replyIntentUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Open in X
      </a>
    </div>
  );
}

export function FirstTwentyTracker(p: FirstTwentyTrackerProps) {
  const s = useFirstTwentyController(p.capStatus);
  const replyCount = useMemo(() => p.replies.filter((e) => e.isMovingTrain).length, [p.replies]);
  return (
    <section
      aria-label="First 20 replies live tracker"
      className={`${ENAMEL_CARD} space-y-3 p-4`}
      data-testid="first-20-tracker"
    >
      <FirstTwentyHeader replyCount={replyCount} />
      <form className={`${PORCELAIN_CARD} space-y-3 p-3.5`} onSubmit={s.onSubmit}>
        <FirstTwentyInputs
          isMutual={s.state.isMutual}
          onMutualChange={s.onMutualChange}
          onReplyBodyChange={s.setReplyBody}
          onTargetHandleChange={s.setTargetHandle}
          replyBody={s.state.replyBody}
          targetHandle={s.state.targetHandle}
        />
        <ReplyLinterPanel
          capStatus={p.capStatus}
          dailyReplyCount={p.dailyReplyCount}
          frictionConfirmed={s.state.frictionConfirmed}
          onFrictionChange={s.onFrictionChange}
          onInsertQuestion={s.onInsertQuestion}
          pace={p.pace}
          text={s.state.replyBody}
        />
        <FirstTwentyActions
          isPending={s.isPending}
          onCopyReply={s.onCopyReply}
          onPromoteToPost={s.onPromoteToPost}
          replyBody={s.state.replyBody}
        />
        <FormStatusLine
          errorMessage={s.state.errorMessage}
          idleMessage="Replies logged here count toward your First-20 progress and <80/day cap."
          savedMessage={s.state.savedMessage}
        />
      </form>
    </section>
  );
}
