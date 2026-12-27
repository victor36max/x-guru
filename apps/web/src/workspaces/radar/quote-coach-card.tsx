import { type MovingTrainQuoteValidation, validateMovingTrainQuote } from "@x-guru/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FormStatusLine,
  PORCELAIN_CARD,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  buildClientPostIntentUrl,
  buildQuoteCoachAgentPrompt,
  copyWithCallback,
  createRadarPost,
  extractXPostIdFromUrl,
  markRadarPostPublished,
  queryKeys,
  runQuoteCoach,
  useAskAgent,
} from "../../lib";
import {
  PreflightChecklist,
  type QuoteCoachFormState,
  QuoteDraftSection,
  QuoteSourceFields,
  type UpdateQuoteField,
  trainBadge,
} from "./quote-coach-fields";

export type { QuoteCoachFormState };

export interface QuoteCoachCardProps {
  readonly form: QuoteCoachFormState;
  readonly onUpdateField: UpdateQuoteField;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
  readonly onStatusMessage: (msg: string | null) => void;
  readonly onErrorMessage: (msg: string | null) => void;
}

function useQuoteCoachMutations(p: QuoteCoachCardProps, parsedAge: number | null) {
  const queryClient = useQueryClient();
  const [serverValidation, setServerValidation] = useState<MovingTrainQuoteValidation | null>(null);
  const verifyMutation = useMutation({
    mutationFn: () =>
      runQuoteCoach({
        quoteText: p.form.quoteText,
        quotePostUrl: p.form.sourceUrl.trim() || undefined,
        sourceAgeMinutes: parsedAge ?? 999,
        sourceIsClimbing: parsedAge !== null && p.form.sourceIsClimbing,
        topic: p.form.topic,
        canStayForFirst20Replies: p.form.canStayForFirst20,
      }),
    onSuccess: (res) => {
      setServerValidation(res.validation);
      p.onErrorMessage(null);
      p.onStatusMessage(
        res.validation.passed
          ? "6/6 Moving-Train checks passed. Copy or open in X to quote manually."
          : `${String(res.validation.score)}/6 checks passed — sharpen the flagged checks before quoting.`,
      );
    },
    onError: (err) => {
      p.onErrorMessage(err instanceof Error ? err.message : "Could not run quote coach.");
    },
  });
  const saveQuoteMutation = useMutation({
    mutationFn: async () => {
      const created = await createRadarPost({
        kind: "quote",
        body: p.form.quoteText.trim(),
        rawDraft: p.form.sourceText.trim() || p.form.quoteText.trim(),
        deliberateOmission: p.form.leftOutNote.trim() || null,
        quotedXPostId: extractXPostIdFromUrl(p.form.sourceUrl),
      });
      return markRadarPostPublished(created.post.id);
    },
    onSuccess: () => {
      p.onErrorMessage(null);
      p.onStatusMessage(
        'Saved published quote & "thing you left out" note to your tracker. It will surface in the 18–24h Self-Quote prompt tomorrow!',
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.publishedPosts });
    },
    onError: (err) => {
      p.onErrorMessage(err instanceof Error ? err.message : "Could not save quote post.");
    },
  });
  return { serverValidation, setServerValidation, verifyMutation, saveQuoteMutation };
}

function QuoteCoachActions(p: {
  readonly verifyPending: boolean;
  readonly savePending: boolean;
  readonly quoteIntentUrl: string;
  readonly onCopy: () => void;
  readonly onSave: () => void;
  readonly onAskAgent: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <Button className={BTN_PRIMARY} disabled={p.verifyPending} type="submit">
        {p.verifyPending ? "Checking…" : "Run 6-Point Preflight"}
      </Button>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        data-testid="quote-coach-ask-agent-btn"
        onClick={p.onAskAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Coach Quote with Agent</span>
      </Button>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onCopy}>
        Copy Quote
      </Button>
      <a
        className={BTN_PORCELAIN_SECONDARY}
        href={p.quoteIntentUrl}
        rel="noopener noreferrer"
        target="_blank"
      >
        Open Quote in X
      </a>
      <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.savePending} onClick={p.onSave}>
        {p.savePending ? "Saving…" : "Save to Tracker"}
      </Button>
    </div>
  );
}

function validateVerifyInputs(parsedAge: number | null, quoteText: string): string | null {
  if (parsedAge === null) {
    return "Enter a valid positive source post age in minutes before running checks.";
  }
  if (quoteText.trim().length === 0) {
    return "Write your standalone quote sentence before running the 6 checks.";
  }
  return null;
}

