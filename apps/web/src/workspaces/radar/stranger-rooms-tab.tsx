import { REPLY_SCAFFOLDS, type ReplyCapStatus, type ReplyPaceEvaluation } from "@x-guru/core";
import { useMemo } from "react";
import { PORCELAIN_CARD } from "../../components/ui";
import {
  type AccountProfileDto,
  type AudienceCrmContactDto,
  type ReplyLogEntryDto,
  type TopicPillarDto,
  buildClientFollowIntentUrl,
  buildClientReplyIntentUrl,
  buildClientSearchIntentUrl,
  extractXPostIdFromUrl,
  isSentHumanReply,
} from "../../lib";
import { DailyTargetsCard } from "./daily-targets-card";
import { LetsConnectCard } from "./lets-connect-card";
import { useStrangerRoomFlow } from "./stranger-flow-hook";
import {
  StrangerStepFourSection,
  StrangerStepOneTwoCard,
  StrangerStepProgressBar,
  StrangerStepThreeCard,
} from "./stranger-room-steps";

export interface StrangerRoomsTabProps {
  readonly profile: AccountProfileDto | undefined;
  readonly topics: readonly TopicPillarDto[];
  readonly replies: readonly ReplyLogEntryDto[];
  readonly dailyTargets: readonly AudienceCrmContactDto[];
  readonly isWhyTabVisible: boolean;
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
}

function StrangerFlowHeader({ strangerCount }: { readonly strangerCount: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] pb-3">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">Stranger-Room 4-Step Flow (Ch 5)</h2>
        <p className="text-[12px] text-[#475569]">
          Read -&gt; Follow First -&gt; 1 Specific Question. Stay under 80/day and read to the end.
        </p>
      </div>
      <span className="tnum rounded-full border border-[#cbd5e1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0f172a]">
        {String(strangerCount)} rooms visited today
      </span>
    </div>
  );
}

function useStrangerIntentUrls(s: ReturnType<typeof useStrangerRoomFlow>) {
  const cleanHandle = s.flow.targetHandle.trim().replace(/^@+/u, "");
  const searchIntroUrl = useMemo(
    () => buildClientSearchIntentUrl('"let\'s connect" OR "what are you building"'),
    [],
  );
  const followIntentUrl = useMemo(
    () => buildClientFollowIntentUrl(cleanHandle.length > 0 ? cleanHandle : "x"),
    [cleanHandle],
  );
  const replyIntentUrl = useMemo(
    () => buildClientReplyIntentUrl(s.flow.replyBody, extractXPostIdFromUrl(s.flow.threadUrl)),
    [s.flow.replyBody, s.flow.threadUrl],
  );
  return { cleanHandle, searchIntroUrl, followIntentUrl, replyIntentUrl };
}

interface StrangerFlowCardProps {
  readonly strangerCount: number;
  readonly p: StrangerRoomsTabProps;
  readonly s: ReturnType<typeof useStrangerRoomFlow>;
}

function StrangerEarlySteps({
  s,
  urls,
  step4Unlocked,
}: {
  readonly s: ReturnType<typeof useStrangerRoomFlow>;
  readonly urls: ReturnType<typeof useStrangerIntentUrls>;
  readonly step4Unlocked: boolean;
}) {
  return (
    <>
      <StrangerStepProgressBar
        didFollowFirst={s.flow.didFollowFirst}
        didReadFullPost={s.flow.didReadFullPost}
        hasReplyReady={step4Unlocked && s.flow.replyBody.trim().length > 0}
        hasThreadUrl={s.flow.threadUrl.trim().length > 0}
      />
      <StrangerStepOneTwoCard
        didReadFullPost={s.flow.didReadFullPost}
        onDidReadChange={s.onDidReadChange}
        onReadSummaryChange={s.onReadSummaryChange}
        onTargetHandleChange={s.onTargetHandleChange}
        onThreadUrlChange={s.onThreadUrlChange}
        readSummary={s.flow.readSummary}
        searchIntroUrl={urls.searchIntroUrl}
        targetHandle={s.flow.targetHandle}
        threadUrl={s.flow.threadUrl}
      />
      <StrangerStepThreeCard
        cleanHandle={urls.cleanHandle}
        didFollowFirst={s.flow.didFollowFirst}
        followIntentUrl={urls.followIntentUrl}
        onDidFollowChange={s.onDidFollowChange}
      />
    </>
  );
}

function StrangerFlowCard({ strangerCount, p, s }: StrangerFlowCardProps) {
  const urls = useStrangerIntentUrls(s);
  const step4Unlocked = s.flow.didReadFullPost && s.flow.didFollowFirst;
  const activeScaffoldMeta = useMemo(
    () => REPLY_SCAFFOLDS.find((item) => item.id === s.flow.selectedScaffold) ?? REPLY_SCAFFOLDS[2],
    [s.flow.selectedScaffold],
  );
  return (
    <form
      className={`${PORCELAIN_CARD} space-y-4 p-5`}
      data-testid="stranger-room-flow"
      onSubmit={s.handleSubmit}
    >
      <StrangerFlowHeader strangerCount={strangerCount} />
      <StrangerEarlySteps s={s} step4Unlocked={step4Unlocked} urls={urls} />
      <StrangerStepFourSection
        activeScaffoldMeta={activeScaffoldMeta}
        capStatus={p.capStatus}
        dailyReplyCount={p.dailyReplyCount}
        errorMessage={s.errorMessage}
        frictionConfirmed={s.flow.frictionConfirmed}
        isMutual={s.flow.isMutual}
        isPending={s.isPending}
        onCopyReply={s.onCopyReply}
        onFrictionChange={s.onFrictionChange}
        onInsertQuestion={s.onInsertQuestion}
        onInsertWhatBuilding={s.onInsertWhatBuilding}
        onMutualChange={s.onMutualChange}
        onReplyBodyChange={s.onReplyBodyChange}
        onSelectScaffold={s.onSelectScaffold}
        pace={p.pace}
        readSummary={s.flow.readSummary}
        replyBody={s.flow.replyBody}
        replyIntentUrl={urls.replyIntentUrl}
        savedMessage={s.savedMessage}
        selectedScaffold={s.flow.selectedScaffold}
        step4Unlocked={step4Unlocked}
      />
    </form>
  );
}

export function StrangerRoomsTab(p: StrangerRoomsTabProps) {
  const state = useStrangerRoomFlow(p.capStatus);
  const strangerCount = useMemo(
    () => p.replies.filter((e) => e.isStrangerRoom).length,
    [p.replies],
  );
  const repliedHandleSet = useMemo(() => {
    const handles = new Set<string>();
    for (const reply of p.replies) {
      if (isSentHumanReply(reply)) {
        handles.add(reply.targetHandle.toLowerCase());
      }
    }
    return handles;
  }, [p.replies]);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <StrangerFlowCard p={p} s={state} strangerCount={strangerCount} />
      <div className="space-y-5">
        <DailyTargetsCard
          dailyTargets={p.dailyTargets}
          onReplyToHandle={state.onLoadDailyTarget}
          progressTestId={
            p.isWhyTabVisible ? "rooms-daily-targets-progress" : "daily-targets-progress"
          }
          repliedHandleSet={repliedHandleSet}
          showQuickAdd
          testId={p.isWhyTabVisible ? "rooms-daily-5-targets-card" : "daily-5-targets-card"}
        />
        <LetsConnectCard
          onLoadResponderIntoFlow={state.onLoadResponder}
          profile={p.profile}
          topics={p.topics}
        />
      </div>
    </div>
  );
}
