import type { MutualCircleEvaluation, ReplyCapStatus, ReplyPaceEvaluation } from "@x-guru/core";
import { useCallback, useMemo, useState } from "react";
import { PORCELAIN_CARD } from "../../components/ui";
import {
  type AudienceCrmContactDto,
  type LiveAuditionItemDto,
  type RadarPostDto,
  type ReplyLogEntryDto,
  buildSyncTriageAgentPrompt,
  useAskAgent,
} from "../../lib";
import { CriticTriageCard } from "./critic-triage-card";
import { CrmAndTargetsPanel } from "./crm-and-targets-panel";
import {
  type ActiveReplyTarget,
  EMPTY_TARGET,
  ReplySprintHeader,
  buildRankedInbox,
} from "./why-inbox-helpers";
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
  readonly mutualCircle?: MutualCircleEvaluation;
  readonly triageItems: readonly ReplyLogEntryDto[];
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly nowMs: number;
}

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

interface WhySprintSectionProps {
  readonly p: WhyInboxTabProps;
  readonly s: ReturnType<typeof useWhyInboxState>;
  readonly mutualHandles: ReadonlySet<string>;
  readonly rankedInbox: ReturnType<typeof buildRankedInbox>;
}

function WhyReplySprintComposerRow({
  p,
  s,
  firstAuditionPostId,
}: {
  readonly p: WhyInboxTabProps;
  readonly s: ReturnType<typeof useWhyInboxState>;
  readonly firstAuditionPostId: string | null;
}) {
  return (
    <WhyReplyComposer
      activeAuditionPostId={firstAuditionPostId}
      capStatus={p.capStatus}
      dailyReplyCount={p.dailyReplyCount}
      errorMessage={s.errorMessage}
      onErrorMessage={s.setErrorMessage}
      onReplyHandleChange={s.onHandleChange}
      onReplyIsMutualChange={s.onMutualChange}
      onReplyLogged={s.onReplyLogged}
      onSavedMessage={s.setSavedMessage}
      pace={p.pace}
      repliesToday={p.repliesToday}
      replyHandle={s.target.handle}
      replyIsMutual={s.target.isMutual}
      replyParentText={s.target.parentText}
      replyXPostId={s.target.xPostId}
      savedMessage={s.savedMessage}
    />
  );
}

function WhyReplySprintSection({ p, s, mutualHandles, rankedInbox }: WhySprintSectionProps) {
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
        mutualCircle={p.mutualCircle}
        nowMs={p.nowMs}
        onReplyToHandle={s.onReplyToTarget}
        regulars={p.regulars}
        repliesToday={p.repliesToday}
      />
    </div>
  );
}
