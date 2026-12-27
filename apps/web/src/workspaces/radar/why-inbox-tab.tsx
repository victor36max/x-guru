import {
  type ReplyCapStatus,
  type ReplyPaceEvaluation,
  type ScoredReplyCandidate,
  rankReplyTargets,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import { BTN_PRIMARY, PORCELAIN_CARD, SparkleAgentIcon } from "../../components/ui";
import {
  type AudienceCrmContactDto,
  type LiveAuditionItemDto,
  type RadarPostDto,
  type ReplyLogEntryDto,
  buildSyncTriageAgentPrompt,
  formatCountdownMs,
  useAskAgent,
} from "../../lib";
import { CriticTriageCard } from "./critic-triage-card";
import { CrmAndTargetsPanel } from "./crm-and-targets-panel";
import { IncomingCommentQueue } from "./why-inbox-queue";
import { WhyReplyComposer } from "./why-reply-composer";
import { type IncomingCommentItem, XApiRepliesSyncBar } from "./why-xapi-sync-bar";

export interface WhyInboxTabProps {
  readonly xApiEnabled: boolean;
  readonly activeAuditions: readonly LiveAuditionItemDto[];
  readonly publishedPosts: readonly RadarPostDto[];
  readonly repliesToday: readonly ReplyLogEntryDto[];
  readonly dailyTargets: readonly AudienceCrmContactDto[];
  readonly regulars: readonly AudienceCrmContactDto[];
  readonly allContacts: readonly AudienceCrmContactDto[];
  readonly triageItems: readonly ReplyLogEntryDto[];
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly nowMs: number;
}

interface ActiveReplyTarget {
  readonly handle: string;
  readonly parentText: string;
  readonly xPostId: string | null;
  readonly isMutual: boolean;
}

const EMPTY_TARGET: ActiveReplyTarget = {
  handle: "",
  parentText: "",
  xPostId: null,
  isMutual: false,
};

function useWhyTargetCallbacks(
  setTarget: React.Dispatch<React.SetStateAction<ActiveReplyTarget>>,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const onSelectComment = useCallback(
    (item: IncomingCommentItem) => {
      setTarget({
        handle: item.handle,
        parentText: item.text,
        xPostId: item.xPostId,
        isMutual: item.isMutual,
      });
      setErrorMessage(null);
    },
    [setErrorMessage, setTarget],
  );
  const onReplyToTarget = useCallback(
    (handle: string, isMutual: boolean) => {
      setTarget({ handle, parentText: "", xPostId: null, isMutual });
      setErrorMessage(null);
      setSavedMessage(`Loaded @${handle} into the Reply Sprint composer.`);
    },
    [setErrorMessage, setSavedMessage, setTarget],
  );
  const onHandleChange = useCallback(
    (handle: string) => {
      setTarget((prev) => ({ ...prev, handle }));
    },
    [setTarget],
  );
  const onMutualChange = useCallback(
    (isMutual: boolean) => {
      setTarget((prev) => ({ ...prev, isMutual }));
    },
    [setTarget],
  );
  return { onSelectComment, onReplyToTarget, onHandleChange, onMutualChange };
}

function useWhyInboxState(defaultConvId: string) {
  const [conversationId, setConversationId] = useState(defaultConvId);
  const [incomingItems, setIncomingItems] = useState<readonly IncomingCommentItem[]>([]);
  const [target, setTarget] = useState<ActiveReplyTarget>(EMPTY_TARGET);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const targetCb = useWhyTargetCallbacks(setTarget, setSavedMessage, setErrorMessage);
  const onAddComment = useCallback((item: IncomingCommentItem) => {
    setIncomingItems((prev) => [item, ...prev]);
  }, []);
  const onReplyLogged = useCallback((loggedHandle: string) => {
    setIncomingItems((prev) =>
      prev.filter((item) => item.handle.toLowerCase() !== loggedHandle.toLowerCase()),
    );
    setTarget(EMPTY_TARGET);
  }, []);
  return {
    conversationId,
    setConversationId,
    incomingItems,
    setIncomingItems,
    target,
    savedMessage,
    setSavedMessage,
    errorMessage,
    setErrorMessage,
    onAddComment,
    onReplyLogged,
    ...targetCb,
  };
}

function buildRankedInbox(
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

function ReplySprintHeader({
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

interface WhyReplySprintSectionProps {
  readonly p: WhyInboxTabProps;
  readonly s: ReturnType<typeof useWhyInboxState>;
  readonly mutualHandles: ReadonlySet<string>;
  readonly rankedInbox: ReturnType<typeof buildRankedInbox>;
}

function WhyReplySprintComposerRow(x: {
  readonly p: WhyInboxTabProps;
  readonly s: ReturnType<typeof useWhyInboxState>;
  readonly firstAuditionPostId: string | null;
}) {
  return (
    <WhyReplyComposer
      activeAuditionPostId={x.firstAuditionPostId}
      capStatus={x.p.capStatus}
      dailyReplyCount={x.p.dailyReplyCount}
      errorMessage={x.s.errorMessage}
      onErrorMessage={x.s.setErrorMessage}
      onReplyHandleChange={x.s.onHandleChange}
      onReplyIsMutualChange={x.s.onMutualChange}
      onReplyLogged={x.s.onReplyLogged}
      onSavedMessage={x.s.setSavedMessage}
      pace={x.p.pace}
      replyHandle={x.s.target.handle}
      replyIsMutual={x.s.target.isMutual}
      replyParentText={x.s.target.parentText}
      replyXPostId={x.s.target.xPostId}
      savedMessage={x.s.savedMessage}
    />
  );
}

function WhyReplySprintSection({ p, s, mutualHandles, rankedInbox }: WhyReplySprintSectionProps) {
  const { askAgent } = useAskAgent();
  const firstAudition = p.activeAuditions.at(0);
  const handleSyncAndTriage = useCallback(() => {
    askAgent(
      buildSyncTriageAgentPrompt({
        conversationId: s.conversationId || undefined,
        dailyReplyCount: p.dailyReplyCount,
        incomingCount: s.incomingItems.length,
      }),
    );
  }, [askAgent, p.dailyReplyCount, s.conversationId, s.incomingItems.length]);
  return (
    <section
      aria-label="2-hour reply sprint inbox"
      className={`${PORCELAIN_CARD} space-y-4 p-5`}
      data-testid="why-reply-sprint-card"
    >
      <ReplySprintHeader
        firstAudition={firstAudition}
        nowMs={p.nowMs}
        onSyncAndTriageWithAgent={handleSyncAndTriage}
      />
      {p.xApiEnabled ? (
        <XApiRepliesSyncBar
          conversationId={s.conversationId}
          onConversationIdChange={s.setConversationId}
          onLoadedReplies={s.setIncomingItems}
        />
      ) : null}
      <IncomingCommentQueue
        mutualHandles={mutualHandles}
        onAddComment={s.onAddComment}
        onError={s.setErrorMessage}
        onSelectComment={s.onSelectComment}
        rankedInbox={rankedInbox}
      />
      <WhyReplySprintComposerRow firstAuditionPostId={firstAudition?.postId ?? null} p={p} s={s} />
    </section>
  );
}

export function WhyInboxTab(p: WhyInboxTabProps) {
  const s = useWhyInboxState(p.publishedPosts.at(0)?.xPostId ?? "");
  const mutualHandles = useMemo(
    () => new Set(p.allContacts.filter((c) => c.isMutual).map((c) => c.handle.toLowerCase())),
    [p.allContacts],
  );
  const rankedInbox = useMemo(
    () => buildRankedInbox(s.incomingItems, mutualHandles, p.activeAuditions.length > 0),
    [mutualHandles, p.activeAuditions.length, s.incomingItems],
  );
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <WhyReplySprintSection
          mutualHandles={mutualHandles}
          p={p}
          rankedInbox={rankedInbox}
          s={s}
        />
        <CriticTriageCard publishedPosts={p.publishedPosts} triageItems={p.triageItems} />
      </div>
      <CrmAndTargetsPanel
        allContacts={p.allContacts}
        dailyTargets={p.dailyTargets}
        nowMs={p.nowMs}
        onReplyToHandle={s.onReplyToTarget}
        regulars={p.regulars}
        repliesToday={p.repliesToday}
      />
    </div>
  );
}
