import { and, count, desc, eq, gte, like, lt, sql } from "drizzle-orm";
import type { XguruDb } from "../migrate.js";
import {
  type HealthAuditRow,
  type OffPlatformConversionRow,
  type XApiLedgerRow,
  healthAudits,
  offPlatformConversions,
  xApiLedger,
} from "../schema.js";
import type {
  CreatorStudioState,
  HealthAuditStep,
  PlanTier,
  ShadowbanAuditState,
  XApiTrigger,
} from "../types.js";
import { requireRow } from "./errors.js";
import { extractUtcDate, newId, nowIso, todayUtcDate } from "./utils.js";

export interface CreateHealthAuditInput {
  auditDate?: string;
  planTier: PlanTier;
  hasLabelsOrNotices: boolean;
  medianViewsPerPost: number;
  engagementRatePct: number;
  nonFollowerRepliesPresent: boolean;
  profileVisitsWeekly: number;
  profileVisitsGrowing: boolean;
  newFollowersWeekly: number;
  followersRisingWeekly: boolean;
  firstFailingStep: HealthAuditStep;
  shadowbanStepsJson: ShadowbanAuditState;
  creatorStudioJson: CreatorStudioState;
  notes?: string | null;
}

export interface LogOffPlatformConversionInput {
  sourcePostId?: string | null;
  destinationUrl: string;
  utmCampaign?: string | null;
  clicks?: number;
  signups?: number;
  revenueUsd?: number;
  notes?: string | null;
  recordedAt?: string;
}

export interface RecordXApiCallInput {
  endpoint: string;
  method?: string;
  estimatedUnits?: number;
  cacheHit?: boolean;
  triggeredBy: XApiTrigger;
  statusCode?: number | null;
  timestamp?: string;
  ledgerDate?: string;
}

