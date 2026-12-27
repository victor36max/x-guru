import {
  ACCOUNT_STAGES,
  type AvailabilityWindow,
  type ByokLlmConfig,
  PLAN_TIERS,
  TOPIC_PILLAR_CATEGORIES,
  auditStrangerPosts,
  deriveStageTier,
  evaluateMutualCircle,
  scanBioAndPinnedLinks,
} from "@x-guru/core";
import type { TopicPillarInput, UpdateProfileInput } from "@x-guru/core/db";
import {
  type ByokSecretCredentials,
  type XApiCredentials,
  getCredentialsStatus,
  saveLocalCredentials,
} from "@x-guru/core/xapi";
import { Hono } from "hono";
import {
  type ServerContext,
  computeRollingMedianViews,
  resolvePinnedPostText,
} from "../context.js";
import {
  ValidationError,
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  handleRouteError,
  isPlainRecord,
  jsonValidator,
  parseEnum,
} from "../http-utils.js";

export interface SetTopicsRequest {
  readonly topics: readonly TopicPillarInput[];
}

export interface SaveCredentialsRequest {
  readonly xapi?: XApiCredentials;
  readonly byok?: ByokSecretCredentials;
}

function parseByokConfig(raw: unknown): ByokLlmConfig | null | undefined {
  if (raw === undefined || raw === null) {
    return raw;
  }
  if (!isPlainRecord(raw)) {
    throw new ValidationError("byokLlmConfigJson must be an object or null.");
  }
  const provider = asOptString(raw, "provider");
  const model = asOptString(raw, "model");
  if (provider === undefined || model === undefined) {
    throw new ValidationError("byokLlmConfigJson requires provider and model.");
  }
  const rawBaseUrl = asOptString(raw, "baseUrl");
  return rawBaseUrl !== undefined && rawBaseUrl.trim().length > 0
    ? { provider, model, baseUrl: rawBaseUrl.trim() }
    : { provider, model };
}

function parseAvailabilityWindows(raw: unknown): AvailabilityWindow[] | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!Array.isArray(raw)) {
    throw new ValidationError("availabilityWindowsJson must be an array.");
  }
  const windows: AvailabilityWindow[] = [];
  for (const item of raw as readonly unknown[]) {
    if (!isPlainRecord(item)) {
      continue;
    }
    const label = asOptString(item, "label");
    const startTime = asOptString(item, "startTime");
    const durationMinutes = asOptNumber(item, "durationMinutes");
    if (label !== undefined && startTime !== undefined && durationMinutes !== undefined) {
      windows.push({ label, startTime, durationMinutes });
    }
  }
  return windows;
}

function parseTopicInputs(raw: unknown): TopicPillarInput[] {
  if (!Array.isArray(raw)) {
    throw new ValidationError("topics must be an array of 1..3 pillars.");
  }
  const pillars: TopicPillarInput[] = [];
  for (const item of raw as readonly unknown[]) {
    if (!isPlainRecord(item)) {
      continue;
    }
    const slot = asOptNumber(item, "slot");
    if (slot === 1 || slot === 2 || slot === 3) {
      pillars.push({
        slot,
        label: asOptString(item, "label") ?? "",
        category:
          parseEnum(asOptString(item, "category"), TOPIC_PILLAR_CATEGORIES, "topic category") ??
          "custom",
      });
    }
  }
  return pillars;
}

function buildProfilePatch(body: Record<string, unknown>): UpdateProfileInput {
  return {
    handle: asOptString(body, "handle"),
    planTier: parseEnum(asOptString(body, "planTier"), PLAN_TIERS, "planTier"),
    followerCount: asOptNumber(body, "followerCount"),
    followingCount: asOptNumber(body, "followingCount"),
    verifiedFollowerCount: asOptNumber(body, "verifiedFollowerCount"),
    bio: asOptString(body, "bio"),
    avatarPath: asNullableString(body, "avatarPath"),
    pinnedPostId: asNullableString(body, "pinnedPostId"),
    offlineAnchor: asOptString(body, "offlineAnchor"),
    currentStage: parseEnum(asOptString(body, "currentStage"), ACCOUNT_STAGES, "currentStage"),
    xApiEnabled: asOptBoolean(body, "xApiEnabled"),
    dailyCreditBudget: asOptNumber(body, "dailyCreditBudget"),
    byokLlmConfigJson: parseByokConfig(body["byokLlmConfigJson"]),
    availabilityWindowsJson: parseAvailabilityWindows(body["availabilityWindowsJson"]),
  };
}

