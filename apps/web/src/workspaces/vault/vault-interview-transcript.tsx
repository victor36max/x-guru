import type { InterviewTurn } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
  SelectField,
} from "../../components/ui";
import type { BilingualCleanResponseDto, InterviewSessionDto } from "../../lib";
import { TURN_ROLE_OPTIONS, useInterviewTurnControls } from "./vault-interview-hooks";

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

function BilingualDiffBox({ preview }: { readonly preview: BilingualCleanResponseDto }) {
  return (
    <div
      className="rounded-[6px] border border-[#22b14c] bg-[#ecfdf1] p-3.5 text-[13px] text-[#0f172a]"
      data-testid="bilingual-clean-preview"
    >
      <p className="font-bold text-[#125c28]">
        Plain Human English Preview ({String(preview.changesCount)} edits · offline deterministic)
      </p>
      <p className="mt-1.5 leading-[1.55]">{preview.cleanedText}</p>
      <div className="mt-2 flex flex-wrap gap-1 text-[12px]">
        {preview.wordDiff.map((seg, idx) => (
          <span
            key={`${seg.kind}-${String(idx)}`}
            className={
              seg.kind === "removed"
                ? "rounded-[3px] bg-[#fcc2c7] px-1 text-[#b31623] line-through"
                : seg.kind === "added"
                  ? "rounded-[3px] bg-[#bbf7d0] px-1 font-semibold text-[#125c28]"
                  : "text-[#0f172a]"
            }
          >
            {seg.text}
          </span>
        ))}
      </div>
    </div>
  );
}

function SessionHeader({
  session,
  starterQuestion,
  isCompleting,
  onComplete,
}: {
  readonly session: InterviewSessionDto;
  readonly starterQuestion: string | undefined;
  readonly isCompleting: boolean;
  readonly onComplete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] px-5 py-4">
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
  );
}

function TurnComposerForm({ c }: { readonly c: ReturnType<typeof useInterviewTurnControls> }) {
  return (
    <form className="space-y-3 border-t border-[#cbd5e1] pt-4" onSubmit={c.onSubmitTurn}>
      <SelectField
        items={TURN_ROLE_OPTIONS}
        label="Turn Speaker"
        onValueChange={c.onRoleChange}
        value={c.role}
      />
      <Field className="space-y-1.5" name="interviewTurnText">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Rough / Bilingual Answer or Follow-Up Question
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={c.setRawText}
          placeholder="Write the ugly true answer—exact prices, years, mistakes, or mixed-language notes…"
          rows={3}
          value={c.rawText}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Zero voice input: rough text or bilingual brain-dumps sharpen cleanly offline.
        </FieldDescription>
      </Field>
      {c.cleanPreview === null ? null : <BilingualDiffBox preview={c.cleanPreview} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button className={BTN_PORCELAIN_SECONDARY} disabled={c.isCleaning} onClick={c.onSharpen}>
            {c.isCleaning ? "Sharpening…" : "Sharpen to Plain English"}
          </Button>
          <Button className={BTN_PRIMARY} disabled={c.isSavingTurn} type="submit">
            {c.isSavingTurn ? "Saving…" : "Append Turn"}
          </Button>
        </div>
        <FormStatusLine
          errorMessage={c.errorMessage}
          idleMessage="Every creator turn can be extracted to Story Bank."
          savedMessage={c.statusMessage}
        />
      </div>
    </form>
  );
}

function EmptyTranscriptCard() {
  return (
    <section className={`${PORCELAIN_CARD} p-5`}>
      <h3 className="text-[15px] font-bold text-[#0f172a]">1-Question-at-a-Time Transcript</h3>
      <p className="mt-2 max-w-[68ch] text-[14px] leading-[1.55] text-[#475569]">
        Start an interview session on the left using any of the 10 Ch 6 starter questions. Drop
        rough notes or bilingual answers—no voice recording needed—then extract concrete moments
        directly into your Personal Story Bank.
      </p>
    </section>
  );
}

export function ActiveInterviewSessionPanel({
  session,
  starterQuestions,
}: {
  readonly session: InterviewSessionDto | undefined;
  readonly starterQuestions: readonly string[];
}) {
  const c = useInterviewTurnControls(session);
  if (session === undefined) {
    return <EmptyTranscriptCard />;
  }
  const starterQuestion =
    session.starterQuestionIndex === null
      ? undefined
      : starterQuestions[session.starterQuestionIndex - 1];

  return (
    <section className={`${PORCELAIN_CARD} flex flex-col`}>
      <SessionHeader
        isCompleting={c.isCompleting}
        onComplete={c.onComplete}
        session={session}
        starterQuestion={starterQuestion}
      />
      <div className="space-y-4 p-5">
        {session.turnsJson.length === 0 ? (
          <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-4 text-[13px] text-[#475569]">
            No turns logged yet. Answer the starter question in plain rough text, then append.
          </p>
        ) : (
          <ul className="space-y-2.5" data-testid="interview-turns-list">
            {session.turnsJson.map((turn, idx) => (
              <TurnItem
                key={turn.id}
                isExtracting={c.isExtracting}
                onExtract={c.onExtractTurn}
                turn={turn}
                turnNumber={idx + 1}
              />
            ))}
          </ul>
        )}
        <TurnComposerForm c={c} />
      </div>
    </section>
  );
}
