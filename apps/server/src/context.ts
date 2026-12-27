import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { CredentialStore } from "@earendil-works/pi-ai";
import {
  type SmallAccountAuditionStatus,
  type V2BreakoutEvaluation,
  calculateMedian,
  evaluateSmallAccountAudition,
  evaluateV2Breakout,
} from "@x-guru/core";
import { type PostRow, type XguruDatabaseHandle, openDatabase } from "@x-guru/core/db";
import {
  type CredentialsStoreOptions,
  type XApiClient,
  X_API_BASE_URL,
  createXApiClient,
} from "@x-guru/core/xapi";
import { type AgentSessionService, createAgentSessionService } from "./agent/index.js";
import { type AiRuntime, createAiRuntime } from "./ai/index.js";
import { type ServerEventBus, createServerEventBus } from "./events-bus.js";

export interface ServerContextOptions {
  readonly dbHandle?: XguruDatabaseHandle;
  readonly dbPath?: string;
  readonly dataDir?: string;
  readonly migrationsFolder?: string;
  readonly webDistDir?: string;
  readonly env?: Record<string, string | undefined>;
  readonly fetchFn?: typeof fetch;
  readonly xApiBaseUrl?: string;
  readonly now?: () => Date;
  readonly ssePollIntervalMs?: number;
  readonly credentialStore?: CredentialStore;
  readonly piAgentDir?: string;
  readonly attemptTimeoutMs?: number;
  readonly publicCallbackOrigin?: string;
  readonly agentStreamFn?: StreamFn;
  readonly skillsDir?: string;
}

export interface LiveAuditionItem {
  readonly postId: string;
  readonly bodyPreview: string;
  readonly publishedAt: string;
  readonly auditionEndsAt: string;
  readonly views: number;
  readonly audition: SmallAccountAuditionStatus;
}

export interface LiveSnapshot {
  readonly timestamp: string;
  readonly xApiEnabled: boolean;
  readonly activeAuditions: readonly LiveAuditionItem[];
  readonly breakoutAlerts: readonly V2BreakoutEvaluation[];
  readonly dailyReplyCap: {
    readonly replyDate: string;
    readonly count: number;
    readonly capStatus: "ok" | "amber" | "friction";
  };
  readonly expiredScratchCount: number;
}

export interface ServerContext {
  readonly getDb: () => XguruDatabaseHandle;
  readonly getXApi: () => XApiClient;
  readonly getAi: () => AiRuntime;
  readonly getAgent: () => AgentSessionService;
  readonly eventBus: ServerEventBus;
  readonly now: () => Date;
  readonly dataDir: string | undefined;
  readonly webDistDir: string | undefined;
  readonly env: Record<string, string | undefined> | undefined;
  readonly credOpts: CredentialsStoreOptions;
  readonly computeLiveSnapshot: () => LiveSnapshot;
  readonly emitMutation: (entity: string, action: string, id?: string) => void;
  readonly close: () => void;
}

export function computeRollingMedianViews(published: readonly PostRow[]): number {
  return calculateMedian(published.slice(0, 30).map((post) => post.views));
}

export function resolvePinnedPostText(db: XguruDatabaseHandle): string | null {
  const pinnedId = db.repos.profile.getOrCreateProfile().pinnedPostId?.trim() ?? "";
  if (pinnedId.length > 0) {
    const matched = db.repos.posts
      .listPosts()
      .find((p) => p.xPostId === pinnedId || p.id === pinnedId);
    if (matched !== undefined && matched.body.trim().length > 0) return matched.body;
  }
  const intro = db.repos.vault.getPinnedIntro();
  if (intro === undefined) return null;
  return [intro.line1Number, intro.line2Role, intro.line3Splinter, intro.line4Who]
    .filter((line) => line.trim().length > 0)
    .join("\n");
}

export function evaluatePostV2Breakout(
  post: PostRow,
  rollingMedianViews: number,
  nowMs: number,
): V2BreakoutEvaluation {
  return evaluateV2Breakout(
    {
      id: post.id,
      views: post.views,
      publishedAtMs: Date.parse(post.publishedAt ?? post.createdAt),
    },
    rollingMedianViews,
    nowMs,
  );
}

function mapActiveAuditions(
  db: XguruDatabaseHandle,
  followerCount: number,
  nowIso: string,
  nowMs: number,
): LiveAuditionItem[] {
  return db.repos.posts.listActiveAuditionPosts(nowIso).map((post) => {
    const publishedAt = post.publishedAt ?? post.createdAt;
    const audition = evaluateSmallAccountAudition(
      {
        followerCount,
        postKind: post.kind === "quote" || post.kind === "self_quote" ? "quote" : "original",
        publishedAtMs: Date.parse(publishedAt),
        homeFeedViews: post.views,
        likes: post.likes,
      },
      nowMs,
    );
    return {
      postId: post.id,
      bodyPreview: post.body.slice(0, 100),
      publishedAt,
      auditionEndsAt: post.auditionEndsAt ?? nowIso,
      views: post.views,
      audition,
    };
  });
}

