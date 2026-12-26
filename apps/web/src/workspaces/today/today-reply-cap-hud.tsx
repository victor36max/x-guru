import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/react/meter";
import {
  REPLY_CAP_HARD_LIMIT,
  type ReplyCapEvaluation,
  type ReplyPaceEvaluation,
  evaluateReplyCap,
} from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ChevronDownIcon,
  ENAMEL_CARD,
  PORCELAIN_INPUT,
  SKELETON_ENAMEL,
} from "../../components/ui";
import type { LiveSnapshotDto, LogQuickReplyPayload, TodayReplyPaceDto } from "../../lib";

const CAP_BADGE_CLASSES = {
  friction:
    "rounded-full border border-[#e21d2d] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#fcc2c7]",
  amber:
    "rounded-full border border-[#ffc20e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#fde07a]",
  ok: "rounded-full border border-[#22b14c]/60 bg-[#080e24] px-2.5 py-0.5 text-[11px] font-semibold text-[#7ede99]",
} as const;

const CAP_INDICATOR_CLASSES = {
  friction: "h-full rounded-full bg-[#e21d2d] transition-[width] duration-200",
  amber: "h-full rounded-full bg-[#ffc20e] transition-[width] duration-200",
  ok: "h-full rounded-full bg-[#22b14c] transition-[width] duration-200",
} as const;

const PACE_LABELS = {
  burst: { label: "Burst pace — slow down", cls: "text-[#fcc2c7]" },
  too_fast: { label: "Too fast — read to the end", cls: "text-[#fde07a]" },
  ok: { label: "Human & steady", cls: "text-[#7ede99]" },
} as const;

const DEFAULT_PACE: ReplyPaceEvaluation = {
  status: "ok",
  secondsSinceLastReply: null,
  repliesInWindow: 0,
  cooldownMs: 0,
  message: "Reading pace is clear.",
};

interface QuickReplyFormBodyProps {
  readonly handle: string;
  readonly onHandleChange: (v: string) => void;
  readonly replyBody: string;
  readonly onReplyBodyChange: (v: string) => void;
  readonly displayedError: string | null;
  readonly isPending: boolean;
  readonly onSubmit: (e: SyntheticEvent<HTMLFormElement>) => void;
}

function QuickReplyFormBody(p: QuickReplyFormBodyProps) {
  return (
    <form className="space-y-2.5" onSubmit={p.onSubmit}>
      <Field>
        <FieldLabel className="mb-1 block text-[11px] font-semibold text-[#94a3b8]">
          Target @handle
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          disabled={p.isPending}
          onValueChange={p.onHandleChange}
          placeholder="@builder"
          value={p.handle}
        />
      </Field>
      <Field invalid={p.displayedError !== null}>
        <FieldLabel className="mb-1 block text-[11px] font-semibold text-[#94a3b8]">
          Reply text (logged locally)
        </FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          disabled={p.isPending}
          onValueChange={p.onReplyBodyChange}
          placeholder="What are you building this week?"
          value={p.replyBody}
        />
        {p.displayedError === null ? null : (
          <FieldError className="mt-1 text-[12px] font-semibold text-[#fcc2c7]" match>
            {p.displayedError}
          </FieldError>
        )}
      </Field>
      <Button className={BTN_PRIMARY} disabled={p.isPending} type="submit">
        Log Reply
      </Button>
    </form>
  );
}

interface QuickOfflineReplyLogProps {
  readonly isFriction: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onLogReply: (payload: LogQuickReplyPayload) => void;
}

function QuickOfflineReplyLog(p: QuickOfflineReplyLogProps) {
  const [handle, setHandle] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const cleanHandle = handle.trim().replace(/^@+/u, "");
      const cleanBody = replyBody.trim();
      if (cleanHandle.length === 0 || cleanBody.length === 0) {
        setLocalError("Enter both a @handle and the reply you posted.");
        return;
      }
      setLocalError(null);
      p.onLogReply({ targetHandle: cleanHandle, replyBody: cleanBody });
      setHandle("");
      setReplyBody("");
    },
    [handle, p, replyBody],
  );

  return (
    <Collapsible className="mt-3 rounded-[6px] border border-[#24345e] bg-[#080e24]">
      <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-[12px] font-semibold text-[#dbe4f5] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]">
        <span>Log offline reply (+1 to cap &amp; pace)</span>
        <ChevronDownIcon className="h-3.5 w-3.5 text-[#94a3b8]" />
      </CollapsibleTrigger>
      <CollapsiblePanel className="border-t border-[#24345e] p-3">
        {p.isFriction ? (
          <p className="mb-2.5 text-[12px] font-semibold text-[#fcc2c7]" role="alert">
            Hard cap (80/80) reached. Stop replying today to avoid X&apos;s anti-spam shadowban.
          </p>
        ) : null}
        <QuickReplyFormBody
          displayedError={localError ?? p.errorMessage}
          handle={handle}
          isPending={p.isPending}
          onHandleChange={setHandle}
          onReplyBodyChange={setReplyBody}
          onSubmit={onSubmit}
          replyBody={replyBody}
        />
      </CollapsiblePanel>
    </Collapsible>
  );
}

