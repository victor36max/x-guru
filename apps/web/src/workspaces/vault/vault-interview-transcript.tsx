import type { InterviewTurn } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FormStatusLine,
  PORCELAIN_CARD,
  SparkleAgentIcon,
} from "../../components/ui";
import type { InterviewSessionDto } from "../../lib";
import { useInterviewArchiveControls } from "./vault-interview-hooks";

function TurnItem({
  turn,
  turnNumber,
  isExtracting,
  onExtract,
}: {
  readonly turn: InterviewTurn;
  readonly turnNumber: number;
  readonly isExtracting: boolean;
  readonly onExtract: (raw: string, sharpened: string | undefined) => void;
}) {
  const handleExtract = useCallback(() => {
    onExtract(turn.rawText, turn.sharpenedEnglish);
  }, [onExtract, turn.rawText, turn.sharpenedEnglish]);
  const isInterviewer = turn.role === "interviewer";
  return (
    <li
      className={
        isInterviewer
          ? "rounded-[6px] border border-[#cbd5e1] bg-[#f1f5f9] p-3.5"
          : "rounded-[6px] border border-[#93c5fd] bg-white p-3.5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.04em] text-[#475569] uppercase">
          {isInterviewer ? "Interviewer Question" : "Creator Brain-Dump"}
        </span>
        {isInterviewer ? null : (
          <Button
            aria-label={`Extract to Story Bank (turn ${String(turnNumber)})`}
            className={BTN_PORCELAIN_SECONDARY}
            disabled={isExtracting}
            onClick={handleExtract}
          >
            Extract to Story Bank
          </Button>
        )}
      </div>
      <p className="mt-1.5 max-w-[70ch] text-[14px] leading-[1.55] text-[#0f172a]">
        {turn.rawText}
      </p>
      {turn.sharpenedEnglish === undefined || turn.sharpenedEnglish.length === 0 ? null : (
        <div className="mt-2 rounded-[4px] border border-[#22b14c]/40 bg-[#ecfdf1] px-3 py-2 text-[13px] text-[#0f172a]">
          <span className="font-bold text-[#125c28]">Plain English: </span>
          {turn.sharpenedEnglish}
        </div>
      )}
    </li>
  );
}

function SessionActionBar({
  completed,
  onContinueWithAgent,
  onExtractStoriesWithAgent,
}: {
  readonly completed: boolean;
  readonly onContinueWithAgent: () => void;
  readonly onExtractStoriesWithAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {completed ? null : (
        <Button
          className={BTN_PRIMARY}
          data-testid="continue-interview-agent-btn"
          onClick={onContinueWithAgent}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Continue Interview with Agent</span>
        </Button>
      )}
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        data-testid="extract-stories-agent-btn"
        onClick={onExtractStoriesWithAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Ask Agent to Extract Stories</span>
      </Button>
    </div>
  );
}

function SessionHeader({
  session,
  starterQuestion,
  isCompleting,
  onComplete,
  onContinueWithAgent,
  onExtractStoriesWithAgent,
}: {
  readonly session: InterviewSessionDto;
  readonly starterQuestion: string | undefined;
  readonly isCompleting: boolean;
  readonly onComplete: () => void;
  readonly onContinueWithAgent: () => void;
  readonly onExtractStoriesWithAgent: () => void;
}) {
  return (
    <div className="space-y-3 border-b border-[#cbd5e1] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#0f172a]">{session.title}</h3>
          {starterQuestion === undefined ? null : (
            <p className="mt-0.5 text-[13px] font-medium text-[#1548cc]">
              Starter Q{String(session.starterQuestionIndex)}: {starterQuestion}
            </p>
          )}
        </div>
        {session.status === "completed" ? (
          <span className="rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[12px] font-bold text-[#125c28]">
            Completed
          </span>
        ) : (
          <Button className={BTN_PORCELAIN_SECONDARY} disabled={isCompleting} onClick={onComplete}>
            {isCompleting ? "Closing…" : "Mark Session Complete"}
          </Button>
        )}
      </div>
      <SessionActionBar
        completed={session.status === "completed"}
        onContinueWithAgent={onContinueWithAgent}
        onExtractStoriesWithAgent={onExtractStoriesWithAgent}
      />
    </div>
  );
}

function EmptyTranscriptCard() {
  return (
    <section className={`${PORCELAIN_CARD} p-5`} data-testid="interview-transcript-archive">
      <h3 className="text-[15px] font-bold text-[#0f172a]">
        Saved Interviews &amp; Transcript Archive
      </h3>
      <p className="mt-2 max-w-[68ch] text-[14px] leading-[1.55] text-[#475569]">
        Click <strong>Start Interview with Agent</strong> on the left to launch a
        1-question-at-a-time Ch 6 Life Interview. Every question, rough or bilingual answer, and
        extracted story syncs here automatically.
      </p>
    </section>
  );
}

function InterviewTurnsBody({
  turns,
  isExtracting,
  onExtractTurn,
}: {
  readonly turns: InterviewSessionDto["turnsJson"];
  readonly isExtracting: boolean;
  readonly onExtractTurn: (raw: string, sharpened: string | undefined) => void;
}) {
  if (turns.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
        No turns logged yet. Click <strong>Continue Interview with Agent</strong> above to answer
        the first question in Ask Agent.
      </p>
    );
  }
  return (
    <ul className="space-y-2.5" data-testid="interview-turns-list">
      {turns.map((turn, idx) => (
        <TurnItem
          key={turn.id}
          isExtracting={isExtracting}
          onExtract={onExtractTurn}
          turn={turn}
          turnNumber={idx + 1}
        />
      ))}
    </ul>
  );
}

export function ActiveInterviewSessionPanel({
  session,
  starterQuestions,
}: {
  readonly session: InterviewSessionDto | undefined;
  readonly starterQuestions: readonly string[];
}) {
  const c = useInterviewArchiveControls(session);
  if (session === undefined) return <EmptyTranscriptCard />;
  const starterQuestion =
    session.starterQuestionIndex === null
      ? undefined
      : starterQuestions[session.starterQuestionIndex - 1];

  return (
    <section
      className={`${PORCELAIN_CARD} flex flex-col`}
      data-testid="interview-transcript-archive"
    >
      <SessionHeader
        isCompleting={c.isCompleting}
        onComplete={c.onComplete}
        onContinueWithAgent={c.onContinueWithAgent}
        onExtractStoriesWithAgent={c.onExtractStoriesWithAgent}
        session={session}
        starterQuestion={starterQuestion}
      />
      <div className="space-y-4 p-5">
        <InterviewTurnsBody
          isExtracting={c.isExtracting}
          onExtractTurn={c.onExtractTurn}
          turns={session.turnsJson}
        />
        <FormStatusLine
          errorMessage={c.errorMessage}
          idleMessage="Live-updating archive: turns logged by Ask Agent appear here automatically."
          savedMessage={c.statusMessage}
        />
      </div>
    </section>
  );
}
