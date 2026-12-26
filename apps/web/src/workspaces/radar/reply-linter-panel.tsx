import {
  type AiSlopDetectionResult,
  OPEN_DOOR_QUESTIONS,
  type ReplyCapStatus,
  type ReplyLintResult,
  type ReplyPaceEvaluation,
  detectAiSlop,
  lintReply,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback, useMemo } from "react";
import { BTN_PORCELAIN_SECONDARY, CheckboxField } from "../../components/ui";

export function checkHumanReplyQuality(body: string, parentPostText?: string) {
  const lint = lintReply(body);
  const slop = detectAiSlop(body, { parentPostText });
  return { lint, slop, clean: lint.passed && !slop.isSlop };
}

export interface ReplyLinterPanelProps {
  readonly text: string;
  readonly parentPostText?: string;
  readonly capStatus: ReplyCapStatus;
  readonly dailyReplyCount: number;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly frictionConfirmed: boolean;
  readonly onFrictionChange: (checked: CheckedState) => void;
  readonly onInsertQuestion: (question: string) => void;
}

function QuestionChip({
  question,
  onInsert,
}: {
  readonly question: string;
  readonly onInsert: (q: string) => void;
}) {
  const handleClick = useCallback(() => {
    onInsert(question);
  }, [onInsert, question]);
  return (
    <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleClick}>
      {question}
    </Button>
  );
}

function LintFindingsList({
  lint,
  slop,
}: {
  readonly lint: ReplyLintResult;
  readonly slop: AiSlopDetectionResult | null;
}) {
  return (
    <ul className="space-y-1">
      {lint.findings.map((finding) => (
        <li key={finding.code}>
          <span className="font-bold">{finding.message}</span> <span>{finding.suggestion}</span>
        </li>
      ))}
      {slop?.findings.map((finding) => (
        <li key={`${finding.code}-${finding.match}`}>
          <span className="font-bold">{finding.message}</span>
        </li>
      ))}
    </ul>
  );
}

function LintFeedbackBox({
  trimmed,
  lint,
  slop,
}: {
  readonly trimmed: string;
  readonly lint: ReplyLintResult;
  readonly slop: AiSlopDetectionResult | null;
}) {
  if (trimmed.length === 0) {
    return (
      <p className="text-[12px] text-[#475569]">
        Write a reply that could live alone. Receptionist replies (&ldquo;Thanks!&rdquo;) and
        generic slop (&ldquo;great post, bro&rdquo;) are flagged automatically.
      </p>
    );
  }
  const clean = lint.passed && slop?.isSlop !== true;
  return (
    <div
      className={`rounded-[6px] border p-3 text-[12px] ${
        clean
          ? "border-[#22b14c] bg-[#f0fdf4] text-[#14532d]"
          : "border-[#e21d2d] bg-[#fef2f2] text-[#7f1d1d]"
      }`}
      data-testid="reply-lint-feedback"
    >
      {clean ? (
        <p className="font-semibold">
          Human &amp; open-door check passed
          {lint.detectedScaffold === null
            ? "."
            : ` · Detected scaffold: ${lint.detectedScaffold.replaceAll("_", " ")}.`}
        </p>
      ) : (
        <LintFindingsList lint={lint} slop={slop} />
      )}
    </div>
  );
}

export function ReplyLinterPanel(p: ReplyLinterPanelProps) {
  const trimmed = p.text.trim();
  const lint = useMemo(() => lintReply(trimmed), [trimmed]);
  const slop = useMemo(
    () =>
      trimmed.length === 0 ? null : detectAiSlop(trimmed, { parentPostText: p.parentPostText }),
    [p.parentPostText, trimmed],
  );

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
          Open-door questions:
        </span>
        {OPEN_DOOR_QUESTIONS.map((question) => (
          <QuestionChip key={question} onInsert={p.onInsertQuestion} question={question} />
        ))}
      </div>
      <LintFeedbackBox lint={lint} slop={slop} trimmed={trimmed} />
      {p.pace !== undefined && p.pace.status !== "ok" ? (
        <output
          className="block rounded-[6px] border border-[#b45309] bg-[#fffbeb] px-3 py-2 text-[12px] font-medium text-[#92400e]"
          data-testid="reply-pace-warning"
        >
          {p.pace.message}
        </output>
      ) : null}
      {p.capStatus === "friction" ? (
        <CheckboxField
          checked={p.frictionConfirmed}
          className="flex items-start gap-2.5 rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3"
          description={`You have logged ${String(p.dailyReplyCount)}/80 replies today. Staying under 80/day prevents X's anti-spam shadowban.`}
          label="I understand I am past the 80/day cap and still want to log this human reply"
          onCheckedChange={p.onFrictionChange}
        />
      ) : null}
    </div>
  );
}
