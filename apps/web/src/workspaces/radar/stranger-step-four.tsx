import {
  REPLY_SCAFFOLDS,
  type ReplyCapStatus,
  type ReplyPaceEvaluation,
  type ReplyScaffold,
  type ReplyScaffoldId,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  CheckboxField,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import { ReplyLinterPanel } from "./reply-linter-panel";

function ScaffoldOptionButton({
  scaffold,
  selected,
  onSelect,
}: {
  readonly scaffold: ReplyScaffold;
  readonly selected: boolean;
  readonly onSelect: (scaffold: ReplyScaffold) => void;
}) {
  const handleClick = useCallback(() => {
    onSelect(scaffold);
  }, [onSelect, scaffold]);
  return (
    <Button
      aria-pressed={selected}
      className={`flex flex-col items-start gap-1 rounded-[6px] border p-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff] ${
        selected
          ? "border-[#1e5bff] bg-[#eff6ff] text-[#0f172a]"
          : "border-[#cbd5e1] bg-white text-[#0f172a] hover:border-[#1e5bff]"
      }`}
      onClick={handleClick}
    >
      <span className="text-[12px] font-bold">{scaffold.name}</span>
      <span className="text-[11px] leading-[1.35] text-[#475569]">{scaffold.guidance}</span>
    </Button>
  );
}

export interface StrangerStepFourProps {
  readonly step4Unlocked: boolean;
  readonly selectedScaffold: ReplyScaffoldId;
  readonly activeScaffoldMeta: ReplyScaffold | undefined;
  readonly replyBody: string;
  readonly readSummary: string;
  readonly isMutual: boolean;
  readonly capStatus: ReplyCapStatus;
  readonly dailyReplyCount: number;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly frictionConfirmed: boolean;
  readonly isPending: boolean;
  readonly replyIntentUrl: string;
  readonly errorMessage: string | null;
  readonly savedMessage: string | null;
  readonly onInsertWhatBuilding: () => void;
  readonly onSelectScaffold: (s: ReplyScaffold) => void;
  readonly onReplyBodyChange: (v: string) => void;
  readonly onMutualChange: (c: boolean | "indeterminate") => void;
  readonly onFrictionChange: (c: boolean | "indeterminate") => void;
  readonly onInsertQuestion: (q: string) => void;
  readonly onCopyReply: () => void;
}

function StepFourHeader(p: {
  readonly step4Unlocked: boolean;
  readonly selectedScaffold: ReplyScaffoldId;
  readonly activeScaffoldMeta: ReplyScaffold | undefined;
  readonly onInsertWhatBuilding: () => void;
  readonly onSelectScaffold: (s: ReplyScaffold) => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          Step 4 · Reply with 1 Specific Question (5 Standalone Scaffolds)
        </h3>
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={!p.step4Unlocked}
          onClick={p.onInsertWhatBuilding}
        >
          Insert &ldquo;What are you building?&rdquo;
        </Button>
      </div>
      {p.step4Unlocked ? null : (
        <p className="text-[12px] font-medium text-[#b45309]" data-testid="step4-locked-hint">
          Locked until you check Step 2 (Read to the end) and Step 3 (Follow first).
        </p>
      )}
      <div
        aria-label="5 standalone reply scaffolds"
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
      >
        {REPLY_SCAFFOLDS.map((scaffold) => (
          <ScaffoldOptionButton
            key={scaffold.id}
            onSelect={p.onSelectScaffold}
            scaffold={scaffold}
            selected={p.selectedScaffold === scaffold.id}
          />
        ))}
      </div>
      {p.activeScaffoldMeta === undefined ? null : (
        <p className="rounded-[4px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px] text-[#475569]">
          <span className="font-bold text-[#0f172a]">{p.activeScaffoldMeta.name} example: </span>
          &ldquo;{p.activeScaffoldMeta.example}&rdquo;
        </p>
      )}
    </>
  );
}

function StepFourComposerInputs(p: {
  readonly step4Unlocked: boolean;
  readonly replyBody: string;
  readonly isMutual: boolean;
  readonly onReplyBodyChange: (v: string) => void;
  readonly onMutualChange: (c: boolean | "indeterminate") => void;
}) {
  return (
    <>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Your Standalone Reply (Human-Written)
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} max-w-[72ch]`}
          disabled={!p.step4Unlocked}
          onValueChange={p.onReplyBodyChange}
          placeholder="Write a tiny post with a borrowed audience — specific to what they wrote..."
          rows={3}
          value={p.replyBody}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Ban &ldquo;great post, bro&rdquo; and receptionist &ldquo;Thanks!&rdquo; replies.
        </FieldDescription>
      </Field>
      <CheckboxField
        checked={p.isMutual}
        description="Mutual replies get 4x algorithmic weight (20 vs 5)."
        disabled={!p.step4Unlocked}
        label="Mutual follower (4x weight)"
        onCheckedChange={p.onMutualChange}
      />
    </>
  );
}

function StepFourActions(p: {
  readonly step4Unlocked: boolean;
  readonly isPending: boolean;
  readonly replyIntentUrl: string;
  readonly onCopyReply: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className={BTN_PRIMARY} disabled={!p.step4Unlocked || p.isPending} type="submit">
        {p.isPending ? "Logging…" : "Log Stranger-Room Reply"}
      </Button>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        disabled={!p.step4Unlocked}
        onClick={p.onCopyReply}
      >
        Copy Reply
      </Button>
      <a
        aria-disabled={!p.step4Unlocked}
        className={`${BTN_PORCELAIN_SECONDARY} ${p.step4Unlocked ? "" : "pointer-events-none opacity-45"}`}
        href={p.replyIntentUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Open Reply in X
      </a>
    </div>
  );
}

export function StrangerStepFourSection(p: StrangerStepFourProps) {
  return (
    <div
      className={`space-y-3 rounded-[6px] border p-3.5 ${
        p.step4Unlocked ? "border-[#1e5bff] bg-[#f8fafc]" : "border-[#cbd5e1] bg-[#f1f5f9]"
      }`}
      data-testid="stranger-step-4"
    >
      <StepFourHeader
        activeScaffoldMeta={p.activeScaffoldMeta}
        onInsertWhatBuilding={p.onInsertWhatBuilding}
        onSelectScaffold={p.onSelectScaffold}
        selectedScaffold={p.selectedScaffold}
        step4Unlocked={p.step4Unlocked}
      />
      <StepFourComposerInputs
        isMutual={p.isMutual}
        onMutualChange={p.onMutualChange}
        onReplyBodyChange={p.onReplyBodyChange}
        replyBody={p.replyBody}
        step4Unlocked={p.step4Unlocked}
      />
      <ReplyLinterPanel
        capStatus={p.capStatus}
        dailyReplyCount={p.dailyReplyCount}
        frictionConfirmed={p.frictionConfirmed}
        onFrictionChange={p.onFrictionChange}
        onInsertQuestion={p.onInsertQuestion}
        pace={p.pace}
        parentPostText={p.readSummary}
        text={p.replyBody}
      />
      <StepFourActions
        isPending={p.isPending}
        onCopyReply={p.onCopyReply}
        replyIntentUrl={p.replyIntentUrl}
        step4Unlocked={p.step4Unlocked}
      />
      <FormStatusLine
        errorMessage={p.errorMessage}
        idleMessage="Strict HITL: Follow & reply yourself on X, then log it here to track your 80/day cap."
        savedMessage={p.savedMessage}
      />
    </div>
  );
}
