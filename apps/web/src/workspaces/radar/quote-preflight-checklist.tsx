import { type MovingTrainQuoteValidation, validateMovingTrainQuote } from "@x-guru/core";
import { CheckIcon } from "../../components/ui";
import type { QuoteCoachFormState } from "./quote-coach-fields";

export function trainBadge(status: MovingTrainQuoteValidation["trainStatus"]) {
  if (status === "moving_train") {
    return {
      label: "Moving Train (<2h climbing)",
      className: "border-[#22b14c] bg-[#f0fdf4] text-[#14532d]",
    };
  }
  if (status === "slowing") {
    return {
      label: "Slowing Train (2-6h)",
      className: "border-[#b45309] bg-[#fffbeb] text-[#92400e]",
    };
  }
  return {
    label: "Station (>=6h or flat — skip)",
    className: "border-[#e21d2d] bg-[#fef2f2] text-[#7f1d1d]",
  };
}

export function parseAgeMinutes(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

export function parseOptionalNonNegInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : undefined;
}

export function buildQuoteCoachPayload(form: QuoteCoachFormState, parsedAge: number | null) {
  return {
    quoteText: form.quoteText,
    quotePostUrl: form.sourceUrl.trim() || undefined,
    sourceAgeMinutes: parsedAge ?? 999,
    sourceIsClimbing: parsedAge !== null && form.sourceIsClimbing,
    topic: form.topic,
    canStayForFirst20Replies: form.canStayForFirst20,
    sourceQuotesCount: parseOptionalNonNegInt(form.sourceQuotesCount),
    sourceViews: parseOptionalNonNegInt(form.sourceViews),
  };
}

export function buildLiveValidation(
  form: QuoteCoachFormState,
  parsedAge: number | null,
): MovingTrainQuoteValidation {
  const base = validateMovingTrainQuote({
    sourceAgeMinutes: parsedAge ?? 999,
    sourceIsClimbing: parsedAge !== null && form.sourceIsClimbing,
    topic: form.topic,
    quoteText: form.quoteText,
    canStayForFirst20Replies: form.canStayForFirst20,
    sourceQuotesCount: parseOptionalNonNegInt(form.sourceQuotesCount),
    sourceViews: parseOptionalNonNegInt(form.sourceViews),
  });
  if (parsedAge !== null) {
    return base;
  }
  return {
    ...base,
    checks: base.checks.map((check) =>
      check.key === "stillClimbingUnder2h"
        ? {
            key: check.key,
            label: check.label,
            passed: false,
            detail: "Enter a valid positive source post age in minutes (strictly <120m).",
          }
        : check,
    ),
  };
}

function CrowdedQuoteWarningBox({
  warning,
}: {
  readonly warning: MovingTrainQuoteValidation["sourceDeduplicationWarning"];
}) {
  if (!warning.saturated) return null;
  return (
    <div
      className="mt-2 rounded-[6px] border border-[#b45309] bg-[#fffbeb] p-3 text-[12px] text-[#0f172a]"
      data-testid="crowded-quote-saturation-warning"
      role="alert"
    >
      <p className="font-bold text-[#92400e]">
        Crowded-Quote Saturation Warning (1-Per-Feed Source Deduplication)
      </p>
      <p className="mt-0.5 text-[#334155]">{warning.reason}</p>
      <p className="mt-1 font-semibold text-[#92400e]">{warning.recommendation}</p>
    </div>
  );
}

export function PreflightChecklist({
  validation,
}: {
  readonly validation: MovingTrainQuoteValidation;
}) {
  return (
    <div
      aria-label="6-point quote preflight checks"
      className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5"
      data-testid="quote-preflight-checklist"
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-bold tracking-[0.03em] text-[#0f172a] uppercase">
          Preflight Score
        </span>
        <span
          className={`tnum text-[14px] font-bold ${validation.passed ? "text-[#14532d]" : "text-[#b45309]"}`}
          data-testid="quote-preflight-score"
        >
          {String(validation.score)} / {String(validation.total)}
        </span>
      </div>
      <ul className="space-y-1.5">
        {validation.checks.map((check) => (
          <li key={check.key} className="flex items-start gap-2 text-[12px]">
            <span
              aria-hidden="true"
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${check.passed ? "bg-[#22b14c] text-white" : "bg-[#e2e8f0] text-[#475569]"}`}
            >
              {check.passed ? <CheckIcon className="h-2.5 w-2.5" /> : "·"}
            </span>
            <div>
              <span className="font-semibold text-[#0f172a]">{check.label}: </span>
              <span className="text-[#475569]">{check.detail}</span>
            </div>
          </li>
        ))}
      </ul>
      <CrowdedQuoteWarningBox warning={validation.sourceDeduplicationWarning} />
    </div>
  );
}
