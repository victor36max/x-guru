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
  UpdateVisualAssetPayload,
  V2MinePayload,
  V2MineResponseDto,
  VisualAssetDto,
} from "./studio-visuals-types";

const isVisualAssetsList = (v: unknown): v is { readonly assets: readonly VisualAssetDto[] } =>
  hasAllKeys(v, ["assets"]);
const isSingleVisualAsset = (v: unknown): v is { readonly asset: VisualAssetDto } =>
  hasAllKeys(v, ["asset"]);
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
const isLinkMinesRes = (v: unknown): v is { readonly mines: readonly unknown[] } =>
  hasAllKeys(v, ["mines"]);
const isSyncRepliesRes = (v: unknown): v is SyncRepliesResponseDto => hasAllKeys(v, ["ok", "mode"]);
const isMultiplyRes = (v: unknown): v is MultiplyIdeaResponseDto => hasAllKeys(v, ["pivots"]);
const isSelfQuoteDueRes = (v: unknown): v is SelfQuoteDueResponseDto => hasAllKeys(v, ["posts"]);
const isContextPromptRes = (v: unknown): v is StudioContextPromptResponseDto =>
  hasAllKeys(v, ["pack"]);

export function fetchVisualAssets(
  postId?: string,
): Promise<{ readonly assets: readonly VisualAssetDto[] }> {
  const query = postId === undefined ? "" : `?postId=${encodeURIComponent(postId)}`;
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

export function patchVisualAsset(
  assetId: string,
  payload: UpdateVisualAssetPayload,
): Promise<{ readonly asset: VisualAssetDto }> {
  return requestJson(
    `/api/studio/visual-assets/${encodeURIComponent(assetId)}`,
    isSingleVisualAsset,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function mineV2PostComments(payload: V2MinePayload): Promise<V2MineResponseDto> {
  return requestJson("/api/studio/v2/mine", isV2MineRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function linkV2CommentMines(
  sourcePostId: string,
  v2PostId: string,
): Promise<{ readonly mines: readonly unknown[] }> {
  return requestJson(
    `/api/posts/${encodeURIComponent(sourcePostId)}/comment-mines/link-v2`,
    isLinkMinesRes,
    {
      method: "POST",
      body: JSON.stringify({ v2PostId }),
    },
  );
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
