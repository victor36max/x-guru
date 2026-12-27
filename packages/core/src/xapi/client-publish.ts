import type { PostRow, XApiLedgerRow } from "../db/schema.js";
import type { XApiTrigger } from "../db/types.js";
import { verifyHumanPublishConfirmationToken } from "./client-helpers.js";
import type { HttpRuntime } from "./client-http.js";
import { executePostTweet } from "./client-post.js";
import { buildOfflinePublishPack, buildReplyIntentUrl } from "./intents.js";
import type {
  OfflinePublishPack,
  PublishGatedPostData,
  PublishGatedPostInput,
  ReplyPublishFailure,
  XApiCallEstimate,
  XApiFailureResult,
  XApiResult,
} from "./types.js";

function validateHitlPublish(
  post: PostRow | undefined,
  input: PublishGatedPostInput,
):
  | { readonly ok: true; readonly post: PostRow; readonly replyText: string | null }
  | XApiFailureResult {
  if (post === undefined) {
    return { ok: false, mode: "gate_rejected", error: `Post ${input.postId} not found.` };
  }
  const effectiveReply =
    input.replyText === undefined
      ? (post.splitLinkReply ?? post.seededFirstComment)
      : input.replyText;
  if (!input.gatePassed || !post.gatePassed) {
    return {
      ok: false,
      mode: "gate_rejected",
      error:
        "Publish blocked: post must pass the 60-second 5-Check Publish Gate (gate_passed: true).",
    };
  }
  if (!input.readAloudConfirmed || !post.readAloudConfirmed) {
    return {
      ok: false,
      mode: "gate_rejected",
      error: "Publish blocked: read-aloud confirmation is required before publishing.",
    };
  }
  if (
    !verifyHumanPublishConfirmationToken(
      input.humanConfirmationToken,
      post.id,
      post.body,
      effectiveReply,
    )
  ) {
    return {
      ok: false,
      mode: "gate_rejected",
      error:
        "Publish blocked: missing or invalid human confirmation token for the exact post + Reply #1 copy.",
    };
  }
  const trimmedReply =
    effectiveReply !== null && effectiveReply.trim().length > 0 ? effectiveReply.trim() : null;
  return { ok: true, post, replyText: trimmedReply };
}

function buildOfflinePublishFailure(
  rt: HttpRuntime,
  post: PostRow,
  input: PublishGatedPostInput,
  estimate: XApiCallEstimate,
  offlinePack: OfflinePublishPack,
): XApiFailureResult {
  const updatedPost =
    input.confirmLocalPublishWhenOffline === false
      ? post
      : rt.handle.repos.posts.publishPost(post.id, { publishedAt: rt.currentIso() });
  return {
    ok: false,
    mode: "offline",
    error:
      "X API Master Toggle is OFF (Local Mode). Zero outbound requests made — use x.com/intent or Copy.",
    estimate,
    fallback: {
      mode: "offline",
      xApiEnabled: false,
      reason: "x_api_toggle_off",
      intentUrl: offlinePack.mainIntentUrl,
      publishPack: offlinePack,
      instructions:
        updatedPost.status === "published"
          ? `${offlinePack.instructions} Local 2-hour Audition timer started.`
          : offlinePack.instructions,
    },
  };
}

async function postOptionalReply(
  rt: HttpRuntime,
  replyText: string | null,
  parentTweetId: string,
  triggeredBy: XApiTrigger,
  ledgerEntries: XApiLedgerRow[],
): Promise<{
  readonly replyXPostId: string | null;
  readonly replyError: ReplyPublishFailure | null;
}> {
  if (replyText === null || parentTweetId.length === 0) {
    return { replyXPostId: null, replyError: null };
  }
  const replyRes = await executePostTweet(rt, {
    text: replyText,
    inReplyToTweetId: parentTweetId,
    endpointLabel: "/tweets (reply #1)",
    triggeredBy,
  });
  if (replyRes.ok) {
    ledgerEntries.push(replyRes.ledgerEntry);
    return { replyXPostId: replyRes.tweetId, replyError: null };
  }
  if (replyRes.ledgerEntry !== undefined) {
    ledgerEntries.push(replyRes.ledgerEntry);
  }
  const fallbackReplyIntentUrl = buildReplyIntentUrl({
    inReplyTo: parentTweetId,
    text: replyText,
  });
  return {
    replyXPostId: null,
    replyError: {
      mode: replyRes.mode,
      error: replyRes.error,
      statusCode: replyRes.statusCode,
      fallbackReplyIntentUrl,
      copyReplyText: replyText,
      instructions: `Main post published (${parentTweetId}), but Reply #1 failed (${replyRes.error}). Post Reply #1 manually via the reply intent URL or copied text.`,
    },
  };
}