function createHealthAuditRow(db: XguruDb, input: CreateHealthAuditInput): HealthAuditRow {
  const timestamp = nowIso();
  return requireRow(
    db
      .insert(healthAudits)
      .values({
        id: newId(),
        auditDate: input.auditDate ?? todayUtcDate(),
        planTier: input.planTier,
        hasLabelsOrNotices: input.hasLabelsOrNotices,
        medianViewsPerPost: input.medianViewsPerPost,
        engagementRatePct: input.engagementRatePct,
        nonFollowerRepliesPresent: input.nonFollowerRepliesPresent,
        profileVisitsWeekly: input.profileVisitsWeekly,
        profileVisitsGrowing: input.profileVisitsGrowing,
        newFollowersWeekly: input.newFollowersWeekly,
        followersRisingWeekly: input.followersRisingWeekly,
        firstFailingStep: input.firstFailingStep,
        shadowbanStepsJson: input.shadowbanStepsJson,
        creatorStudioJson: input.creatorStudioJson,
        notes: input.notes ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "HEALTH_AUDIT_CREATE_FAILED",
    "Failed to create health audit.",
  );
}

function logOffPlatformConversionRow(
  db: XguruDb,
  input: LogOffPlatformConversionInput,
): OffPlatformConversionRow {
  const timestamp = nowIso();
  return requireRow(
    db
      .insert(offPlatformConversions)
      .values({
        id: newId(),
        sourcePostId: input.sourcePostId ?? null,
        destinationUrl: input.destinationUrl,
        utmCampaign: input.utmCampaign ?? null,
        clicks: input.clicks ?? 0,
        signups: input.signups ?? 0,
        revenueUsd: input.revenueUsd ?? 0,
        notes: input.notes ?? null,
        recordedAt: input.recordedAt ?? timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "CONVERSION_LOG_FAILED",
    "Failed to log off-platform conversion.",
  );
}

function recordXApiCallRow(db: XguruDb, input: RecordXApiCallInput): XApiLedgerRow {
  const timestamp = input.timestamp ?? nowIso();
  const ledgerDate = input.ledgerDate ?? extractUtcDate(timestamp);
  return requireRow(
    db
      .insert(xApiLedger)
      .values({
        id: newId(),
        ledgerDate,
        endpoint: input.endpoint,
        method: input.method ?? "GET",
        estimatedUnits: input.estimatedUnits ?? 1,
        cacheHit: input.cacheHit ?? false,
        triggeredBy: input.triggeredBy,
        statusCode: input.statusCode ?? null,
        timestamp,
      })
      .returning()
      .get(),
    "X_API_LEDGER_FAILED",
    "Failed to record X API ledger entry.",
  );
}

function getDailyXApiUsageSummary(db: XguruDb, ledgerDate: string = todayUtcDate()) {
  const totals = db
    .select({
      totalCalls: count(),
      cacheHits: sql<number>`coalesce(sum(case when ${xApiLedger.cacheHit} = 1 then 1 else 0 end), 0)`,
      billedUnits: sql<number>`coalesce(sum(case when ${xApiLedger.cacheHit} = 0 then ${xApiLedger.estimatedUnits} else 0 end), 0)`,
    })
    .from(xApiLedger)
    .where(eq(xApiLedger.ledgerDate, ledgerDate))
    .get();

  const totalCalls = totals?.totalCalls ?? 0;
  const cacheHits = totals?.cacheHits ?? 0;
  const billedUnits = totals?.billedUnits ?? 0;

  return { ledgerDate, totalCalls, billedCalls: totalCalls - cacheHits, cacheHits, billedUnits };
}

function getLastProfileSyncTimestamp(db: XguruDb): string | null {
  const row = db
    .select({ timestamp: xApiLedger.timestamp })
    .from(xApiLedger)
    .where(
      and(
        like(xApiLedger.endpoint, "/users/by/username/%"),
        gte(xApiLedger.statusCode, 200),
        lt(xApiLedger.statusCode, 300),
      ),
    )
    .orderBy(desc(xApiLedger.timestamp))
    .limit(1)
    .get();
  return row?.timestamp ?? null;
}

export function createHealthLedgerRepository(db: XguruDb) {
  return {
    createHealthAudit: (input: CreateHealthAuditInput) => createHealthAuditRow(db, input),
    listHealthAudits: (limit = 20) =>
      db
        .select()
        .from(healthAudits)
        .orderBy(desc(healthAudits.auditDate), desc(healthAudits.createdAt))
        .limit(limit)
        .all(),
    getLatestHealthAudit: () =>
      db
        .select()
        .from(healthAudits)
        .orderBy(desc(healthAudits.auditDate), desc(healthAudits.createdAt))
        .limit(1)
        .get(),
    logOffPlatformConversion: (input: LogOffPlatformConversionInput) =>
      logOffPlatformConversionRow(db, input),
    listOffPlatformConversions: (sourcePostId?: string) =>
      sourcePostId === undefined
        ? db
            .select()
            .from(offPlatformConversions)
            .orderBy(desc(offPlatformConversions.recordedAt))
            .all()
        : db
            .select()
            .from(offPlatformConversions)
            .where(eq(offPlatformConversions.sourcePostId, sourcePostId))
            .orderBy(desc(offPlatformConversions.recordedAt))
            .all(),
    recordXApiCall: (input: RecordXApiCallInput) => recordXApiCallRow(db, input),
    getDailyXApiUsage: (ledgerDate?: string) => getDailyXApiUsageSummary(db, ledgerDate),
    getLastProfileSyncAt: () => getLastProfileSyncTimestamp(db),
    listXApiLedger: (ledgerDate?: string) =>
      ledgerDate === undefined
        ? db.select().from(xApiLedger).orderBy(desc(xApiLedger.timestamp)).all()
        : db
            .select()
            .from(xApiLedger)
            .where(eq(xApiLedger.ledgerDate, ledgerDate))
            .orderBy(desc(xApiLedger.timestamp))
            .all(),
  };
}
