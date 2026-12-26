import { type RepurposePivotBrief, evaluateSelfQuoteTiming } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  PORCELAIN_CARD,
  SKELETON_PORCELAIN,
} from "../../../components/ui";
import type { PostDto } from "../../../lib";

export function PivotBriefCard({
  pivot,
  onDraftPivot,
}: {
  readonly pivot: RepurposePivotBrief;
  readonly onDraftPivot: (pivot: RepurposePivotBrief) => void;
}) {
  const handleDraft = useCallback(() => {
    onDraftPivot(pivot);
  }, [onDraftPivot, pivot]);
  return (
    <article
      className="flex flex-col justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3.5"
      data-testid={`multiplier-pivot-${pivot.kind}`}
    >
      <div className="space-y-1.5">
        <h4 className="text-[14px] font-bold text-[#0f172a]">{pivot.label}</h4>
        <p className="text-[13px] leading-[1.45] text-[#334155]">{pivot.prompt}</p>
        <ul className="space-y-1 pt-1 text-[12px] text-[#475569]">
          {pivot.suggestedAngles.map((angle) => (
            <li key={angle}>• {angle}</li>
          ))}
        </ul>
      </div>
      <div>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleDraft}>
          Draft in Composer
        </Button>
      </div>
    </article>
  );
}

function SelfQuoteCandidateRow({
  post,
  nowMs,
  onDraftSelfQuote,
}: {
  readonly post: PostDto;
  readonly nowMs: number;
  readonly onDraftSelfQuote: (post: PostDto) => void;
}) {
  const publishedMs = Date.parse(post.publishedAt ?? post.createdAt);
  const timing = useMemo(
    () => evaluateSelfQuoteTiming(Number.isNaN(publishedMs) ? nowMs : publishedMs, nowMs),
    [nowMs, publishedMs],
  );
  const handleDraft = useCallback(() => {
    onDraftSelfQuote(post);
  }, [onDraftSelfQuote, post]);
  const pillClass =
    timing.status === "prime_window"
      ? "border-[#22b14c] bg-[#0b1230] text-[#86efac]"
      : timing.status === "overdue_still_ok"
        ? "border-[#1e5bff] bg-[#0b1230] text-[#93c5fd]"
        : "border-[#ffc20e] bg-[#0b1230] text-[#fde047]";
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#cbd5e1] bg-white p-3"
      data-testid={`self-quote-candidate-${post.id}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`tnum rounded-full border px-2 py-0.5 text-[11px] font-bold ${pillClass}`}
          >
            Day +{String(Math.floor(timing.ageDays))} · {timing.status.replaceAll("_", " ")}
          </span>
          <span className="tnum text-[12px] font-semibold text-[#475569]">
            {String(post.views)} views · {String(post.bookmarks)} bookmarks
          </span>
        </div>
        <p className="truncate text-[13px] font-semibold text-[#0f172a]">
          {post.body.split("\n")[0] ?? post.body}
        </p>
        <p className="text-[12px] text-[#475569]">{timing.message}</p>
      </div>
      <Button className={BTN_PRIMARY} onClick={handleDraft}>
        Draft Delayed Self-Quote
      </Button>
    </div>
  );
}

function SelfQuoteLoadingSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading delayed self-quote candidates"
      className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3"
      data-testid="self-quote-loading"
    >
      <div className={`h-4 w-48 ${SKELETON_PORCELAIN}`} />
      <div className={`h-10 w-full ${SKELETON_PORCELAIN}`} />
    </div>
  );
}

function SelfQuoteErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2.5 text-[12px] font-semibold text-[#b31623]"
      data-testid="self-quote-error"
      role="alert"
    >
      <span>Could not load Day +4..+7 delayed self-quote candidates from Studio DB.</span>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

function DelayedSelfQuoteBody({
  candidates,
  isLoading,
  isError,
  nowMs,
  onDraftSelfQuote,
  onRetry,
}: {
  readonly candidates: readonly PostDto[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly nowMs: number;
  readonly onDraftSelfQuote: (post: PostDto) => void;
  readonly onRetry: () => void;
}) {
  if (isLoading) {
    return <SelfQuoteLoadingSkeleton />;
  }
  if (isError) {
    return <SelfQuoteErrorBanner onRetry={onRetry} />;
  }
  if (candidates.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2.5 text-[13px] text-[#475569]">
        No published posts have entered the Day +4..+7 delayed self-quote window yet. Keep shipping
        — candidates appear automatically once past the 48h For You TTL.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {candidates.map((post) => (
        <SelfQuoteCandidateRow
          key={post.id}
          nowMs={nowMs}
          onDraftSelfQuote={onDraftSelfQuote}
          post={post}
        />
      ))}
    </div>
  );
}

export function DelayedSelfQuoteSection({
  candidates,
  isLoading,
  isError,
  nowMs,
  onDraftSelfQuote,
  onRetry,
}: {
  readonly candidates: readonly PostDto[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly nowMs: number;
  readonly onDraftSelfQuote: (post: PostDto) => void;
  readonly onRetry: () => void;
}) {
  return (
    <section
      aria-label="Day +4 to +7 Delayed Self-Quote Resurfacer"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="delayed-self-quote-card"
    >
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          Day +4 to +7 Delayed Self-Quote Candidates (Ch 12)
        </h3>
        <p className="text-[12px] text-[#475569]">
          Wait past the 48h For You TTL, then quote your own winning post with a sharper list or
          missing detail. Remember: nobody else noticed.
        </p>
      </div>
      <DelayedSelfQuoteBody
        candidates={candidates}
        isError={isError}
        isLoading={isLoading}
        nowMs={nowMs}
        onDraftSelfQuote={onDraftSelfQuote}
        onRetry={onRetry}
      />
    </section>
  );
}
