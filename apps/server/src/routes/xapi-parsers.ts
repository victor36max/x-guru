import { X_API_TRIGGERS, type XApiTrigger } from "@x-guru/core";
import type { EstimateOperationInput, NicheSearchMode, XApiOperationKind } from "@x-guru/core/xapi";
import {
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  parseEnum,
  parseRequiredEnum,
} from "../http-utils.js";

const OPERATIONS: readonly XApiOperationKind[] = [
  "get_profile",
  "get_user_posts",
  "search_moving_trains",
  "get_post_replies",
  "sync_profile_and_posts",
  "publish_post",
];

export const NICHE_SEARCH_MODES: readonly NicheSearchMode[] = ["moving_trains", "winning_shapes"];

export function parseSyncOpts(body: Record<string, unknown>) {
  return {
    maxResults: asOptNumber(body, "maxResults"),
    dryRun: asOptBoolean(body, "dryRun"),
    forceRefresh: asOptBoolean(body, "forceRefresh"),
    triggeredBy:
      parseEnum(asOptString(body, "triggeredBy"), X_API_TRIGGERS, "triggeredBy") ?? "manual_ui",
  } satisfies {
    readonly maxResults?: number;
    readonly dryRun?: boolean;
    readonly forceRefresh?: boolean;
    readonly triggeredBy: XApiTrigger;
  };
}

export function parseEstimateBody(body: Record<string, unknown>): EstimateOperationInput {
  return {
    operation: parseRequiredEnum(
      asRequiredString(body, "operation"),
      OPERATIONS,
      "X API operation",
    ),
    handle: asOptString(body, "handle"),
    userId: asOptString(body, "userId"),
    query: asOptString(body, "query"),
    mode: parseEnum(asOptString(body, "mode"), NICHE_SEARCH_MODES, "search mode"),
    minFaves: asOptNumber(body, "minFaves"),
    conversationId: asOptString(body, "conversationId"),
    maxResults: asOptNumber(body, "maxResults"),
    hasReply: asOptBoolean(body, "hasReply"),
    forceRefresh: asOptBoolean(body, "forceRefresh"),
  };
}
