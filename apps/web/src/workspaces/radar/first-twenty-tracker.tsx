import { type ReplyCapStatus, type ReplyPaceEvaluation, lintReply } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import {
  type ReplyLogEntryDto,
  buildClientReplyIntentUrl,
  copyWithCallback,
  logHumanReply,
  queryKeys,
} from "../../lib";
import { ReplyLinterPanel } from "./reply-linter-panel";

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
  const lint = lintReply(body);
  if (!lint.passed) {
    setError("Rewrite receptionist or generic slop replies before logging.");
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
    scaffoldUsed: lint.detectedScaffold,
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
  return { onInsertQuestion, onMutualChange, onFrictionChange, onCopyReply };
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

function FirstTwentyInputs({ s }: { readonly s: ReturnType<typeof useFirstTwentyController> }) {
  return (
    <>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Responder @Handle</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={s.setTargetHandle}
          placeholder="@builder"
          value={s.state.targetHandle}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Your Human Reply</FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={s.setReplyBody}
          placeholder='Answer with a short follow-up question ("Why?", "What happened then?")...'
          rows={2}
          value={s.state.replyBody}
        />
      </Field>
      <CheckboxField
        checked={s.state.isMutual}
        description="Mutual replies weigh 4x (20 vs 5 in X's published score)."
        label="Mutual follower (4x priority)"
        onCheckedChange={s.onMutualChange}
      />
    </>
  );
}

function FirstTwentyHeader({ replyCount }: { readonly replyCount: number }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#f8fafc]">First-20-Replies Live Tracker</h3>
          <p className="text-[12px] text-[#94a3b8]">
            Stay for the argument — the first 20 responders under your quote are why you did it.
          </p>
        </div>
        <span
          className="tnum shrink-0 whitespace-nowrap text-[20px] font-bold text-[#f8fafc]"
          data-testid="first-20-count"
        >
          {String(replyCount)} / 20
        </span>
      </div>
      <progress
        aria-label="First 20 replies progress"
        className="h-2.5 w-full overflow-hidden rounded-full accent-[#22b14c]"
        max={20}
        value={Math.min(20, replyCount)}
      />
    </>
  );
}

function FirstTwentyActions({
  isPending,
  replyBody,
  onCopyReply,
}: {
  readonly isPending: boolean;
  readonly replyBody: string;
  readonly onCopyReply: () => void;
}) {
  const replyIntentUrl = useMemo(() => buildClientReplyIntentUrl(replyBody), [replyBody]);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} disabled={isPending} type="submit">
        {isPending ? "Logging…" : "Log Human Reply (+1/20)"}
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
        <FirstTwentyInputs s={s} />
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
