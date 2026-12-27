import type {
  AccountProfileDto,
  CredentialsStatusDto,
  DailySprintDto,
  HealthHistoryResponseDto,
  LiveSnapshotDto,
  LogQuickReplyPayload,
  LogQuickReplyResponseDto,
  ProfileAuditPayload,
  ProfileAuditResponseDto,
  ProfileResponseDto,
  QuestListResponseDto,
  SaveCredentialsPayload,
  SaveHealthAuditPayload,
  SaveHealthAuditResponseDto,
  StartersResponseDto,
  StoriesResponseDto,
  TodayResponseDto,
  UpdatePostMetricsPayload,
  UpdateProfilePayload,
  UpdateQuestDayPayload,
  UpdateSprintPayload,
  XApiCallEstimateDto,
  XApiStatusDto,
  XApiSyncProfileResponseDto,
} from "./api-types";

export const queryKeys = {
  profile: ["profile"] as const,
  xapiStatus: ["xapi", "status"] as const,
  today: ["today"] as const,
  todayQuest: ["today", "quest"] as const,
  liveSnapshot: ["events", "snapshot"] as const,
  starters: ["studio", "starters"] as const,
  stories: ["vault", "stories"] as const,
  interviews: ["vault", "interviews"] as const,
  intros: ["vault", "intros"] as const,
  postsPublished: ["posts", "published"] as const,
  postsAll: ["posts", "all"] as const,
  resurrection: ["posts", "resurrection"] as const,
  matrix: ["lab", "matrix"] as const,
  batches: ["lab", "batches"] as const,
  repairRows: ["lab", "repair"] as const,
  experiments: ["lab", "experiments"] as const,
  healthHistory: ["lab", "health"] as const,
  radarReplies: ["radar", "replies"] as const,
  radarCrm: ["radar", "crm"] as const,
  radarTriage: ["radar", "triage"] as const,
  publishedPosts: ["posts", "published"] as const,
  posts: ["posts"] as const,
  conversions: ["lab", "conversions"] as const,
  crm: ["radar", "crm"] as const,
  visualAssets: ["studio", "visual-assets"] as const,
  selfQuoteDue: ["posts", "self-quote-due"] as const,
};

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function hasAllKeys(
  value: unknown,
  keys: readonly string[],
): value is Record<string, unknown> {
  return isRecord(value) && keys.every((key) => key in value);
}

export async function requestJson<T>(
  url: string,
  guard: (value: unknown) => value is T,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(url, { ...init, headers });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const serverMessage =
      isRecord(payload) && typeof payload["error"] === "string"
        ? payload["error"]
        : `Request failed with status ${String(response.status)}`;
    throw new ApiRequestError(serverMessage, response.status);
  }
  if (!guard(payload)) {
    throw new ApiRequestError("Unexpected server response shape.", response.status);
  }
  return payload;
}

const isProfileResponse = (v: unknown): v is ProfileResponseDto =>
  hasAllKeys(v, ["profile", "topics", "credentials"]);
const isProfilePatch = (v: unknown): v is { readonly profile: AccountProfileDto } =>
  hasAllKeys(v, ["profile"]);
const isCredentialsPatch = (v: unknown): v is { readonly credentials: CredentialsStatusDto } =>
  hasAllKeys(v, ["credentials"]);
const isXApiStatus = (v: unknown): v is XApiStatusDto =>
  hasAllKeys(v, ["xApiEnabled", "dailyCreditBudget", "usageToday"]);
const isToggleRes = (
  v: unknown,
): v is { readonly xApiEnabled: boolean; readonly status: XApiStatusDto } =>
  hasAllKeys(v, ["xApiEnabled", "status"]);
const isEstimate = (v: unknown): v is XApiCallEstimateDto =>
  hasAllKeys(v, ["estimatedCalls", "billableUnits", "endpoints"]);
const isSyncRes = (v: unknown): v is XApiSyncProfileResponseDto => hasAllKeys(v, ["ok", "mode"]);
const isCacheRes = (v: unknown): v is { readonly removed: number; readonly mode: string } =>
  hasAllKeys(v, ["removed", "mode"]);
const isTodayRes = (v: unknown): v is TodayResponseDto =>
  hasAllKeys(v, ["sprint", "questSummary", "live"]);
const isTodayQuestRes = (v: unknown): v is QuestListResponseDto =>
  hasAllKeys(v, ["summary", "days"]);
const isSprintRes = (v: unknown): v is { readonly sprint: DailySprintDto } =>
  hasAllKeys(v, ["sprint"]);
const isQuestDayRes = (
  v: unknown,
): v is { readonly day: { readonly dayNumber: number; readonly status: string } } =>
  hasAllKeys(v, ["day"]);
const isLogReplyRes = (v: unknown): v is LogQuickReplyResponseDto =>
  hasAllKeys(v, ["dailyCount", "capStatus"]);
const isUpdateMetricsRes = (v: unknown): v is { readonly post: { readonly id: string } } =>
  hasAllKeys(v, ["post"]);
const isDeletePostRes = (v: unknown): v is { readonly deleted: boolean; readonly id: string } =>
  hasAllKeys(v, ["deleted", "id"]);
