import { Link } from "@tanstack/react-router";
import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/react/meter";
import {
  REPLY_CAP_HARD_LIMIT,
  type ReplyCapEvaluation,
  type ReplyPaceEvaluation,
  evaluateReplyCap,
} from "@x-guru/core";
import { BTN_SECONDARY, ENAMEL_CARD, SKELETON_ENAMEL } from "../../components/ui";
import type { LiveSnapshotDto, LogQuickReplyPayload, TodayReplyPaceDto } from "../../lib";
import { QuickOfflineReplyLog } from "./today-reply-quick-log";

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
