import type { XApiLedgerRow } from "../db/schema.js";
import type { XApiTrigger } from "../db/types.js";
import { isPlainRecord, readStr } from "./client-helpers.js";
import { type HttpRuntime, recordXApiLedgerEntry } from "./client-http.js";
import { loadLocalCredentials } from "./credentials.js";

export type PostTweetResult =
  | { readonly ok: true; readonly tweetId: string; readonly ledgerEntry: XApiLedgerRow }
  | {
      readonly ok: false;
      readonly mode: "missing_credentials" | "http_error";
      readonly reason?: string;
      readonly error: string;
      readonly statusCode?: number;
      readonly ledgerEntry?: XApiLedgerRow;
    };

export interface PostTweetParams {
  readonly text: string;
  readonly inReplyToTweetId?: string;
  readonly endpointLabel: string;
  readonly triggeredBy: XApiTrigger;
}

function sendTweetRequest(
  rt: HttpRuntime,
  params: PostTweetParams,
  userToken: string,
): Promise<Response> {
  const payload =
    params.inReplyToTweetId === undefined
      ? { text: params.text }
      : { text: params.text, reply: { in_reply_to_tweet_id: params.inReplyToTweetId } };
  return rt.fetchFn(`${rt.baseUrl}/tweets`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${userToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });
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
      reason: "x_api_credentials_missing",
      error:
        "Publishing via X API requires an OAuth 2.0 user access token (x_api_credentials_missing).",
    };
  }
  const timestamp = rt.currentIso();
  const response = await sendTweetRequest(rt, params, userToken);
  const ledgerEntry = recordXApiLedgerEntry(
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
