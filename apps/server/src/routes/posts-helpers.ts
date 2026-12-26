import {
  HOOK_ARCHETYPE_IDS,
  POST_KINDS,
  POST_SHAPES,
  POST_STATUSES,
  SF_GRADES,
  splitExternalLinks,
} from "@x-guru/core";
import type {
  CreateScratchPostInput,
  HookCandidateInput,
  UpdatePostInput,
  UpdatePostMetricsInput,
} from "@x-guru/core/db";
import {
  ValidationError,
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  isPlainRecord,
  parseEnum,
  parseNullableEnum,
} from "../http-utils.js";

export interface CreatePostRequest extends CreateScratchPostInput {
  readonly autoSplitLinks?: boolean;
}

export interface UpsertHooksRequest {
  readonly candidates: readonly HookCandidateInput[];
}

export interface LinkCommentMinesV2Request {
  readonly v2PostId: string;
}

export function parsePostStatusFilter(raw: string | undefined) {
  return parseEnum(raw, POST_STATUSES, "post status");
}

export function buildCreatePostInput(body: Record<string, unknown>): CreateScratchPostInput {
  const rawBody = asOptString(body, "body") ?? "";
  const split = asOptBoolean(body, "autoSplitLinks") === true ? splitExternalLinks(rawBody) : null;
  const finalBody = split !== null && split.hasLinks ? split.mainPost : rawBody;
  const splitReply =
    asNullableString(body, "splitLinkReply") ??
    (split !== null && split.hasLinks ? split.replyText : null);

  return {
    kind: parseEnum(asOptString(body, "kind"), POST_KINDS, "post kind"),
    shape: parseNullableEnum(asNullableString(body, "shape"), POST_SHAPES, "post shape"),
    topicPillarId: asNullableString(body, "topicPillarId"),
    storyId: asNullableString(body, "storyId"),
    hookArchetype: parseNullableEnum(
      asNullableString(body, "hookArchetype"),
      HOOK_ARCHETYPE_IDS,
      "hook archetype",
    ),
    starterId: asNullableString(body, "starterId"),
    parentPostId: asNullableString(body, "parentPostId"),
    seriesName: asNullableString(body, "seriesName"),
    seriesPart: body["seriesPart"] === null ? null : asOptNumber(body, "seriesPart"),
    rawDraft: asOptString(body, "rawDraft") ?? rawBody,
    body: finalBody,
    seededFirstComment: asNullableString(body, "seededFirstComment"),
    splitLinkReply: splitReply,
    deliberateOmission: asNullableString(body, "deliberateOmission"),
    sendabilityWho: asNullableString(body, "sendabilityWho"),
    sendabilityWhy: asNullableString(body, "sendabilityWhy"),
    numericQaVerified: asOptBoolean(body, "numericQaVerified"),
    quotedXPostId: asNullableString(body, "quotedXPostId"),
  };
}

export function buildUpdatePostInput(body: Record<string, unknown>): UpdatePostInput {
  const rawStatus = asOptString(body, "status");
  const status = rawStatus === "scratch_24h" || rawStatus === "archived" ? rawStatus : undefined;
  return {
    kind: parseEnum(asOptString(body, "kind"), POST_KINDS, "post kind"),
    shape: parseNullableEnum(asNullableString(body, "shape"), POST_SHAPES, "post shape"),
    topicPillarId: asNullableString(body, "topicPillarId"),
    storyId: asNullableString(body, "storyId"),
    hookArchetype: parseNullableEnum(
      asNullableString(body, "hookArchetype"),
      HOOK_ARCHETYPE_IDS,
      "hook archetype",
    ),
    starterId: asNullableString(body, "starterId"),
    seriesName: asNullableString(body, "seriesName"),
    seriesPart: body["seriesPart"] === null ? null : asOptNumber(body, "seriesPart"),
    v2BridgeReplyId: asNullableString(body, "v2BridgeReplyId"),
    rawDraft: asOptString(body, "rawDraft"),
    body: asOptString(body, "body"),
    seededFirstComment: asNullableString(body, "seededFirstComment"),
    splitLinkReply: asNullableString(body, "splitLinkReply"),
    deliberateOmission: asNullableString(body, "deliberateOmission"),
    sendabilityWho: asNullableString(body, "sendabilityWho"),
    sendabilityWhy: asNullableString(body, "sendabilityWhy"),
    sfGrade: parseNullableEnum(asNullableString(body, "sfGrade"), SF_GRADES, "sfGrade"),
    numericQaVerified: asOptBoolean(body, "numericQaVerified"),
    quotedXPostId: asNullableString(body, "quotedXPostId"),
    isResurrectionCandidate: asOptBoolean(body, "isResurrectionCandidate"),
    status,
  };
}

export function parseHookCandidatesInput(raw: unknown): HookCandidateInput[] {
  if (!Array.isArray(raw)) {
    throw new ValidationError("candidates must be an array of 1..5 hook candidates.");
  }
  const items: HookCandidateInput[] = [];
  for (const entry of raw as readonly unknown[]) {
    if (!isPlainRecord(entry)) {
      continue;
    }
    const slot = asOptNumber(entry, "slot");
    if (slot === 1 || slot === 2 || slot === 3 || slot === 4 || slot === 5) {
      items.push({
        slot,
        text: asOptString(entry, "text") ?? "",
        archetype: parseNullableEnum(
          asNullableString(entry, "archetype"),
          HOOK_ARCHETYPE_IDS,
          "hook archetype",
        ),
        selected: asOptBoolean(entry, "selected"),
        redTeamNotes: asNullableString(entry, "redTeamNotes"),
      });
    }
  }
  return items;
}

export function buildMetricsInput(body: Record<string, unknown>): UpdatePostMetricsInput {
  return {
    views: asOptNumber(body, "views"),
    followerImpressions: asOptNumber(body, "followerImpressions"),
    nonFollowerImpressions: asOptNumber(body, "nonFollowerImpressions"),
    qualifiedImpressions: asOptNumber(body, "qualifiedImpressions"),
    profileVisits: asOptNumber(body, "profileVisits"),
    copyLinks: asOptNumber(body, "copyLinks"),
    likes: asOptNumber(body, "likes"),
    replies: asOptNumber(body, "replies"),
    reposts: asOptNumber(body, "reposts"),
    quotes: asOptNumber(body, "quotes"),
    bookmarks: asOptNumber(body, "bookmarks"),
    followsAttributed: asOptNumber(body, "followsAttributed"),
    isResurrectionCandidate: asOptBoolean(body, "isResurrectionCandidate"),
  };
}
