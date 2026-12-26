import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_TEXTAREA,
} from "../../components/ui";
import { type RadarPostDto, buildClientPostIntentUrl, copyWithCallback } from "../../lib";

const SELF_QUOTE_MIN_HOURS = 18;
const SELF_QUOTE_MAX_HOURS = 24;

interface SelfQuoteCandidate {
  readonly post: RadarPostDto;
  readonly hoursOld: number;
  readonly inWindow: boolean;
}

interface SelfQuoteWindowResult {
  readonly candidates: readonly SelfQuoteCandidate[];
  readonly upcomingCount: number;
}

function findNextDaySelfQuoteCandidates(
  posts: readonly RadarPostDto[],
  nowMs: number,
): SelfQuoteWindowResult {
  const candidates: SelfQuoteCandidate[] = [];
  let upcomingCount = 0;
  for (const post of posts) {
    if (post.publishedAt === null) {
      continue;
    }
    const publishedMs = Date.parse(post.publishedAt);
    if (Number.isNaN(publishedMs)) {
      continue;
    }
    const hoursOld = Math.max(0, (nowMs - publishedMs) / 3_600_000);
    if (hoursOld >= SELF_QUOTE_MIN_HOURS && hoursOld <= SELF_QUOTE_MAX_HOURS) {
      candidates.push({ post, hoursOld, inWindow: true });
    } else if (hoursOld < SELF_QUOTE_MIN_HOURS && post.kind === "quote") {
      upcomingCount += 1;
    }
  }
  return {
    candidates: candidates.toSorted((a, b) => b.post.views - a.post.views).slice(0, 5),
    upcomingCount,
  };
}

function SelfQuoteRow({
  candidate,
  fallbackLeftOut,
  onUsePost,
}: {
  readonly candidate: SelfQuoteCandidate;
  readonly fallbackLeftOut: string;
  readonly onUsePost: (post: RadarPostDto, text: string) => void;
}) {
  const handleSelect = useCallback(() => {
    const seed =
      candidate.post.deliberateOmission ??
      (fallbackLeftOut.trim().length > 0
        ? fallbackLeftOut.trim()
        : "One thing I left out yesterday:");
    onUsePost(candidate.post, seed);
  }, [candidate.post, fallbackLeftOut, onUsePost]);

  return (
    <li className="flex flex-wrap items-start justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`tnum rounded-full border px-2 py-0.5 text-[11px] font-bold ${
              candidate.inWindow
                ? "border-[#22b14c] bg-[#f0fdf4] text-[#14532d]"
                : "border-[#b45309] bg-[#fffbeb] text-[#92400e]"
            }`}
          >
            {candidate.inWindow
              ? `Ready (${String(Math.round(candidate.hoursOld))}h old)`
              : `${String(Math.round(candidate.hoursOld))}h old`}
          </span>
          <span className="tnum text-[11px] text-[#475569]">
            {String(candidate.post.views)} views
          </span>
        </div>
        <p className="line-clamp-2 text-[13px] text-[#0f172a]">{candidate.post.body}</p>
      </div>
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={handleSelect}>
        Draft Self-Quote
      </Button>
    </li>
  );
}

function SelfQuoteDraftEditor({
  draft,
  intentUrl,
  statusMessage,
  onDraftChange,
  onCopy,
}: {
  readonly draft: string;
  readonly intentUrl: string;
  readonly statusMessage: string | null;
  readonly onDraftChange: (v: string) => void;
  readonly onCopy: () => void;
}) {
  return (
    <>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Self-Quote Draft (&ldquo;The thing you left out&rdquo;)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={onDraftChange}
          placeholder="The one nuance or number you left out of yesterday's post..."
          rows={2}
          value={draft}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onCopy}>
          Copy Self-Quote
        </Button>
        <a
          className={BTN_PORCELAIN_SECONDARY}
          href={intentUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open Self-Quote in X
        </a>
      </div>
      {statusMessage === null ? null : (
        <output className="block text-[12px] font-semibold text-[#14532d]">{statusMessage}</output>
      )}
    </>
  );
}

function SelfQuoteCandidateList({
  candidates,
  upcomingCount,
  leftOutDraft,
  onUsePost,
}: {
  readonly candidates: readonly SelfQuoteCandidate[];
  readonly upcomingCount: number;
  readonly leftOutDraft: string;
  readonly onUsePost: (post: RadarPostDto, text: string) => void;
}) {
  if (candidates.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px] text-[#475569]">
        {upcomingCount > 0
          ? `No published posts in the 18–24h window right now. ${String(upcomingCount)} saved quote${upcomingCount === 1 ? "" : "s"} queued for tomorrow's 18–24h self-quote window.`
          : 'No published posts in the 18–24h window yet. Save a quote on the left with your "thing you left out" note so it surfaces here tomorrow.'}
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {candidates.map((candidate) => (
        <SelfQuoteRow
          key={candidate.post.id}
          candidate={candidate}
          fallbackLeftOut={leftOutDraft}
          onUsePost={onUsePost}
        />
      ))}
    </ul>
  );
}

