import {
  type NumericQaExtractionResult,
  type PublishGateResult,
  validateSendability,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useMemo } from "react";
import {
  BTN_PRIMARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
} from "../../components/ui";

export interface GateChecksState {
  readonly strangerLegible: boolean;
  readonly stopForLineOne: boolean;
  readonly clearSendability: boolean;
  readonly onlyIKnowDetail: boolean;
  readonly stayAndAnswerTwoHours: boolean;
}

interface GateSendabilityProps {
  readonly who: string;
  readonly why: string;
  readonly onChangeWho: (val: string) => void;
  readonly onChangeWhy: (val: string) => void;
}

function SendabilityIssues({
  issues,
}: {
  readonly issues: readonly {
    readonly field: string;
    readonly code: string;
    readonly message: string;
  }[];
}) {
  if (issues.length === 0) {
    return null;
  }
  return (
    <ul className="space-y-1 text-[12px] font-semibold text-[#b31623]">
      {issues.map((issue) => (
        <li key={`${issue.field}-${issue.code}`}>{issue.message}</li>
      ))}
    </ul>
  );
}

export function GateSendabilitySection({
  who,
  why,
  onChangeWho,
  onChangeWhy,
}: GateSendabilityProps) {
  const sendability = useMemo(
    () => validateSendability({ recipient: who, reason: why }),
    [who, why],
  );
  const badgeCls = sendability.valid
    ? "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 text-[11px] font-bold text-[#125c28]"
    : "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2 py-0.5 text-[11px] font-bold text-[#b31623]";

  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          1. Mandatory Sendability Test (Ch 3 · Copy Link Weight 20)
        </h3>
        <span className={badgeCls}>{sendability.valid ? "Specific" : "Required"}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field className="space-y-1" name="gateSendabilityWho">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Someone will send this to…</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={onChangeWho}
            placeholder="e.g., their cofounder / her husband"
            value={who}
          />
        </Field>
        <Field className="space-y-1" name="gateSendabilityWhy">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>…because</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={onChangeWhy}
            placeholder="e.g., he does this exact mistake every week"
            value={why}
          />
        </Field>
      </div>
      <p className="text-[12px] font-medium text-[#475569]">{sendability.formattedSentence}</p>
      <SendabilityIssues issues={sendability.issues} />
    </div>
  );
}

interface InlineLineOneRewriteProps {
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly onApply: () => void;
}

function InlineLineOneRewriteBox({ value, onChange, onApply }: InlineLineOneRewriteProps) {
  return (
    <div
      className="space-y-2 rounded-[6px] border border-[#b45309] bg-[#fffbeb] p-3.5"
      data-testid="gate-inline-line1-rewrite"
    >
      <p className="text-[12px] font-bold text-[#92400e]">
        3/5 — Forced Inline Line-1 Rewrite (Ch 23)
      </p>
      <p className="text-[12px] text-[#0f172a]">
        Do not park this in drafts. Rewrite Line 1 right here and ship it.
      </p>
      <div className="flex flex-wrap gap-2">
        <Field className="min-w-[220px] flex-1" name="gateLine1Rewrite">
          <FieldLabel className="sr-only">Rewrite Line 1</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={onChange}
            placeholder="Write a sharper, stranger-legible Line 1…"
            value={value}
          />
        </Field>
        <Button className={BTN_PRIMARY} onClick={onApply}>
          Apply Line-1 Rewrite
        </Button>
      </div>
    </div>
  );
}

interface GateFiveChecksProps {
  readonly checks: GateChecksState;
  readonly gateEval: PublishGateResult;
  readonly sendabilityValid: boolean;
  readonly sendabilitySentence: string;
  readonly line1Rewrite: string;
  readonly onChangeLine1Rewrite: (v: string) => void;
  readonly onApplyLine1Rewrite: () => void;
  readonly onToggleStranger: (c: CheckedState) => void;
  readonly onToggleStop: (c: CheckedState) => void;
  readonly onToggleSendable: (c: CheckedState) => void;
  readonly onToggleOnlyI: (c: CheckedState) => void;
  readonly onToggleStay: (c: CheckedState) => void;
}

