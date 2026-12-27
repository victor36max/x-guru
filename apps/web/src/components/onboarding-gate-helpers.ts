import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type StageTier, auditStrangerPosts, calculateMedian, deriveStageTier } from "@x-guru/core";
import {
  type ProfileSyncStatsDto,
  type XApiSyncProfileResponseDto,
  queryKeys,
  saveCredentials,
  syncXApiProfile,
  toggleXApi,
} from "../lib";

export interface SyncedOnboardingSnapshot {
  readonly handle: string;
  readonly name: string;
  readonly bio: string;
  readonly followersCount: number;
  readonly followingCount: number;
  readonly pinnedTweetId: string | null;
  readonly pinnedPostText?: string | null;
  readonly verified: boolean;
  readonly verifiedType: string | null;
  readonly recentPostsCount: number;
  readonly rollingMedianViews: number;
  readonly sfAudit: ProfileSyncStatsDto["sfAudit"];
  readonly stageTier: StageTier;
}

export function buildSyncedSnapshot(
  data: NonNullable<XApiSyncProfileResponseDto["data"]>,
): SyncedOnboardingSnapshot {
  const posts = data.importedPosts.posts;
  const pinnedTweetId = data.profile.pinnedTweetId?.trim() ?? "";
  const pinnedPostText =
    pinnedTweetId.length > 0
      ? (posts.find((post) => post.xPostId === pinnedTweetId || post.id === pinnedTweetId)?.body ??
        null)
      : null;
  const sf = auditStrangerPosts(posts.slice(0, 10).map((post) => post.body));
  const rollingMedianViews = calculateMedian(posts.slice(0, 30).map((post) => post.views));
  return {
    handle: data.profile.username,
    name: data.profile.name,
    bio: data.profile.description,
    followersCount: data.profile.followersCount,
    followingCount: data.profile.followingCount,
    pinnedTweetId: data.profile.pinnedTweetId,
    pinnedPostText,
    verified: data.profile.verified,
    verifiedType: data.profile.verifiedType,
    recentPostsCount: posts.length,
    rollingMedianViews,
    sfAudit: {
      total: sf.total,
      strangerCount: sf.strangerCount,
      friendCount: sf.friendCount,
      strangerRatio: sf.strangerRatio,
    },
    stageTier: deriveStageTier(data.profile.followersCount),
  };
}

export function formatVerifiedBadge(verified: boolean, verifiedType: string | null): string {
  if (verifiedType !== null && verifiedType.trim().length > 0) {
    const normalized = verifiedType.toLowerCase();
    if (normalized === "blue") {
      return "X Premium Verified";
    }
    return `Verified (${verifiedType})`;
  }
  return verified ? "Verified" : "Unverified / Free";
}

export function formatSfRatioLabel(sfAudit: ProfileSyncStatsDto["sfAudit"]): string {
  if (sfAudit.total === 0) {
    return "No recent posts";
  }
  const pct = Math.round(sfAudit.strangerRatio * 100);
  return `${String(sfAudit.strangerCount)} S / ${String(sfAudit.friendCount)} F (${String(pct)}%)`;
}

export function formatLastSyncTimestamp(iso: string | null | undefined): string {
  if (iso === undefined || iso === null || iso.trim().length === 0) {
    return "Not synced yet";
  }
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return iso;
  }
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function normalizeOnboardingHandle(raw: string): string {
  return raw.trim().replace(/^@+/u, "");
}

export function formatSyncFailureMessage(response: XApiSyncProfileResponseDto): string {
  if (response.mode === "missing_credentials") {
    return "X API Bearer Token is missing. Paste a valid Bearer Token from the X Developer Portal and try again.";
  }
  if (response.mode === "budget_exceeded") {
    return response.error ?? "Daily X API credit budget reached. Raise the budget in Settings.";
  }
  if (response.error !== undefined && response.error.includes("429")) {
    return "X API rate limit reached (HTTP 429). Wait a moment or check your developer tier, then retry.";
  }
  if (
    response.error !== undefined &&
    (response.error.includes("401") || response.error.includes("403"))
  ) {
    return "X API rejected that Bearer Token (HTTP 401/403). Check your token in X Developer Portal and retry.";
  }
  return (
    response.error ?? "Could not sync X profile. Check your Bearer Token and @handle, then retry."
  );
}

export interface OnboardingSyncInput {
  readonly bearerToken: string;
  readonly handle: string;
  readonly hasExistingCredentials: boolean;
  readonly xApiEnabled: boolean;
}

export interface OnboardingSyncCallbacks {
  readonly onSyncStart: () => void;
  readonly onSynced: (snapshot: SyncedOnboardingSnapshot) => void;
  readonly onError: (message: string) => void;
}

export function useOnboardingSyncMutation(callbacks: OnboardingSyncCallbacks) {
  const queryClient = useQueryClient();

  return useMutation({
    onMutate: () => {
      callbacks.onSyncStart();
    },
    mutationFn: async (input: OnboardingSyncInput): Promise<SyncedOnboardingSnapshot> => {
      const cleanHandle = normalizeOnboardingHandle(input.handle);
      if (cleanHandle.length === 0) {
        throw new Error("Enter your X @handle before syncing.");
      }
      const cleanToken = input.bearerToken.trim();
      if (cleanToken.length === 0 && !input.hasExistingCredentials) {
        throw new Error("Paste your X API v2 Bearer Token before syncing.");
      }
      if (cleanToken.length > 0) {
        await saveCredentials({ xapi: { bearerToken: cleanToken } });
      }
      if (!input.xApiEnabled) {
        await toggleXApi(true);
      }
      const res = await syncXApiProfile(cleanHandle, 20, false, true);
      if (!res.ok || res.data === undefined) {
        throw new Error(formatSyncFailureMessage(res));
      }
      return buildSyncedSnapshot(res.data);
    },
    onSuccess: (snapshot) => {
      callbacks.onSynced(snapshot);
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
      void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
      void queryClient.invalidateQueries({ queryKey: queryKeys.postsPublished });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      callbacks.onError(err instanceof Error ? err.message : "Could not sync your X profile.");
    },
  });
}