interface NextDaySelfQuoteProps {
  readonly publishedPosts: readonly RadarPostDto[];
  readonly leftOutDraft: string;
  readonly nowMs: number;
}

function useSelfQuoteState() {
  const [selectedPost, setSelectedPost] = useState<RadarPostDto | null>(null);
  const [selfQuoteDraft, setSelfQuoteDraft] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const handleUsePost = useCallback((post: RadarPostDto, seedText: string) => {
    setSelectedPost(post);
    setSelfQuoteDraft(seedText);
    setStatusMessage(null);
  }, []);
  const targetUrl =
    selectedPost?.xPostId !== null && selectedPost?.xPostId !== undefined
      ? `https://x.com/i/status/${selectedPost.xPostId}`
      : undefined;
  const intentUrl = useMemo(
    () => buildClientPostIntentUrl(selfQuoteDraft, targetUrl),
    [selfQuoteDraft, targetUrl],
  );
  const handleCopy = useCallback(() => {
    const trimmed = selfQuoteDraft.trim();
    if (trimmed.length === 0) {
      setStatusMessage("Write the thing you left out before copying.");
      return;
    }
    copyWithCallback(trimmed, (copied) => {
      setStatusMessage(copied ? "Copied next-day self-quote text." : "Copy text manually.");
    });
  }, [selfQuoteDraft]);
  return { selfQuoteDraft, setSelfQuoteDraft, statusMessage, intentUrl, handleUsePost, handleCopy };
}

export function NextDaySelfQuoteCard({
  publishedPosts,
  leftOutDraft,
  nowMs,
}: NextDaySelfQuoteProps) {
  const { candidates, upcomingCount } = useMemo(
    () => findNextDaySelfQuoteCandidates(publishedPosts, nowMs),
    [nowMs, publishedPosts],
  );
  const s = useSelfQuoteState();

  return (
    <section
      aria-label="Next-day self-quote prompt"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="next-day-self-quote-card"
    >
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          Next-Day (18–24h) Self-Quote Prompt
        </h3>
        <p className="text-[12px] text-[#475569]">
          When a quote or post moves, quote it 18–24 hours later with &ldquo;the thing you left
          out.&rdquo;
        </p>
      </div>
      <SelfQuoteCandidateList
        candidates={candidates}
        leftOutDraft={leftOutDraft}
        onUsePost={s.handleUsePost}
        upcomingCount={upcomingCount}
      />
      <SelfQuoteDraftEditor
        draft={s.selfQuoteDraft}
        intentUrl={s.intentUrl}
        onCopy={s.handleCopy}
        onDraftChange={s.setSelfQuoteDraft}
        statusMessage={s.statusMessage}
      />
    </section>
  );
}
