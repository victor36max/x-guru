import type { PostStatus } from "@x-guru/core";
import { hasAllKeys, requestJson } from "./api-client";
import type {
  BilingualCleanPayload,
  BilingualCleanResponseDto,
  CreateIntroPayload,
  CreateIntroResponseDto,
  CreatePostPayload,
  FiveChecksGatePayload,
  FiveChecksGateResponseDto,
  HookCandidateDto,
  HookCandidateInputDto,
  IntroVersionDto,
  IntrosResponseDto,
  PostDetailsResponseDto,
  PostDto,
  PublishPostPayload,
  PublishPostResponseDto,
  QueuePostResponseDto,
  UpdateIntroMetricsPayload,
  UpdatePostPayload,
} from "./studio-types";

const isPostsList = (v: unknown): v is { readonly posts: readonly PostDto[] } =>
  hasAllKeys(v, ["posts"]);
const isSinglePost = (v: unknown): v is { readonly post: PostDto } => hasAllKeys(v, ["post"]);
const isPostDetails = (v: unknown): v is PostDetailsResponseDto => hasAllKeys(v, ["post", "hooks"]);
const isDeleteRes = (v: unknown): v is { readonly deleted: boolean; readonly id: string } =>
  hasAllKeys(v, ["deleted", "id"]);
const isHooksRes = (v: unknown): v is { readonly hooks: readonly HookCandidateDto[] } =>
  hasAllKeys(v, ["hooks"]);
const isHookSingleRes = (v: unknown): v is { readonly hook: HookCandidateDto } =>
  hasAllKeys(v, ["hook"]);
const isGateRes = (v: unknown): v is FiveChecksGateResponseDto =>
  hasAllKeys(v, ["post", "gateResult", "humanConfirmationToken"]);
const isQueueRes = (v: unknown): v is QueuePostResponseDto =>
  hasAllKeys(v, ["post", "spacing", "xApiEnabled", "offlinePack"]);
const isPublishRes = (v: unknown): v is PublishPostResponseDto => hasAllKeys(v, ["mode"]);
const isIntrosRes = (v: unknown): v is IntrosResponseDto => hasAllKeys(v, ["pinned", "versions"]);
const isCreateIntroRes = (v: unknown): v is CreateIntroResponseDto =>
  hasAllKeys(v, ["intro", "validation"]);
const isSingleIntroRes = (v: unknown): v is { readonly intro: IntroVersionDto } =>
  hasAllKeys(v, ["intro"]);
const isBilingualRes = (v: unknown): v is BilingualCleanResponseDto =>
  hasAllKeys(v, ["rawText", "cleanedText", "wordDiff", "slopAudit", "mode"]);

export function fetchPosts(status?: PostStatus): Promise<{ readonly posts: readonly PostDto[] }> {
  const query = status === undefined ? "" : `?status=${encodeURIComponent(status)}`;
  return requestJson(`/api/posts${query}`, isPostsList);
}

export function fetchPostDetails(postId: string): Promise<PostDetailsResponseDto> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}`, isPostDetails);
}

export function createPost(payload: CreatePostPayload): Promise<{ readonly post: PostDto }> {
  return requestJson("/api/posts", isSinglePost, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function patchPost(
  postId: string,
  payload: UpdatePostPayload,
): Promise<{ readonly post: PostDto }> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}`, isSinglePost, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deletePost(
  postId: string,
): Promise<{ readonly deleted: boolean; readonly id: string }> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}`, isDeleteRes, {
    method: "DELETE",
  });
}

export function upsertPostHooks(
  postId: string,
  candidates: readonly HookCandidateInputDto[],
): Promise<{ readonly hooks: readonly HookCandidateDto[] }> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}/hooks`, isHooksRes, {
    method: "PUT",
    body: JSON.stringify({ candidates }),
  });
}

export function selectPostHook(
  postId: string,
  slot: 1 | 2 | 3 | 4 | 5,
): Promise<{ readonly hook: HookCandidateDto }> {
  return requestJson(
    `/api/posts/${encodeURIComponent(postId)}/hooks/${String(slot)}/select`,
    isHookSingleRes,
    { method: "POST" },
  );
}

export function submitPostGate(
  postId: string,
  payload: FiveChecksGatePayload,
): Promise<FiveChecksGateResponseDto> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}/gate`, isGateRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function queuePostSpacing(
  postId: string,
  scheduledFor: string,
): Promise<QueuePostResponseDto> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}/queue`, isQueueRes, {
    method: "POST",
    body: JSON.stringify({ scheduledFor }),
  });
}

export function publishPost(
  postId: string,
  payload: PublishPostPayload,
): Promise<PublishPostResponseDto> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}/publish`, isPublishRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchIntros(): Promise<IntrosResponseDto> {
  return requestJson("/api/vault/intros", isIntrosRes);
}

export function createIntroVersion(payload: CreateIntroPayload): Promise<CreateIntroResponseDto> {
  return requestJson("/api/vault/intros", isCreateIntroRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function pinIntroVersion(introId: string): Promise<{ readonly intro: IntroVersionDto }> {
  return requestJson(`/api/vault/intros/${encodeURIComponent(introId)}/pin`, isSingleIntroRes, {
    method: "POST",
  });
}

export function patchIntroMetrics(
  introId: string,
  payload: UpdateIntroMetricsPayload,
): Promise<{ readonly intro: IntroVersionDto }> {
  return requestJson(`/api/vault/intros/${encodeURIComponent(introId)}/metrics`, isSingleIntroRes, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function cleanBilingualDraft(
  payload: BilingualCleanPayload,
): Promise<BilingualCleanResponseDto> {
  return requestJson("/api/studio/bilingual/clean", isBilingualRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
