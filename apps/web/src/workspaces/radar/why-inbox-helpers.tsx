import { type ScoredReplyCandidate, rankReplyTargets } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { BTN_PRIMARY, SparkleAgentIcon } from "../../components/ui";
import { type LiveAuditionItemDto, formatCountdownMs } from "../../lib";
import type { IncomingCommentItem } from "./why-xapi-sync-bar";

export interface ActiveReplyTarget {
  readonly handle: string;
  readonly parentText: string;
  readonly xPostId: string | null;
  readonly isMutual: boolean;
}

export const EMPTY_TARGET: ActiveReplyTarget = {
  handle: "",
  parentText: "",
  xPostId: null,
  isMutual: false,
};

export function buildRankedInbox(
  incomingItems: readonly IncomingCommentItem[],
  mutualHandles: ReadonlySet<string>,
  hasActiveAudition: boolean,
) {
  const ranked = rankReplyTargets(
    incomingItems.map((item) => ({
      id: item.id,
      handle: item.handle,
      isMutual: item.isMutual || mutualHandles.has(item.handle.toLowerCase()),
      isWithinAuditionWindow: hasActiveAudition,
      askedQuestion: item.askedQuestion,
      ageMinutes: item.ageMinutes,
    })),
  );
  const byId = new Map(incomingItems.map((item) => [item.id, item]));
  return ranked
    .map((scored) => {
      const item = byId.get(scored.id);
      return item === undefined ? null : { item, scored };
    })
    .filter(
      (pair): pair is { item: IncomingCommentItem; scored: ScoredReplyCandidate } => pair !== null,
    );
}

export function ReplySprintHeader({
  firstAudition,
  nowMs,
  onSyncAndTriageWithAgent,
}: {
  readonly firstAudition: LiveAuditionItemDto | undefined;
  readonly nowMs: number;
  readonly onSyncAndTriageWithAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] pb-3">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          &ldquo;Why?&rdquo; Engagement &amp; 2-Hour Reply Sprint (Ch 15)
        </h2>
        <p className="text-[12px] text-[#475569]">
          Answer everyone in the first 2 hours with a short question. Mutual replies carry 4x weight
          (20 vs 5).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {firstAudition === undefined ? null : (
          <span className="tnum rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2.5 py-1 text-[11px] font-bold text-[#1548cc]">
            {formatCountdownMs(Math.max(0, Date.parse(firstAudition.auditionEndsAt) - nowMs))} left
            in 2h window
          </span>
        )}
        <Button
          className={BTN_PRIMARY}
          data-testid="why-sync-triage-agent-btn"
          onClick={onSyncAndTriageWithAgent}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Sync &amp; Triage Replies with Agent</span>
        </Button>
      </div>
    </div>
  );
}