function buildLiveSnapshot(db: XguruDatabaseHandle, nowDate: Date): LiveSnapshot {
  const nowIso = nowDate.toISOString();
  const nowMs = nowDate.getTime();
  const profile = db.repos.profile.getOrCreateProfile();
  const activeAuditions = mapActiveAuditions(db, profile.followerCount, nowIso, nowMs);
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedian = computeRollingMedianViews(published);
  const breakoutAlerts = published
    .map((post) => evaluatePostV2Breakout(post, rollingMedian, nowMs))
    .filter((ev) => ev.triggered && ev.urgency !== "expired_past_48h");

  return {
    timestamp: nowIso,
    xApiEnabled: profile.xApiEnabled,
    activeAuditions,
    breakoutAlerts,
    dailyReplyCap: db.repos.engagement.getDailyReplyCount(nowIso.slice(0, 10)),
    expiredScratchCount: db.repos.posts.listExpiredScratchPosts(nowIso).length,
  };
}

function openContextDb(options: ServerContextOptions): XguruDatabaseHandle {
  const env =
    options.dataDir === undefined
      ? options.env
      : { ...options.env, XGURU_DATA_DIR: options.dataDir };
  return openDatabase({
    dbPath: options.dbPath,
    migrationsFolder: options.migrationsFolder,
    env,
  });
}

export function resolveSafeXApiBaseUrl(
  explicitUrl?: string,
  env?: Record<string, string | undefined>,
): string {
  const sourceEnv = env ?? process.env;
  const candidate = (explicitUrl ?? sourceEnv["XGURU_X_API_BASE_URL"])?.trim();
  if (candidate === undefined || candidate.length === 0) {
    return X_API_BASE_URL;
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return X_API_BASE_URL;
  }
  if (
    parsed.username.length > 0 ||
    parsed.password.length > 0 ||
    parsed.search.length > 0 ||
    parsed.hash.length > 0
  ) {
    return X_API_BASE_URL;
  }
  const isOfficial =
    parsed.protocol === "https:" && parsed.hostname === "api.x.com" && parsed.port === "";
  const isLoopback =
    parsed.protocol === "http:" &&
    (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost");
  return isOfficial || isLoopback ? parsed.toString().replace(/\/+$/u, "") : X_API_BASE_URL;
}

function buildLazyClients(
  options: ServerContextOptions,
  credOpts: CredentialsStoreOptions,
  getDb: () => XguruDatabaseHandle,
  nowFn: () => Date,
) {
  let xApiClient: XApiClient | null = null;
  let aiRuntime: AiRuntime | null = null;
  const xApiBaseUrl = resolveSafeXApiBaseUrl(options.xApiBaseUrl, options.env);
  return {
    getXApi: (): XApiClient => {
      xApiClient ??= createXApiClient({
        handle: getDb(),
        ...credOpts,
        fetchFn: options.fetchFn,
        baseUrl: xApiBaseUrl,
        now: nowFn,
      });
      return xApiClient;
    },
    getAi: (): AiRuntime => {
      aiRuntime ??= createAiRuntime({
        dataDir: options.dataDir,
        env: options.env,
        credentialStore: options.credentialStore,
        piAgentDir: options.piAgentDir,
        now: nowFn,
        attemptTimeoutMs: options.attemptTimeoutMs,
        publicCallbackOrigin: options.publicCallbackOrigin,
      });
      return aiRuntime;
    },
    closeAi: (): void => {
      if (aiRuntime !== null) {
        aiRuntime.close();
        aiRuntime = null;
      }
    },
  };
}

export function createServerContext(options: ServerContextOptions = {}): ServerContext {
  const nowFn = options.now ?? (() => new Date());
  const credOpts: CredentialsStoreOptions = { dataDir: options.dataDir, env: options.env };
  let dbHandle: XguruDatabaseHandle | null = options.dbHandle ?? null;
  const ownsDb = options.dbHandle === undefined;

  const getDb = (): XguruDatabaseHandle => {
    dbHandle ??= openContextDb(options);
    return dbHandle;
  };
  const { getXApi, getAi, closeAi } = buildLazyClients(options, credOpts, getDb, nowFn);
  const eventBus = createServerEventBus({
    getSqlite: () => dbHandle?.sqlite ?? null,
    now: nowFn,
    pollIntervalMs: options.ssePollIntervalMs,
  });
  let agentService: AgentSessionService | null = null;
  const ctx: ServerContext = {
    getDb,
    getXApi,
    getAi,
    getAgent: () =>
      (agentService ??= createAgentSessionService(ctx, {
        streamFn: options.agentStreamFn,
        skillsDir: options.skillsDir,
      })),
    eventBus,
    now: nowFn,
    dataDir: options.dataDir,
    webDistDir: options.webDistDir,
    env: options.env,
    credOpts,
    computeLiveSnapshot: () => buildLiveSnapshot(getDb(), nowFn()),
    emitMutation: (entity, action, id) => {
      eventBus.publish("db.changed", { source: "in_process", entity, action, id: id ?? null });
    },
    close: () => {
      agentService?.close();
      agentService = null;
      closeAi();
      eventBus.close();
      if (ownsDb && dbHandle !== null) {
        dbHandle.close();
        dbHandle = null;
      }
    },
  };
  return ctx;
}
