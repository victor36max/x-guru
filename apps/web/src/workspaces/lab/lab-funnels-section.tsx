import {
  type AccountStage,
  BENCHMARK_CONVERSION_GAP_MULTIPLIER,
  type DualEngineFunnelReport,
  type FeedScoreBreakdown,
  REACTION_WEIGHTS,
  calculateFeedScore,
} from "@x-guru/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useMemo, useState } from "react";
import {
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../components/ui";
import type { PostDto } from "../../lib";
import { CoreFunnelRatiosCard } from "./lab-funnels-ratios";

function sumPostReactions(posts: readonly PostDto[]) {
  let copyLink = 0;
  let quote = 0;
  let reply = 0;
  let like = 0;
  let bookmark = 0;
  for (const p of posts) {
    copyLink += p.copyLinks;
    quote += p.quotes;
    reply += p.replies;
    like += p.likes;
    bookmark += p.bookmarks;
  }
  return { copyLink, quote, reply, like, bookmark };
}

function NumericTileInput({
  name,
  label,
  value,
  onChange,
}: {
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (v: string) => void;
}) {
  return (
    <Field className="space-y-1" name={name}>
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>{label}</FieldLabel>
      <Input
        className={`${PORCELAIN_INPUT} tnum`}
        min={0}
        onValueChange={onChange}
        type="number"
        value={value}
      />
    </Field>
  );
}

function FeedScoreTiles({ score }: { readonly score: FeedScoreBreakdown }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold text-[#475569] uppercase">
          Effective Non-Follower Score (0.75x)
        </p>
        <p className="tnum mt-1 text-[22px] font-bold text-[#0f172a]">
          {score.effectiveDistributionScore.toFixed(1)}
        </p>
      </div>
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold text-[#475569] uppercase">
          Utility · Bookmark / Like Ratio
        </p>
        <p className="tnum mt-1 text-[22px] font-bold text-[#1548cc]">
          {(score.bookmarkToLikeRatio * 100).toFixed(1)}%
        </p>
      </div>
      <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
        <p className="text-[11px] font-semibold text-[#475569] uppercase">Signal Diagnosis</p>
        <p className="mt-1 text-[14px] font-bold text-[#0f172a]">
          {score.distributionVsUtility.replaceAll("_", " ")}
        </p>
      </div>
    </div>
  );
}

function useFeedScoreInputs(posts: readonly PostDto[]) {
  const agg = useMemo(() => sumPostReactions(posts), [posts]);
  const [copyLinkStr, setCopyLinkStr] = useState(() => String(agg.copyLink));
  const [replyStr, setReplyStr] = useState(() => String(agg.reply));
  const [quoteStr, setQuoteStr] = useState(() => String(agg.quote));
  const [likeStr, setLikeStr] = useState(() => String(agg.like));
  const [bookmarkStr, setBookmarkStr] = useState(() => String(agg.bookmark));
  const [notIntStr, setNotIntStr] = useState("0");
  const score = useMemo(
    () =>
      calculateFeedScore({
        copyLink: Number(copyLinkStr) || 0,
        reply: Number(replyStr) || 0,
        quote: Number(quoteStr) || 0,
        like: Number(likeStr) || 0,
        bookmark: Number(bookmarkStr) || 0,
        notInterested: Number(notIntStr) || 0,
      }),
    [bookmarkStr, copyLinkStr, likeStr, notIntStr, quoteStr, replyStr],
  );
  return {
    copyLinkStr,
    setCopyLinkStr,
    replyStr,
    setReplyStr,
    quoteStr,
    setQuoteStr,
    likeStr,
    setLikeStr,
    bookmarkStr,
    setBookmarkStr,
    notIntStr,
    setNotIntStr,
    score,
  };
}

function DistributionInputsGrid({ f }: { readonly f: ReturnType<typeof useFeedScoreInputs> }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <NumericTileInput
        label="Copy Links (20)"
        name="splitCopyLinks"
        onChange={f.setCopyLinkStr}
        value={f.copyLinkStr}
      />
      <NumericTileInput
        label="Quotes (7)"
        name="splitQuotes"
        onChange={f.setQuoteStr}
        value={f.quoteStr}
      />
      <NumericTileInput
        label="Replies (5)"
        name="splitReplies"
        onChange={f.setReplyStr}
        value={f.replyStr}
      />
      <NumericTileInput
        label="Likes (0.708)"
        name="splitLikes"
        onChange={f.setLikeStr}
        value={f.likeStr}
      />
      <NumericTileInput
        label="Bookmarks (0)"
        name="splitBookmarks"
        onChange={f.setBookmarkStr}
        value={f.bookmarkStr}
      />
      <NumericTileInput
        label="Not Int. (-61.8)"
        name="splitNotInterested"
        onChange={f.setNotIntStr}
        value={f.notIntStr}
      />
    </div>
  );
}

function DistributionUtilityCard({ posts }: { readonly posts: readonly PostDto[] }) {
  const f = useFeedScoreInputs(posts);
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Distribution vs. Utility (Bookmark) Split (Ch 3)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Bookmarks carry <strong>0</strong> feed weight. Copy Link{" "}
          {String(REACTION_WEIGHTS.copyLink)} · Mutual Reply {String(REACTION_WEIGHTS.mutualReply)}{" "}
          · Quote {String(REACTION_WEIGHTS.quote)} · Not Interested{" "}
          {String(REACTION_WEIGHTS.notInterested)}.
        </p>
      </div>
      <DistributionInputsGrid f={f} />
      <FeedScoreTiles score={f.score} />
    </section>
  );
}