function pickOptFields<K extends string>(
  raw: Record<string, unknown>,
  keys: readonly K[],
): Partial<Record<K, string>> {
  const result: Partial<Record<K, string>> = {};
  for (const key of keys) {
    const value = asOptString(raw, key);
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

const XAPI_CRED_KEYS = [
  "bearerToken",
  "oauthAccessToken",
  "apiKey",
  "apiSecret",
  "accessToken",
  "accessTokenSecret",
] as const;

const BYOK_CRED_KEYS = ["grokApiKey", "claudeApiKey", "openaiApiKey", "geminiApiKey"] as const;

function parseCredentialsBody(body: Record<string, unknown>): SaveCredentialsRequest {
  const xapiRec = isPlainRecord(body["xapi"]) ? body["xapi"] : undefined;
  const byokRec = isPlainRecord(body["byok"]) ? body["byok"] : undefined;
  return {
    xapi: xapiRec === undefined ? undefined : pickOptFields(xapiRec, XAPI_CRED_KEYS),
    byok: byokRec === undefined ? undefined : pickOptFields(byokRec, BYOK_CRED_KEYS),
  };
}

function buildProfilePayload(ctx: ServerContext) {
  const db = ctx.getDb();
  const profile = db.repos.profile.getOrCreateProfile();
  const credentials = getCredentialsStatus(ctx.credOpts);
  const lastXSyncAt = profile.lastXSyncAt;
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedianViews = computeRollingMedianViews(published);
  const sfAudit = auditStrangerPosts(published.slice(0, 10).map((post) => post.body));
  const mutualStats = db.repos.engagement.getMutualCircleStats(ctx.now().toISOString());
  const mutualCircle = evaluateMutualCircle({
    mutualCount: mutualStats.mutualCount,
    activeWeeklyMutuals: mutualStats.activeWeeklyMutuals,
    followingCount: profile.followingCount,
  });
  const pinnedPostText = resolvePinnedPostText(db);
  const linkScan = scanBioAndPinnedLinks({
    bioText: profile.bio,
    pinnedPostText,
  });
  return {
    profile,
    topics: db.repos.profile.listTopicPillars({ activeOnly: true }),
    credentials,
    xApiConfigured: credentials.hasXApiBearerToken || credentials.hasXApiUserToken,
    hasSyncedProfile: lastXSyncAt !== null,
    lastXSyncAt,
    stageTier: deriveStageTier(profile.followerCount),
    mutualCircle,
    pinnedPostText,
    linkScan,
    syncStats: {
      recentPostsCount: published.length,
      rollingMedianViews,
      sfAudit: {
        total: sfAudit.total,
        strangerCount: sfAudit.strangerCount,
        friendCount: sfAudit.friendCount,
        strangerRatio: sfAudit.strangerRatio,
      },
    },
  };
}

export function createProfileRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/", (c) => c.json(buildProfilePayload(ctx), 200))
    .patch("/", jsonValidator<UpdateProfileInput>(buildProfilePatch), (c) => {
      try {
        const profile = ctx.getDb().repos.profile.updateProfile(c.req.valid("json"));
        ctx.emitMutation("account_profile", "update", profile.id);
        return c.json({ profile }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .put(
      "/topics",
      jsonValidator<SetTopicsRequest, TopicPillarInput[]>((body) =>
        parseTopicInputs(body["topics"]),
      ),
      (c) => {
        try {
          const topics = ctx.getDb().repos.profile.setTopicPillars(c.req.valid("json"));
          ctx.emitMutation("topic_pillars", "replace");
          return c.json({ topics }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .put("/credentials", jsonValidator<SaveCredentialsRequest>(parseCredentialsBody), (c) => {
      try {
        saveLocalCredentials(c.req.valid("json"), ctx.credOpts);
        return c.json({ credentials: getCredentialsStatus(ctx.credOpts) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
