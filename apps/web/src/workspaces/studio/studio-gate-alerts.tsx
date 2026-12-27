import type { NumericQaExtractionResult } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { BTN_PRIMARY, CheckboxField, PORCELAIN_INPUT } from "../../components/ui";

export function InlineLineOneRewriteBox({
  value,
  onChange,
  onApply,
}: {
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly onApply: () => void;
}) {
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

export function NumericQaAlertBox({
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
