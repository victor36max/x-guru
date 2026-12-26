import { type FeedScoreBreakdown, REACTION_WEIGHTS, calculateFeedScore } from "@x-guru/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import { FIELD_LABEL_PORCELAIN, PORCELAIN_CARD, PORCELAIN_INPUT } from "../../components/ui";
import type { VaultLabPostDto } from "../../lib";

type ReactionFieldKey = keyof typeof REACTION_WEIGHTS;

interface ReactionFieldSpec {
  readonly key: ReactionFieldKey;
  readonly name: string;
  readonly label: string;
}

const REACTION_FIELD_SPECS: readonly ReactionFieldSpec[] = [
  { key: "copyLink", name: "splitCopyLinks", label: "Copy Links (+20)" },
  { key: "mutualReply", name: "splitMutualReplies", label: "Mutual Replies (+20)" },
  { key: "quote", name: "splitQuotes", label: "Quotes (+7)" },
  { key: "reply", name: "splitReplies", label: "Replies (+5)" },
  { key: "dm", name: "splitDms", label: "DMs (+5)" },
  { key: "follow", name: "splitFollows", label: "Follows (+4)" },
  { key: "repost", name: "splitReposts", label: "Reposts (+1)" },
  { key: "like", name: "splitLikes", label: "Likes (+0.708)" },
  { key: "bookmark", name: "splitBookmarks", label: "Bookmarks (0)" },
  { key: "notInterested", name: "splitNotInterested", label: "Not Int. (-61.8)" },
  { key: "report", name: "splitReports", label: "Reports (-234)" },
];

const EMPTY_OVERRIDES: Partial<Record<ReactionFieldKey, string>> = {};

function sumPostReactions(posts: readonly VaultLabPostDto[]): Record<ReactionFieldKey, number> {
  let copyLink = 0;
  let quote = 0;
  let reply = 0;
  let follow = 0;
  let repost = 0;
  let like = 0;
  let bookmark = 0;
  for (const p of posts) {
    copyLink += p.copyLinks;
    quote += p.quotes;
    reply += p.replies;
    follow += p.followsAttributed;
    repost += p.reposts;
    like += p.likes;
    bookmark += p.bookmarks;
  }
  return {
    copyLink,
    mutualReply: 0,
    quote,
    reply,
    dm: 0,
    follow,
    repost,
    like,
    bookmark,
    notInterested: 0,
    report: 0,
  };
}

function buildReactionsSignature(
  postsLength: number,
  agg: Record<ReactionFieldKey, number>,
): string {
  return [
    postsLength,
    agg.copyLink,
    agg.quote,
    agg.reply,
    agg.follow,
    agg.repost,
    agg.like,
    agg.bookmark,
  ].join(":");
}

function resolveReactionValues(
  agg: Record<ReactionFieldKey, number>,
  active: Partial<Record<ReactionFieldKey, string>>,
): Record<ReactionFieldKey, string> {
  return {
    copyLink: active.copyLink ?? String(agg.copyLink),
    mutualReply: active.mutualReply ?? String(agg.mutualReply),
    quote: active.quote ?? String(agg.quote),
    reply: active.reply ?? String(agg.reply),
    dm: active.dm ?? String(agg.dm),
    follow: active.follow ?? String(agg.follow),
    repost: active.repost ?? String(agg.repost),
    like: active.like ?? String(agg.like),
    bookmark: active.bookmark ?? String(agg.bookmark),
    notInterested: active.notInterested ?? String(agg.notInterested),
    report: active.report ?? String(agg.report),
  };
}

function computeFeedScoreFromValues(values: Record<ReactionFieldKey, string>): FeedScoreBreakdown {
  return calculateFeedScore({
    copyLink: Number(values.copyLink) || 0,
    mutualReply: Number(values.mutualReply) || 0,
    quote: Number(values.quote) || 0,
    reply: Number(values.reply) || 0,
    dm: Number(values.dm) || 0,
    follow: Number(values.follow) || 0,
    repost: Number(values.repost) || 0,
    like: Number(values.like) || 0,
    bookmark: Number(values.bookmark) || 0,
    notInterested: Number(values.notInterested) || 0,
    report: Number(values.report) || 0,
  });
}

function ReactionTileInput({
  spec,
  value,
  onFieldChange,
}: {
  readonly spec: ReactionFieldSpec;
  readonly value: string;
  readonly onFieldChange: (key: ReactionFieldKey, next: string) => void;
}) {
  const handleChange = useCallback(
    (next: string) => {
      onFieldChange(spec.key, next);
    },
    [onFieldChange, spec.key],
  );
  return (
    <Field className="space-y-1" name={spec.name}>
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>{spec.label}</FieldLabel>
      <Input
        className={`${PORCELAIN_INPUT} tnum`}
        min={0}
        onValueChange={handleChange}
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

interface ReactionOverrideState {
  readonly signature: string;
  readonly values: Partial<Record<ReactionFieldKey, string>>;
}

function useFeedScoreInputs(posts: readonly VaultLabPostDto[]) {
  const agg = useMemo(() => sumPostReactions(posts), [posts]);
  const signature = useMemo(() => buildReactionsSignature(posts.length, agg), [agg, posts.length]);
  const [overrides, setOverrides] = useState<ReactionOverrideState>({
    signature,
    values: EMPTY_OVERRIDES,
  });
  const values = useMemo(
    () =>
      resolveReactionValues(
        agg,
        overrides.signature === signature ? overrides.values : EMPTY_OVERRIDES,
      ),
    [agg, overrides, signature],
  );
  const onFieldChange = useCallback(
    (key: ReactionFieldKey, next: string) => {
      setOverrides((prev) => ({
        signature,
        values: { ...(prev.signature === signature ? prev.values : EMPTY_OVERRIDES), [key]: next },
      }));
    },
    [signature],
  );
  const score = useMemo(() => computeFeedScoreFromValues(values), [values]);
  return { values, onFieldChange, score };
}

export function DistributionUtilityCard({ posts }: { readonly posts: readonly VaultLabPostDto[] }) {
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
          {String(REACTION_WEIGHTS.notInterested)} · Report {String(REACTION_WEIGHTS.report)}.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {REACTION_FIELD_SPECS.map((spec) => (
          <ReactionTileInput
            key={spec.key}
            onFieldChange={f.onFieldChange}
            spec={spec}
            value={f.values[spec.key]}
          />
        ))}
      </div>
      <FeedScoreTiles score={f.score} />
    </section>
  );
}