const isLiveSnap = (v: unknown): v is LiveSnapshotDto =>
  hasAllKeys(v, ["xApiEnabled", "activeAuditions", "dailyReplyCap"]);
const isStartersRes = (v: unknown): v is StartersResponseDto => hasAllKeys(v, ["starters"]);
const isStoriesRes = (v: unknown): v is StoriesResponseDto => hasAllKeys(v, ["stories"]);
const isProfileAuditRes = (v: unknown): v is ProfileAuditResponseDto =>
  hasAllKeys(v, ["passed", "score", "checks"]);
const isSaveHealthRes = (v: unknown): v is SaveHealthAuditResponseDto =>
  hasAllKeys(v, ["audit", "healthReport"]);
const isHealthHistoryRes = (v: unknown): v is HealthHistoryResponseDto =>
  hasAllKeys(v, ["latest", "history"]);

export function fetchProfile(): Promise<ProfileResponseDto> {
  return requestJson("/api/profile", isProfileResponse);
}

export function patchProfile(
  payload: UpdateProfilePayload,
): Promise<{ readonly profile: AccountProfileDto }> {
  return requestJson("/api/profile", isProfilePatch, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function saveCredentials(
  payload: SaveCredentialsPayload,
): Promise<{ readonly credentials: CredentialsStatusDto }> {
  return requestJson("/api/profile/credentials", isCredentialsPatch, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function fetchXApiStatus(): Promise<XApiStatusDto> {
  return requestJson("/api/xapi/status", isXApiStatus);
}

export function toggleXApi(
  enabled: boolean,
): Promise<{ readonly xApiEnabled: boolean; readonly status: XApiStatusDto }> {
  return requestJson("/api/xapi/toggle", isToggleRes, {
    method: "PUT",
    body: JSON.stringify({ enabled }),
  });
}

export function estimateXApiSync(handle: string, maxResults = 10): Promise<XApiCallEstimateDto> {
  return requestJson("/api/xapi/estimate", isEstimate, {
    method: "POST",
    body: JSON.stringify({ operation: "sync_profile_and_posts", handle, maxResults }),
  });
}

export function syncXApiProfile(
  handle: string,
  maxResults = 10,
  dryRun = false,
  forceRefresh = false,
): Promise<XApiSyncProfileResponseDto> {
  return requestJson("/api/xapi/sync/profile", isSyncRes, {
    method: "POST",
    body: JSON.stringify({ handle, maxResults, dryRun, forceRefresh, triggeredBy: "manual_ui" }),
  });
}

export function clearXApiCache(
  mode: "all" | "expired" = "all",
): Promise<{ readonly removed: number; readonly mode: string }> {
  return requestJson(`/api/xapi/cache?mode=${encodeURIComponent(mode)}`, isCacheRes, {
    method: "DELETE",
  });
}

export function fetchToday(): Promise<TodayResponseDto> {
  return requestJson("/api/today", isTodayRes);
}

export function fetchTodayQuest(): Promise<QuestListResponseDto> {
  return requestJson("/api/today/quest", isTodayQuestRes);
}

export function patchTodaySprint(
  patch: UpdateSprintPayload,
): Promise<{ readonly sprint: DailySprintDto }> {
  return requestJson("/api/today/sprint", isSprintRes, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function addTomorrowLine(line: string): Promise<{ readonly sprint: DailySprintDto }> {
  return requestJson("/api/today/tomorrow-lines", isSprintRes, {
    method: "POST",
    body: JSON.stringify({ line }),
  });
}

export function patchQuestDay(
  dayNumber: number,
  payload: UpdateQuestDayPayload,
): Promise<{ readonly day: { readonly dayNumber: number; readonly status: string } }> {
  return requestJson(`/api/today/quest/${String(dayNumber)}`, isQuestDayRes, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function logQuickReply(payload: LogQuickReplyPayload): Promise<LogQuickReplyResponseDto> {
  return requestJson("/api/radar/replies/log", isLogReplyRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePostMetrics(
  postId: string,
  payload: UpdatePostMetricsPayload,
): Promise<{ readonly post: { readonly id: string } }> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}/metrics`, isUpdateMetricsRes, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deletePost(
  postId: string,
): Promise<{ readonly deleted: boolean; readonly id: string }> {
  return requestJson(`/api/posts/${encodeURIComponent(postId)}`, isDeletePostRes, {
    method: "DELETE",
  });
}

export function fetchLiveSnapshot(): Promise<LiveSnapshotDto> {
  return requestJson("/api/events/snapshot", isLiveSnap);
}

export function fetchStarters(): Promise<StartersResponseDto> {
  return requestJson("/api/studio/starters", isStartersRes);
}

export function fetchStories(): Promise<StoriesResponseDto> {
  return requestJson("/api/vault/stories", isStoriesRes);
}

export function runProfileAudit(payload: ProfileAuditPayload): Promise<ProfileAuditResponseDto> {
  return requestJson("/api/vault/profile-audit", isProfileAuditRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function saveHealthAudit(
  payload: SaveHealthAuditPayload,
): Promise<SaveHealthAuditResponseDto> {
  return requestJson("/api/lab/health", isSaveHealthRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchHealthHistory(): Promise<HealthHistoryResponseDto> {
  return requestJson("/api/lab/health", isHealthHistoryRes);
}

export * from "./api-vault-lab";
