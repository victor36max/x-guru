import type { XguruDatabaseHandle } from "../db/client.js";
import type { XApiLedgerRow } from "../db/schema.js";
import type { XApiTrigger } from "../db/types.js";
import type { XApiResponseCache } from "./cache.js";
import {
  type EstimateOperationInput,
  buildPlannedEndpoints,
  isPlainRecord,
  readStr,
} from "./client-helpers.js";
import { type CredentialsStoreOptions, loadLocalCredentials } from "./credentials.js";
import type { XApiCallEstimate, XApiRequestOptions, XApiResult } from "./types.js";

export interface HttpRuntime {
  readonly handle: XguruDatabaseHandle;
  readonly cache: XApiResponseCache;
  readonly fetchFn: typeof fetch;
  readonly baseUrl: string;
  readonly credOpts: CredentialsStoreOptions;
  readonly currentIso: () => string;
}

export function buildXApiEstimate(
  rt: HttpRuntime,
  input: EstimateOperationInput,
): XApiCallEstimate {
  const profile = rt.handle.repos.profile.getOrCreateProfile();
  const usageToday = rt.handle.repos.operations.getDailyXApiUsage(rt.currentIso().slice(0, 10));
  const endpoints = buildPlannedEndpoints(input, rt.cache, rt.currentIso());
  const estimatedCalls = endpoints.length;
  const estimatedUnits = endpoints.reduce((sum, ep) => sum + ep.estimatedUnits, 0);
  const cacheHits = endpoints.filter((ep) => ep.cached).length;
  const billableCalls = estimatedCalls - cacheHits;
  const billableUnits = endpoints
    .filter((ep) => !ep.cached)
    .reduce((sum, ep) => sum + ep.estimatedUnits, 0);
  const remainingBudget = Math.max(0, profile.dailyCreditBudget - usageToday.billedUnits);
  const withinBudget = billableUnits <= remainingBudget;
  const budgetError = withinBudget
    ? null
    : `Daily X API credit budget exceeded (${String(usageToday.billedUnits)}/${String(profile.dailyCreditBudget)} units used).`;
  const blockedReason = profile.xApiEnabled
    ? budgetError
    : "X API Master Toggle is OFF (Local Mode). Enable manual sync to fetch.";
  return {
    operation: input.operation,
    xApiEnabled: profile.xApiEnabled,
    estimatedCalls,
    estimatedUnits,
    cacheHits,
    billableCalls,
    billableUnits,
    dailyBudget: profile.dailyCreditBudget,
    usedUnitsToday: usageToday.billedUnits,
    remainingBudget,
    withinBudget,
    endpoints,
    blockedReason,
  };
}

export function guardXApiOperation(
  estimate: XApiCallEstimate,
  options: XApiRequestOptions,
  fallbackIntentUrl?: string,
  fallbackInstructions = "X API Master Toggle is OFF (Local Mode). Use manual paste, CSV/Archive import, or x.com/intent.",
): XApiResult<never> | null {
  if (options.dryRun === true) {
    return {
      ok: false,
      mode: "dry_run",
      error: "Dry-run estimate only; no outbound X API calls were executed.",
      estimate,
    };
  }
  if (!estimate.xApiEnabled) {
    return {
      ok: false,
      mode: "offline",
      error: "X API Master Toggle is OFF (Local Mode). Zero outbound requests made.",
      estimate,
      fallback: {
        mode: "offline",
        xApiEnabled: false,
        reason: "x_api_toggle_off",
        intentUrl: fallbackIntentUrl,
        instructions: fallbackInstructions,
      },
    };
  }
  if (!estimate.withinBudget) {
    return {
      ok: false,
      mode: "budget_exceeded",
      error: estimate.blockedReason ?? "Daily X API credit budget exceeded.",
      estimate,
    };
  }
  return null;
}

function recordLedger(
  rt: HttpRuntime,
  endpoint: string,
  method: "GET" | "POST",
  cacheHit: boolean,
  triggeredBy: XApiTrigger,
  statusCode: number,
  timestamp: string,
): XApiLedgerRow {
  return rt.handle.repos.operations.recordXApiCall({
    endpoint,
    method,
    estimatedUnits: 1,
    cacheHit,
    triggeredBy,
    statusCode,
    timestamp,
    ledgerDate: timestamp.slice(0, 10),
  });
}

function tryCachedGet<T>(
  rt: HttpRuntime,
  params: CachedGetParams<T>,
  timestamp: string,
): XApiResult<T> | null {
  const cached = rt.cache.get<unknown>(params.cacheKey, timestamp);
  if (cached === null) {
    return null;
  }
  const entry = recordLedger(
    rt,
    params.endpoint,
    "GET",
    true,
    params.triggeredBy,
    cached.statusCode,
    timestamp,
  );
  return {
    ok: true,
    mode: "cache",
    data: params.parse(cached.payload),
    ledgerEntries: [entry],
    estimate: params.estimate,
  };
}