interface ReplyCapMeterBodyProps {
  readonly count: number;
  readonly capEval: ReplyCapEvaluation;
  readonly pace: ReplyPaceEvaluation;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onLogReply: (payload: LogQuickReplyPayload) => void;
}

function ReplyCapMeterBody(p: ReplyCapMeterBodyProps) {
  const paceMeta = PACE_LABELS[p.pace.status];
  return (
    <div className="mt-3 space-y-3">
      <Meter className="space-y-1.5" max={REPLY_CAP_HARD_LIMIT} min={0} value={p.count}>
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <MeterLabel className="font-semibold text-[#dbe4f5]">Daily Reply Cap</MeterLabel>
          <MeterValue className="tnum font-bold text-[#f8fafc]">
            {String(p.count)} / {String(REPLY_CAP_HARD_LIMIT)}
          </MeterValue>
        </div>
        <MeterTrack className="h-2.5 w-full overflow-hidden rounded-full bg-[#080e24]">
          <MeterIndicator className={CAP_INDICATOR_CLASSES[p.capEval.status]} />
        </MeterTrack>
      </Meter>
      <p className="text-[12px] leading-[1.45] text-[#dbe4f5]">{p.capEval.message}</p>
      <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <span className="font-semibold text-[#94a3b8]">Reading Pace</span>
          <span className={`font-bold ${paceMeta.cls}`}>{paceMeta.label}</span>
        </div>
        <p className="tnum mt-1 text-[12px] text-[#dbe4f5]">
          {p.pace.message}{" "}
          {p.pace.repliesInWindow > 0 ? `(${String(p.pace.repliesInWindow)} in last 2m)` : ""}
        </p>
      </div>
      <QuickOfflineReplyLog
        errorMessage={p.errorMessage}
        isFriction={p.capEval.frictionRequired}
        isPending={p.isPending}
        onLogReply={p.onLogReply}
      />
      <div className="flex justify-end">
        <Link className={BTN_SECONDARY} to="/radar">
          Open Radar &amp; Rooms
        </Link>
      </div>
    </div>
  );
}

export interface ReplyCapPaceCardProps {
  readonly live: LiveSnapshotDto | undefined;
  readonly replyPace: TodayReplyPaceDto | undefined;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly onLogReply: (payload: LogQuickReplyPayload) => void;
}

export function ReplyCapPaceCard(props: ReplyCapPaceCardProps) {
  const count = props.replyPace?.cap.count ?? props.live?.dailyReplyCap.count ?? 0;
  const capEval = props.replyPace?.cap ?? evaluateReplyCap(count);
  const pace = props.replyPace?.pace ?? DEFAULT_PACE;
  const badgeText =
    capEval.status === "friction"
      ? "80/80 Brake"
      : capEval.status === "amber"
        ? "Amber >=65"
        : "Healthy";

  return (
    <section
      aria-label="Reply Cap and Pace Meter"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="reply-cap-pace-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Reply Cap &amp; Pace Meter</h2>
        <span className={CAP_BADGE_CLASSES[capEval.status]}>{badgeText}</span>
      </div>
      {props.isLoading ? (
        <div className="mt-3 space-y-2.5">
          <div className={`h-12 w-full ${SKELETON_ENAMEL}`} />
          <div className={`h-14 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <ReplyCapMeterBody
          capEval={capEval}
          count={count}
          errorMessage={props.errorMessage}
          isPending={props.isPending}
          onLogReply={props.onLogReply}
          pace={pace}
        />
      )}
    </section>
  );
}
