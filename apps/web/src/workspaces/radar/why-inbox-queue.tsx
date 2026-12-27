import type { ScoredReplyCandidate } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../components/ui";
import { promoteReplyToStudio } from "../../lib";
import type { IncomingCommentItem } from "./why-xapi-sync-bar";

function IncomingCommentMeta({
  item,
  scored,
}: {
  readonly item: IncomingCommentItem;
  readonly scored: ScoredReplyCandidate;
}) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] font-bold text-[#0f172a]">@{item.handle}</span>
        {scored.isMutual ? (
          <span
            className="rounded-full border border-[#1e5bff] bg-[#1e5bff] px-2 py-0.5 text-[10px] font-bold text-white"
            data-testid="mutual-priority-badge"
          >
            4x Mutual Priority (20 vs 5)
          </span>
        ) : (
          <span className="rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
            Standard (5)
          </span>
        )}
        <span className="tnum text-[11px] font-semibold text-[#475569]">
          Score {String(scored.priorityScore)}
        </span>
      </div>
      <p className="text-[13px] text-[#0f172a]">{item.text}</p>
    </div>
  );
}

function IncomingCommentRow({
  item,
  scored,
  onReply,
}: {
  readonly item: IncomingCommentItem;
  readonly scored: ScoredReplyCandidate;
  readonly onReply: (item: IncomingCommentItem) => void;
}) {
  const isMutual = scored.isMutual;
  const handleSelect = useCallback(() => {
    onReply({ ...item, isMutual });
  }, [isMutual, item, onReply]);
  const handleTurnIntoPost = useCallback(() => {
    promoteReplyToStudio(item.text, `Inspired by @${item.handle}`);
  }, [item.handle, item.text]);

  return (
    <li
      className={`flex flex-wrap items-start justify-between gap-2 rounded-[6px] border p-3 ${
        isMutual ? "border-[#1e5bff] bg-[#eff6ff]" : "border-[#cbd5e1] bg-white"
      }`}
    >
      <IncomingCommentMeta item={item} scored={scored} />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleSelect}>
          Answer with &ldquo;Why?&rdquo;
        </Button>
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          data-testid={`inbox-turn-into-post-${item.id}`}
          onClick={handleTurnIntoPost}
        >
          Turn Into Post
        </Button>
      </div>
    </li>
  );
}

function IncomingCommentFields(p: {
  readonly pasteHandle: string;
  readonly pasteComment: string;
  readonly pasteMutual: boolean;
  readonly onHandleChange: (v: string) => void;
  readonly onCommentChange: (v: string) => void;
  readonly onMutualChange: (c: CheckedState) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Commenter @Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onHandleChange}
            placeholder="@reader_name"
            value={p.pasteHandle}
          />
        </Field>
        <Field className="space-y-1 sm:col-span-2">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Their Comment</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onCommentChange}
            placeholder='e.g. "Nice chart, we tried this at our startup last quarter."'
            value={p.pasteComment}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CheckboxField
          checked={p.pasteMutual}
          className="flex items-center gap-2"
          label="Mutual follower (4x priority — weight 20 vs 5)"
          onCheckedChange={p.onMutualChange}
        />
        <Button className={BTN_PORCELAIN_SECONDARY} type="submit">
          Add to Priority Queue
        </Button>
      </div>
    </>
  );
}

interface IncomingCommentFormProps {
  readonly mutualHandles: ReadonlySet<string>;
  readonly onAddComment: (item: IncomingCommentItem) => void;
  readonly onError: (message: string | null) => void;
}

function buildIncomingItem(
  handle: string,
  text: string,
  pasteMutual: boolean,
  mutualHandles: ReadonlySet<string>,
): IncomingCommentItem {
  return {
    id: `${handle}-${String(Date.now())}`,
    handle,
    text,
    isMutual: pasteMutual || mutualHandles.has(handle.toLowerCase()),
    askedQuestion: text.includes("?"),
    xPostId: null,
    ageMinutes: 5,
  };
}

function IncomingCommentForm({ mutualHandles, onAddComment, onError }: IncomingCommentFormProps) {
  const [pasteHandle, setPasteHandle] = useState("");
  const [pasteComment, setPasteComment] = useState("");
  const [pasteMutual, setPasteMutual] = useState(false);

  const handleMutualChange = useCallback((c: CheckedState) => {
    setPasteMutual(c === true);
  }, []);
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const handle = pasteHandle.trim().replace(/^@+/u, "");
      const text = pasteComment.trim();
      if (handle.length === 0 || text.length === 0) {
        onError("Enter both the commenter's @handle and their comment text.");
        return;
      }
      onError(null);
      onAddComment(buildIncomingItem(handle, text, pasteMutual, mutualHandles));
      setPasteHandle("");
      setPasteComment("");
      setPasteMutual(false);
    },
    [mutualHandles, onAddComment, onError, pasteComment, pasteHandle, pasteMutual],
  );

  return (
    <form
      className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-3"
      onSubmit={handleSubmit}
    >
      <p className="text-[12px] font-bold text-[#0f172a]">
        Queue Incoming Comment (Offline / Manual Sprint Inbox)
      </p>
      <IncomingCommentFields
        onCommentChange={setPasteComment}
        onHandleChange={setPasteHandle}
        onMutualChange={handleMutualChange}
        pasteComment={pasteComment}
        pasteHandle={pasteHandle}
        pasteMutual={pasteMutual}
      />
    </form>
  );
}

export function IncomingCommentQueue({
  rankedInbox,
  mutualHandles,
  onAddComment,
  onSelectComment,
  onError,
}: {
  readonly rankedInbox: readonly {
    readonly item: IncomingCommentItem;
    readonly scored: ScoredReplyCandidate;
  }[];
  readonly mutualHandles: ReadonlySet<string>;
  readonly onAddComment: (item: IncomingCommentItem) => void;
  readonly onSelectComment: (item: IncomingCommentItem) => void;
  readonly onError: (message: string | null) => void;
}) {
  return (
    <>
      <IncomingCommentForm
        mutualHandles={mutualHandles}
        onAddComment={onAddComment}
        onError={onError}
      />
      {rankedInbox.length === 0 ? (
        <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px] text-[#475569]">
          Sprint queue is clear. Paste incoming comments above or pick a Daily 5-Reply target on the
          right to draft a human reply.
        </p>
      ) : (
        <ul className="space-y-2" data-testid="reply-sprint-queue">
          {rankedInbox.map(({ item, scored }) => (
            <IncomingCommentRow
              key={item.id}
              item={item}
              onReply={onSelectComment}
              scored={scored}
            />
          ))}
        </ul>
      )}
    </>
  );
}