function DualEngineBucketBox({
  title,
  accentClass,
  views,
  follows,
  postCount,
  followsPer1M,
}: {
  readonly title: string;
  readonly accentClass: string;
  readonly views: number;
  readonly follows: number;
  readonly postCount: number;
  readonly followsPer1M: number;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-4">
      <h3 className={`text-[13px] font-bold ${accentClass}`}>{title}</h3>
      <p className="tnum mt-2 text-[22px] font-bold text-white">
        {String(views)} views · {String(follows)} follows
      </p>
      <p className="tnum mt-1 text-[12px] text-[#94a3b8]">
        {String(postCount)} posts · {String(Math.round(followsPer1M))} follows / 1M
      </p>
    </div>
  );
}

function SpikeAlertsCallout({
  alerts,
}: {
  readonly alerts: DualEngineFunnelReport["spikeLowConversionAlerts"];
}) {
  if (alerts.length === 0) return null;
  return (
    <div className="space-y-2 rounded-[6px] border border-[#ffc20e] bg-[#080e24] p-3.5 text-[12px] text-[#fde07a]">
      <p className="font-bold">Spike-with-Low-Conversion Alert ({String(alerts.length)})</p>
      {alerts.map((alert) => (
        <p key={alert.id}>{alert.alertMessage}</p>
      ))}
    </div>
  );
}

function DualEngineFunnelCard({ dualEngine }: { readonly dualEngine: DualEngineFunnelReport }) {
  const { reachEngine, conversionEngine, conversionGapMultiplier, spikeLowConversionAlerts } =
    dualEngine;
  return (
    <section className={`${ENAMEL_CARD} space-y-4 p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-white">
            Reach vs. Conversion Dual-Engine Funnel (Ch 7)
          </h2>
          <p className="mt-0.5 text-[12px] text-[#94a3b8]">
            Reach brings strangers; 4-line intros convert (~
            {String(Math.round(BENCHMARK_CONVERSION_GAP_MULTIPLIER))}x benchmark gap).
          </p>
        </div>
        {conversionGapMultiplier === undefined ? null : (
          <span className="tnum rounded-full border border-[#22b14c] bg-[#080e24] px-3 py-1 text-[12px] font-bold text-[#7ede99]">
            Your Gap: {conversionGapMultiplier.toFixed(1)}x
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DualEngineBucketBox
          accentClass="text-[#80a4ff]"
          follows={reachEngine.totalFollowsGained}
          followsPer1M={reachEngine.followsPer1M}
          postCount={reachEngine.postCount}
          title="Reach Engine (Originals, Charts, Lists)"
          views={reachEngine.totalViews}
        />
        <DualEngineBucketBox
          accentClass="text-[#7ede99]"
          follows={conversionEngine.totalFollowsGained}
          followsPer1M={conversionEngine.followsPer1M}
          postCount={conversionEngine.postCount}
          title="Conversion Engine (4-Line Intros & Milestones)"
          views={conversionEngine.totalViews}
        />
      </div>
      <SpikeAlertsCallout alerts={spikeLowConversionAlerts} />
    </section>
  );
}

export function LabFunnelsSection({
  dualEngine,
  posts,
  stage,
}: {
  readonly dualEngine: DualEngineFunnelReport;
  readonly posts: readonly PostDto[];
  readonly stage: AccountStage;
}) {
  return (
    <div className="space-y-5">
      <DistributionUtilityCard posts={posts} />
      <DualEngineFunnelCard dualEngine={dualEngine} />
      <CoreFunnelRatiosCard posts={posts} stage={stage} />
    </div>
  );
}
