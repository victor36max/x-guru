import type { ReplyCapStatus, ReplyPaceEvaluation } from "@x-guru/core";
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
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import { buildClientReplyIntentUrl, copyWithCallback, logHumanReply, queryKeys } from "../../lib";
import { ReplyLinterPanel, checkHumanReplyQuality } from "./reply-linter-panel";

export interface WhyReplyComposerProps {
  readonly replyHandle: string;
  readonly replyParentText: string;
  readonly replyXPostId: string | null;
  readonly replyIsMutual: boolean;
  readonly activeAuditionPostId: string | null;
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

interface WhyComposerFieldsProps {
  readonly replyHandle: string;
  readonly replyParentText: string;
  readonly replyIsMutual: boolean;
  readonly replyBody: string;
  readonly onReplyHandleChange: (v: string) => void;
  readonly onMutualChange: (c: boolean | "indeterminate") => void;
  readonly onReplyBodyChange: (v: string) => void;
}

function WhyComposerHeader({
  replyHandle,
  replyParentText,
  replyIsMutual,
}: {
  readonly replyHandle: string;
  readonly replyParentText: string;
  readonly replyIsMutual: boolean;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          Human Reply Composer (Receptionist-Reply Linter Active)
        </h3>
        {replyIsMutual ? (
          <span className="rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2 py-0.5 text-[11px] font-bold text-[#1548cc]">
            4x Mutual (20 vs 5)
          </span>
        ) : null}
      </div>
      {replyParentText.length > 0 ? (
        <p className="rounded-[4px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-[12px] text-[#475569]">
          Replying to <span className="font-bold text-[#0f172a]">@{replyHandle}</span>: &ldquo;
          {replyParentText}&rdquo;
        </p>
      ) : null}
    </>
  );
}

function WhyComposerFields(p: WhyComposerFieldsProps) {
  return (
    <>
      <WhyComposerHeader
        replyHandle={p.replyHandle}
        replyIsMutual={p.replyIsMutual}
        replyParentText={p.replyParentText}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Target @Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onReplyHandleChange}
            placeholder="@reader_name"
            value={p.replyHandle}
          />
        </Field>
        <div className="flex items-end">
          <CheckboxField
            checked={p.replyIsMutual}
            className="flex w-full items-center gap-2 rounded-[6px] border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2.5"
            label="Mutual follower (4x weight)"
            onCheckedChange={p.onMutualChange}
          />
        </div>
      </div>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Your Reply (Ask &ldquo;Why?&rdquo;, Never Just &ldquo;Thanks!&rdquo;)
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          onValueChange={p.onReplyBodyChange}
          placeholder='Turn "nice chart" into a person: "Why?" / "What happened then?" / "Which one would you pick?"'
          rows={3}
          value={p.replyBody}
        />
      </Field>
    </>
  );
}

function WhyComposerActions(p: {
  readonly isPending: boolean;
  readonly replyIntentUrl: string;
  readonly onCopy: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} disabled={p.isPending} type="submit">
        {p.isPending ? "Logging…" : "Log Human Reply"}
      </Button>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onCopy}>
        Copy Reply
      </Button>
      <a
        className={BTN_PORCELAIN_SECONDARY}
        href={p.replyIntentUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Open Reply in X
      </a>
    </div>
  );
}

function useWhyComposerDraft(p: WhyReplyComposerProps) {
  const [replyBody, setReplyBody] = useState("");
  const [frictionConfirmed, setFrictionConfirmed] = useState(false);
  const resetBody = useCallback(() => {
    setReplyBody("");
    setFrictionConfirmed(false);
  }, []);
  const { isPending, handleSubmit } = useWhyReplySubmit(p, replyBody, frictionConfirmed, resetBody);
  const onMutualChange = useCallback(
    (c: boolean | "indeterminate") => {
      p.onReplyIsMutualChange(c === true);
    },
    [p],
  );
  const onFrictionChange = useCallback((c: boolean | "indeterminate") => {
    setFrictionConfirmed(c === true);
  }, []);
  const onInsertQuestion = useCallback((q: string) => {
    setReplyBody((prev) => (prev.trim().length === 0 ? q : `${prev.trim()} ${q}`));
  }, []);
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
  return {
    replyBody,
    setReplyBody,
    frictionConfirmed,
    isPending,
    handleSubmit,
    onMutualChange,
    onFrictionChange,
    onInsertQuestion,
    onCopy,
  };
}

export function WhyReplyComposer(p: WhyReplyComposerProps) {
  const d = useWhyComposerDraft(p);
  const replyIntentUrl = useMemo(
    () => buildClientReplyIntentUrl(d.replyBody, p.replyXPostId),
    [d.replyBody, p.replyXPostId],
  );
  return (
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
        isPending={d.isPending}
        onCopy={d.onCopy}
        replyIntentUrl={replyIntentUrl}
      />
      <FormStatusLine
        errorMessage={p.errorMessage}
        idleMessage="Strict HITL: Zero auto-reply buttons. Copy or open x.com/intent to post manually."
        savedMessage={p.savedMessage}
      />
    </form>
  );
}