function GateFiveCheckboxes(p: GateFiveChecksProps) {
  const sendDesc = p.sendabilityValid
    ? p.sendabilitySentence
    : "Fill the specific sendability sentence above to pass this check.";
  return (
    <div className="grid grid-cols-1 gap-2">
      <CheckboxField
        checked={p.checks.strangerLegible}
        label="Would a stranger understand this?"
        onCheckedChange={p.onToggleStranger}
      />
      <CheckboxField
        checked={p.checks.stopForLineOne}
        label="Is the first line something I'd stop for?"
        onCheckedChange={p.onToggleStop}
      />
      <CheckboxField
        checked={p.checks.clearSendability && p.sendabilityValid}
        description={sendDesc}
        disabled={!p.sendabilityValid}
        label="Who will send it, and to whom?"
        onCheckedChange={p.onToggleSendable}
      />
      <CheckboxField
        checked={p.checks.onlyIKnowDetail}
        label="Is there one detail in it that only I could know?"
        onCheckedChange={p.onToggleOnlyI}
      />
      <CheckboxField
        checked={p.checks.stayAndAnswerTwoHours}
        label="Can I stay for a while and answer people?"
        onCheckedChange={p.onToggleStay}
      />
    </div>
  );
}

export function GateFiveChecksCard(p: GateFiveChecksProps) {
  const pillCls =
    p.gateEval.score >= 4
      ? "tnum rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2.5 py-0.5 text-[12px] font-bold text-[#125c28]"
      : p.gateEval.score === 3
        ? "tnum rounded-full border border-[#b45309] bg-[#fffbeb] px-2.5 py-0.5 text-[12px] font-bold text-[#92400e]"
        : "tnum rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-0.5 text-[12px] font-bold text-[#b31623]";
  const decisionLabel =
    p.gateEval.decision === "pass"
      ? "Post"
      : p.gateEval.decision === "rewrite_line_1"
        ? "Rewrite Line 1"
        : "Rework or Trash";

  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-bold text-[#0f172a]">
          2. Five Human-Confirmed Checks (Auto-Pre-Scored)
        </h3>
        <span className={pillCls} data-testid="gate-score-pill">
          {String(p.gateEval.score)} / 5 · {decisionLabel}
        </span>
      </div>
      <GateFiveCheckboxes {...p} />
      {p.gateEval.decision === "rewrite_line_1" ? (
        <InlineLineOneRewriteBox
          onApply={p.onApplyLine1Rewrite}
          onChange={p.onChangeLine1Rewrite}
          value={p.line1Rewrite}
        />
      ) : null}
    </div>
  );
}

interface GateReadAloudProps {
  readonly readAloud: boolean;
  readonly numericQa: NumericQaExtractionResult;
  readonly numericQaVerified: boolean;
  readonly onToggleReadAloud: (c: CheckedState) => void;
  readonly onToggleNumericQa: (c: CheckedState) => void;
}

function NumericQaAlertBox({
  numericQa,
  numericQaVerified,
  onToggleNumericQa,
}: {
  readonly numericQa: NumericQaExtractionResult;
  readonly numericQaVerified: boolean;
  readonly onToggleNumericQa: (c: CheckedState) => void;
}) {
  return (
    <div
      className="space-y-2 rounded-[6px] border border-[#b45309] bg-[#fffbeb] p-3"
      data-testid="gate-numeric-qa-box"
    >
      <p className="text-[12px] font-bold text-[#92400e]">{numericQa.warningBanner}</p>
      <ul className="flex flex-wrap gap-1.5">
        {numericQa.claims.map((claim) => (
          <li
            key={`${claim.kind}-${String(claim.start)}-${claim.raw}`}
            className="tnum rounded-[4px] border border-[#cbd5e1] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0f172a]"
          >
            {claim.raw} ({claim.kind})
          </li>
        ))}
      </ul>
      <CheckboxField
        checked={numericQaVerified}
        label={`I verified all ${String(numericQa.totalClaims)} highlighted numeric/date/label claims`}
        onCheckedChange={onToggleNumericQa}
      />
    </div>
  );
}

export function GateReadAloudAndNumericCard(p: GateReadAloudProps) {
  return (
    <div className="space-y-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <h3 className="text-[13px] font-bold text-[#0f172a]">
        3. Read-Aloud Ritual &amp; Numeric QA Gate (Ch 16 &amp; Ch 23)
      </h3>
      <CheckboxField
        checked={p.readAloud}
        description="Required before shipping: read the post out loud once so stiff phrases get cut."
        label="I read this out loud once"
        onCheckedChange={p.onToggleReadAloud}
      />
      {p.numericQa.requiresVerification ? (
        <NumericQaAlertBox
          numericQa={p.numericQa}
          numericQaVerified={p.numericQaVerified}
          onToggleNumericQa={p.onToggleNumericQa}
        />
      ) : (
        <p className="text-[12px] text-[#475569]">
          Pre-Publish Numeric QA: 0 numeric claims detected.
        </p>
      )}
    </div>
  );
}