interface CachedGetParams<T> {
  readonly endpoint: string;
  readonly urlPath: string;
  readonly cacheKey: string;
  readonly ttlSeconds: number;
  readonly triggeredBy: XApiTrigger;
  readonly forceRefresh: boolean;
  readonly estimate: XApiCallEstimate;
  readonly parse: (raw: unknown) => T;
}

async function fetchAndCacheGet<T>(
  rt: HttpRuntime,
  params: CachedGetParams<T>,
  token: string,
  timestamp: string,
): Promise<XApiResult<T>> {
  const response = await rt.fetchFn(`${rt.baseUrl}${params.urlPath}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const entry = recordLedger(
    rt,
    params.endpoint,
    "GET",
    false,
    params.triggeredBy,
    response.status,
    timestamp,
  );
  if (!response.ok) {
    return {
      ok: false,
      mode: "http_error",
      error: `X API GET ${params.endpoint} failed with HTTP ${String(response.status)}.`,
      statusCode: response.status,
      estimate: params.estimate,
      ledgerEntries: [entry],
    };
  }
  const rawBody: unknown = await response.json();
  rt.cache.set(
    params.cacheKey,
    params.endpoint,
    rawBody,
    response.status,
    params.ttlSeconds,
    timestamp,
  );
  return {
    ok: true,
    mode: "live",
    data: params.parse(rawBody),
    ledgerEntries: [entry],
    estimate: params.estimate,
  };
}

export function executeCachedGet<T>(
  rt: HttpRuntime,
  params: CachedGetParams<T>,
): Promise<XApiResult<T>> {
  const timestamp = rt.currentIso();
  if (!params.forceRefresh) {
    const hit = tryCachedGet(rt, params, timestamp);
    if (hit !== null) {
      return Promise.resolve(hit);
    }
  }
  const creds = loadLocalCredentials(rt.credOpts);
  const token = creds.xapi?.bearerToken ?? creds.xapi?.oauthAccessToken;
  if (token === undefined || token.length === 0) {
    return Promise.resolve({
      ok: false,
      mode: "missing_credentials",
      error: "No X API bearer/OAuth token configured in ~/.x-guru/credentials.json.",
      estimate: params.estimate,
    });
  }
  return fetchAndCacheGet(rt, params, token, timestamp);
}

export type PostTweetResult =
  | { readonly ok: true; readonly tweetId: string; readonly ledgerEntry: XApiLedgerRow }
  | {
      readonly ok: false;
      readonly mode: "missing_credentials" | "http_error";
      readonly error: string;
      readonly statusCode?: number;
      readonly ledgerEntry?: XApiLedgerRow;
    };

interface PostTweetParams {
  readonly text: string;
  readonly inReplyToTweetId?: string;
  readonly endpointLabel: string;
  readonly triggeredBy: XApiTrigger;
}

export async function executePostTweet(
  rt: HttpRuntime,
  params: PostTweetParams,
): Promise<PostTweetResult> {
  const creds = loadLocalCredentials(rt.credOpts);
  const userToken = creds.xapi?.oauthAccessToken ?? creds.xapi?.accessToken;
  if (userToken === undefined || userToken.length === 0) {
    return {
      ok: false,
      mode: "missing_credentials",
      error: "Publishing via X API requires an OAuth 2.0 user access token in credentials.json.",
    };
  }
  const timestamp = rt.currentIso();
  const payload =
    params.inReplyToTweetId === undefined
      ? { text: params.text }
      : { text: params.text, reply: { in_reply_to_tweet_id: params.inReplyToTweetId } };
  const headers = {
    Authorization: `Bearer ${userToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const response = await rt.fetchFn(`${rt.baseUrl}/tweets`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const ledgerEntry = recordLedger(
    rt,
    params.endpointLabel,
    "POST",
    false,
    params.triggeredBy,
    response.status,
    timestamp,
  );
  if (!response.ok) {
    return {
      ok: false,
      mode: "http_error",
      error: `X API POST /tweets failed with HTTP ${String(response.status)}.`,
      statusCode: response.status,
      ledgerEntry,
    };
  }
  const rawJson: unknown = await response.json();
  const data = isPlainRecord(rawJson) && isPlainRecord(rawJson["data"]) ? rawJson["data"] : null;
  return { ok: true, tweetId: data === null ? "" : readStr(data, "id"), ledgerEntry };
}