function useQuoteCoachHandlers(
  p: QuoteCoachCardProps,
  parsedAge: number | null,
  setServerValidation: (v: MovingTrainQuoteValidation | null) => void,
  verifyMutate: () => void,
  saveMutate: () => void,
) {
  const handleFieldUpdate = useCallback<UpdateQuoteField>(
    (key, value) => {
      setServerValidation(null);
      p.onUpdateField(key, value);
    },
    [p, setServerValidation],
  );
  const handleVerify = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const err = validateVerifyInputs(parsedAge, p.form.quoteText);
      if (err !== null) {
        p.onErrorMessage(err);
        return;
      }
      verifyMutate();
    },
    [p, parsedAge, verifyMutate],
  );
  const handleCopy = useCallback(() => {
    const text = p.form.quoteText.trim();
    if (text.length === 0) {
      p.onErrorMessage("Write your quote text before copying.");
      return;
    }
    copyWithCallback(text, (copied) => {
      p.onErrorMessage(null);
      p.onStatusMessage(
        copied ? "Copied human quote text to clipboard." : "Copy your quote directly.",
      );
    });
  }, [p]);
  const handleSave = useCallback(() => {
    if (p.form.quoteText.trim().length === 0) {
      p.onErrorMessage("Write your quote text before saving to the tracker.");
      return;
    }
    saveMutate();
  }, [p, saveMutate]);
  return { handleFieldUpdate, handleVerify, handleCopy, handleSave };
}

function QuoteCoachHeader({ badge }: { readonly badge: ReturnType<typeof trainBadge> }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbd5e1] pb-3">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          6-Point Moving-Train Quote Coach (Ch 14)
        </h2>
        <p className="text-[12px] text-[#475569]">
          Two hours old and growing is a train. Two days old is a station. Quote weight = 7.
        </p>
      </div>
      <span
        className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${badge.className}`}
        data-testid="train-status-badge"
      >
        {badge.label}
      </span>
    </div>
  );
}

function parseAgeMinutes(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

function buildLiveValidation(
  form: QuoteCoachFormState,
  parsedAge: number | null,
): MovingTrainQuoteValidation {
  const base = validateMovingTrainQuote({
    sourceAgeMinutes: parsedAge ?? 999,
    sourceIsClimbing: parsedAge !== null && form.sourceIsClimbing,
    topic: form.topic,
    quoteText: form.quoteText,
    canStayForFirst20Replies: form.canStayForFirst20,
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

export function QuoteCoachCard(p: QuoteCoachCardProps) {
  const { askAgent } = useAskAgent();
  const parsedAge = parseAgeMinutes(p.form.sourceAgeMinutes);
  const mut = useQuoteCoachMutations(p, parsedAge);
  const liveValidation = useMemo(() => buildLiveValidation(p.form, parsedAge), [p.form, parsedAge]);
  const activeValidation = mut.serverValidation ?? liveValidation;
  const quoteIntentUrl = useMemo(
    () => buildClientPostIntentUrl(p.form.quoteText, p.form.sourceUrl),
    [p.form.quoteText, p.form.sourceUrl],
  );
  const h = useQuoteCoachHandlers(
    p,
    parsedAge,
    mut.setServerValidation,
    mut.verifyMutation.mutate,
    mut.saveQuoteMutation.mutate,
  );
  const handleAskQuoteAgent = useCallback(() => {
    askAgent(buildQuoteCoachAgentPrompt({ ...p.form, sourceAgeMinutes: parsedAge }));
  }, [askAgent, p.form, parsedAge]);
  return (
    <form
      className={`${PORCELAIN_CARD} space-y-4 p-5`}
      data-testid="quote-coach-card"
      onSubmit={h.handleVerify}
    >
      <QuoteCoachHeader badge={trainBadge(activeValidation.trainStatus)} />
      <QuoteSourceFields form={p.form} onUpdateField={h.handleFieldUpdate} />
      <QuoteDraftSection form={p.form} onUpdateField={h.handleFieldUpdate} />
      <PreflightChecklist validation={activeValidation} />
      <QuoteCoachActions
        onAskAgent={handleAskQuoteAgent}
        onCopy={h.handleCopy}
        onSave={h.handleSave}
        quoteIntentUrl={quoteIntentUrl}
        savePending={mut.saveQuoteMutation.isPending}
        verifyPending={mut.verifyMutation.isPending}
      />
      <FormStatusLine
        errorMessage={p.errorMessage}
        idleMessage="Strict HITL: X-Guru never auto-quotes. Copy or open x.com/intent to post manually."
        savedMessage={p.statusMessage}
      />
    </form>
  );
}
