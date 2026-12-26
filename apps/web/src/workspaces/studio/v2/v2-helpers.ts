import {
  V2_SAME_DAY_WINDOW_HOURS,
  V2_WARM_TTL_HOURS,
  type V2BreakoutEvaluation,
  calculateMedian,
  evaluateV2Breakout,
} from "@x-guru/core";
import type { PostDto, V2CommentInputDto } from "../../../lib";

export const SAMPLE_V2_COMMENTS = [
  "@alex_dev: You forgot to include SQLite WAL checkpoint size limits!",
  "@maya_ships: This is wrong because busy_timeout matters more than journal mode on busy reads.",
  "@sam_ops: What about single-writer lock contention on Electron + CLI?",
  "@nina_builds: Our startup hit a 14GB WAL file last month before we added passive checkpoints.",
].join("\n");

export const DEFAULT_V2_OPENERS: readonly string[] = [
  "Read every comment. Added everything you said was missing.",
  "V2, full edition. Read every reply under the first one and fixed the gaps.",
  "You asked for the missing half. Added it below.",
];

export interface BreakoutCandidate {
  readonly post: PostDto;
  readonly evaluation: V2BreakoutEvaluation;
}

export function findBreakoutCandidates(
  allPosts: readonly PostDto[],
  nowMs: number,
): {
  readonly rollingMedian: number;
  readonly publishedPosts: readonly PostDto[];
  readonly breakouts: readonly BreakoutCandidate[];
} {
  const publishedPosts = allPosts.filter((p) => p.status === "published");
  const rollingMedian = calculateMedian(publishedPosts.slice(0, 30).map((p) => p.views));
  const v2Parents = new Set(
    allPosts.filter((p) => p.kind === "v2" && p.parentPostId !== null).map((p) => p.parentPostId),
  );
  const breakouts: BreakoutCandidate[] = [];
  for (const post of publishedPosts) {
    const publishedAtMs = Date.parse(post.publishedAt ?? post.createdAt);
    if (Number.isNaN(publishedAtMs)) {
      continue;
    }
    const evaluation = evaluateV2Breakout(
      {
        id: post.id,
        views: post.views,
        publishedAtMs,
        v2Published: v2Parents.has(post.id),
      },
      rollingMedian,
      nowMs,
    );
    if (evaluation.triggered) {
      breakouts.push({ post, evaluation });
    }
  }
  return { rollingMedian, publishedPosts, breakouts };
}

export function parsePastedComments(raw: string): readonly V2CommentInputDto[] {
  return raw
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const match = /^@([a-zA-Z0-9_]+)\s*:\s*(.+)$/u.exec(line);
      if (match !== null) {
        return { authorHandle: match[1], text: (match[2] ?? "").trim() };
      }
      return { text: line };
    });
}

export function formatElapsedCountdown(elapsedHours: number): {
  readonly elapsedLabel: string;
  readonly sameDayRemainingLabel: string;
  readonly warmTtlRemainingLabel: string;
  readonly statusTone: "green" | "amber" | "scarlet";
} {
  const safeHours = Math.max(0, elapsedHours);
  const totalElapsedMins = Math.floor(safeHours * 60 + 1e-9);
  const wholeHours = Math.floor(totalElapsedMins / 60);
  const mins = totalElapsedMins % 60;
  const elapsedLabel = `${String(wholeHours)}h ${String(mins).padStart(2, "0")}m since V1`;

  const remSameDay = Math.max(0, V2_SAME_DAY_WINDOW_HOURS - safeHours);
  const remSameDayMins = Math.floor(remSameDay * 60 + 1e-9);
  const remSdH = Math.floor(remSameDayMins / 60);
  const remSdM = remSameDayMins % 60;
  const sameDayRemainingLabel =
    remSameDay > 0
      ? `${String(remSdH)}h ${String(remSdM).padStart(2, "0")}m left in 24h same-day window`
      : "24h same-day window elapsed";

  const remWarm = Math.max(0, V2_WARM_TTL_HOURS - safeHours);
  const remWH = Math.floor(remWarm);
  const warmTtlRemainingLabel =
    remWarm > 0 ? `${String(remWH)}h left in 48h warm TTL` : "Past 48h For You TTL";

  const statusTone = remSameDay > 0 ? "green" : remWarm > 0 ? "amber" : "scarlet";
  return { elapsedLabel, sameDayRemainingLabel, warmTtlRemainingLabel, statusTone };
}

export function buildV1ToV2BridgeIntentUrl(v1XPostId: string | null, replyText: string): string {
  const params = new URLSearchParams();
  if (v1XPostId !== null && v1XPostId.trim().length > 0) {
    params.set("in_reply_to", v1XPostId.trim());
  }
  if (replyText.trim().length > 0) {
    params.set("text", replyText.trim());
  }
  return `https://x.com/intent/tweet?${params.toString()}`;
}