function buildMainFailure(
  mainRes: Extract<Awaited<ReturnType<typeof executePostTweet>>, { readonly ok: false }>,
  estimate: XApiCallEstimate,
): XApiFailureResult {
  return {
    ok: false,
    mode: mainRes.mode,
    reason: mainRes.reason,
    error: mainRes.error,
    statusCode: mainRes.statusCode,
    estimate,
    ledgerEntries: mainRes.ledgerEntry === undefined ? [] : [mainRes.ledgerEntry],
  };
}

async function publishLivePair(
  rt: HttpRuntime,
  post: PostRow,
  replyText: string | null,
  triggeredBy: XApiTrigger,
  estimate: XApiCallEstimate,
  offlinePack: OfflinePublishPack,
): Promise<XApiResult<PublishGatedPostData>> {
  const mainRes = await executePostTweet(rt, {
    text: post.body,
    endpointLabel: "/tweets",
    triggeredBy,
  });
  if (!mainRes.ok) {
    return buildMainFailure(mainRes, estimate);
  }
  const ledgerEntries: XApiLedgerRow[] = [mainRes.ledgerEntry];
  const { replyXPostId, replyError } = await postOptionalReply(
    rt,
    replyText,
    mainRes.tweetId,
    triggeredBy,
    ledgerEntries,
  );
  const published = rt.handle.repos.posts.publishPost(post.id, {
    publishedAt: rt.currentIso(),
    xPostId: mainRes.tweetId.length > 0 ? mainRes.tweetId : null,
  });
  const nextPack =
    replyError?.fallbackReplyIntentUrl === undefined
      ? offlinePack
      : { ...offlinePack, replyIntentUrl: replyError.fallbackReplyIntentUrl };
  return {
    ok: true,
    mode: "live",
    data: {
      post: published,
      xPostId: published.xPostId,
      replyXPostId,
      partialFailure: replyError !== null,
      replyError,
      offlinePack: nextPack,
    },
    ledgerEntries,
    estimate,
  };
}

export function runGatedPublish(
  rt: HttpRuntime,
  input: PublishGatedPostInput,
  buildEstimate: (hasReply: boolean) => XApiCallEstimate,
): Promise<XApiResult<PublishGatedPostData>> {
  const checked = validateHitlPublish(rt.handle.repos.posts.getPost(input.postId), input);
  if (!checked.ok) {
    return Promise.resolve(checked);
  }
  const { post, replyText } = checked;
  const offlinePack = buildOfflinePublishPack({
    mainPost: post.body,
    replyText,
    quotePostUrl:
      post.quotedXPostId === null ? null : `https://x.com/i/status/${post.quotedXPostId}`,
  });
  const estimate = buildEstimate(replyText !== null);

  if (!estimate.xApiEnabled) {
    return Promise.resolve(buildOfflinePublishFailure(rt, post, input, estimate, offlinePack));
  }
  if (!estimate.withinBudget) {
    return Promise.resolve({
      ok: false,
      mode: "budget_exceeded",
      error: estimate.blockedReason ?? "Daily X API credit budget exceeded.",
      estimate,
    });
  }
  return publishLivePair(
    rt,
    post,
    replyText,
    input.triggeredBy ?? "manual_ui",
    estimate,
    offlinePack,
  );
}
