import type { AiPromptId } from "@x-guru/core";
import { hasAllKeys, requestJson } from "./api-client";
import type {
  CreateVisualAssetPayload,
  MultiplyIdeaPayload,
  MultiplyIdeaResponseDto,
  SelfQuoteDueResponseDto,
  StudioContextPromptPayload,
  StudioContextPromptResponseDto,
  SyncRepliesResponseDto,
  V2MinePayload,
  V2MineResponseDto,
  VisualAssetDto,
} from "./studio-visuals-types";

const isSingleVisualAsset = (v: unknown): v is { readonly asset: VisualAssetDto } =>
  hasAllKeys(v, ["asset"]);
const isVisualAssetsList = (v: unknown): v is { readonly assets: readonly VisualAssetDto[] } =>
  hasAllKeys(v, ["assets"]);
const isV2MineRes = (v: unknown): v is V2MineResponseDto =>
  hasAllKeys(v, [
    "totalComments",
    "clusters",
    "youForgotCount",
    "thisIsWrongCount",
    "suggestedV2Openers",
    "suggestedBridgeReply",
    "promptText",
  ]);
const isSyncRepliesRes = (v: unknown): v is SyncRepliesResponseDto => hasAllKeys(v, ["ok", "mode"]);
const isMultiplyRes = (v: unknown): v is MultiplyIdeaResponseDto => hasAllKeys(v, ["pivots"]);
const isSelfQuoteDueRes = (v: unknown): v is SelfQuoteDueResponseDto => hasAllKeys(v, ["posts"]);
const isContextPromptRes = (v: unknown): v is StudioContextPromptResponseDto =>
  hasAllKeys(v, ["pack"]);

export function fetchVisualAssets(
  postId?: string,
): Promise<{ readonly assets: readonly VisualAssetDto[] }> {
  const query =
    postId !== undefined && postId.length > 0 ? `?postId=${encodeURIComponent(postId)}` : "";
  return requestJson(`/api/studio/visual-assets${query}`, isVisualAssetsList);
}

export function createVisualAsset(
  payload: CreateVisualAssetPayload,
): Promise<{ readonly asset: VisualAssetDto }> {
  return requestJson("/api/studio/visual-assets", isSingleVisualAsset, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function mineV2PostComments(payload: V2MinePayload): Promise<V2MineResponseDto> {
  return requestJson("/api/studio/v2/mine", isV2MineRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function syncPostRepliesFromX(
  conversationId: string,
  maxResults = 40,
  dryRun = false,
): Promise<SyncRepliesResponseDto> {
  return requestJson("/api/xapi/sync/replies", isSyncRepliesRes, {
    method: "POST",
    body: JSON.stringify({ conversationId, maxResults, dryRun, triggeredBy: "manual_ui" }),
  });
}

export function multiplyIdea(payload: MultiplyIdeaPayload): Promise<MultiplyIdeaResponseDto> {
  return requestJson("/api/studio/multiply", isMultiplyRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSelfQuoteDuePosts(): Promise<SelfQuoteDueResponseDto> {
  return requestJson("/api/posts/self-quote-due", isSelfQuoteDueRes);
}

export function buildContextPrompt(
  kind: AiPromptId,
  payload: StudioContextPromptPayload,
): Promise<StudioContextPromptResponseDto> {
  return requestJson(`/api/studio/prompts/${encodeURIComponent(kind)}`, isContextPromptRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
