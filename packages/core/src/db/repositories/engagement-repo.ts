import { and, count, desc, eq, gte, isNull, or, sql } from "drizzle-orm";
import {
  REPLY_CAP_HARD_LIMIT,
  REPLY_CAP_WARNING,
  type ReplyCapStatus,
  evaluateReplyCap,
} from "../../rules/writing/replies-cap.js";
import { type XguruDb, type XguruTransaction, writeTransaction } from "../migrate.js";
import { type AudienceCrmRow, type ReplyLogRow, audienceCrm, replyLog } from "../schema.js";
import type { CriticTriageBucket, ReplyScaffoldId } from "../types.js";
import { requireEntity, requireRow } from "./errors.js";
import { getMutualCircleStatsRow } from "./engagement-mutuals.js";
import { extractUtcDate, newId, normalizeHandle, nowIso, todayUtcDate } from "./utils.js";

export { REPLY_CAP_HARD_LIMIT, REPLY_CAP_WARNING, type ReplyCapStatus };
export const DAILY_REPLY_WARNING_THRESHOLD = REPLY_CAP_WARNING;
export const DAILY_REPLY_CAP = REPLY_CAP_HARD_LIMIT;

export interface LogReplyInput {
  targetHandle: string;
  targetXPostId?: string | null;
  targetPostUrl?: string | null;
  replyBody: string;
  scaffoldUsed?: ReplyScaffoldId | null;
  isMutual?: boolean;
  isStrangerRoom?: boolean;
  isMovingTrain?: boolean;
  criticTriageBucket?: CriticTriageBucket | null;
  sourcePostId?: string | null;
  dwellSeconds?: number | null;
  repliedAt?: string;
  replyDate?: string;
}

export interface LogReplyResult {
  reply: ReplyLogRow;
  crmContact: AudienceCrmRow | null;
  dailyCount: number;
  capStatus: ReplyCapStatus;
}

export interface UpsertCrmContactInput {
  handle: string;
  displayName?: string | null;
  isMutual?: boolean;
  isDailyReplyTarget?: boolean;
  topicPillarId?: string | null;
  buildingWhatNotes?: string;
}

function resolveCapStatus(dailyCount: number): ReplyCapStatus {
  return evaluateReplyCap(dailyCount).status;
}

function upsertCrmInteraction(
  tx: XguruTransaction,
  handle: string,
  isMutual: boolean | undefined,
  repliedAt: string,
  timestamp: string,
): AudienceCrmRow {
  const existing = tx.select().from(audienceCrm).where(eq(audienceCrm.handle, handle)).get();
  if (existing === undefined) {
    return requireRow(
      tx
        .insert(audienceCrm)
        .values({
          id: newId(),
          handle,
          isMutual: isMutual ?? false,
          interactionsCount: 1,
          lastInteractionAt: repliedAt,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning()
        .get(),
      "CRM_UPSERT_FAILED",
      "Failed to create CRM contact.",
    );
  }

  return requireRow(
    tx
      .update(audienceCrm)
      .set({
        isMutual: isMutual ?? existing.isMutual,
        interactionsCount: sql`${audienceCrm.interactionsCount} + 1`,
        lastInteractionAt: repliedAt,
        updatedAt: timestamp,
      })
      .where(eq(audienceCrm.id, existing.id))
      .returning()
      .get(),
    "CRM_UPSERT_FAILED",
    "Failed to update CRM contact.",
  );
}

function isNonReplyTriageBucket(bucket: CriticTriageBucket | null | undefined): boolean {
  return bucket === "mute" || bucket === "precise";
}

function dailyCapEligibleCondition(replyDate: string) {
  return and(
    eq(replyLog.replyDate, replyDate),
    or(isNull(replyLog.criticTriageBucket), eq(replyLog.criticTriageBucket, "funny")),
  );
}

function logReplyRow(db: XguruDb, input: LogReplyInput): LogReplyResult {
  const normalizedHandle = normalizeHandle(input.targetHandle);
  const repliedAt = input.repliedAt ?? nowIso();
  const replyDate = input.replyDate ?? extractUtcDate(repliedAt);

  return writeTransaction(db, (tx) => {
    const timestamp = nowIso();
    const reply = requireRow(
      tx
        .insert(replyLog)
        .values({
          id: newId(),
          replyDate,
          targetHandle: normalizedHandle,
          targetXPostId: input.targetXPostId ?? null,
          targetPostUrl: input.targetPostUrl ?? null,
          replyBody: input.replyBody,
          scaffoldUsed: input.scaffoldUsed ?? null,
          isMutual: input.isMutual ?? false,
          isStrangerRoom: input.isStrangerRoom ?? false,
          isMovingTrain: input.isMovingTrain ?? false,
          criticTriageBucket: input.criticTriageBucket ?? null,
          sourcePostId: input.sourcePostId ?? null,
          dwellSeconds: input.dwellSeconds ?? null,
          repliedAt,
          createdAt: timestamp,
        })
        .returning()
        .get(),
      "REPLY_LOG_FAILED",
      "Failed to log reply.",
    );

    const crmContact = isNonReplyTriageBucket(input.criticTriageBucket)
      ? null
      : upsertCrmInteraction(tx, normalizedHandle, input.isMutual, repliedAt, timestamp);
    const countRow = tx
      .select({ total: count() })
      .from(replyLog)
      .where(dailyCapEligibleCondition(replyDate))
      .get();
    const dailyCount = countRow?.total ?? 0;

    return { reply, crmContact, dailyCount, capStatus: resolveCapStatus(dailyCount) };
  });
}

function getDailyReplyCountSummary(db: XguruDb, replyDate: string = todayUtcDate()) {
  const row = db
    .select({ total: count() })
    .from(replyLog)
    .where(dailyCapEligibleCondition(replyDate))
    .get();
  const total = row?.total ?? 0;
  return { replyDate, count: total, capStatus: resolveCapStatus(total) };
}

function listCriticTriageRows(db: XguruDb, bucket?: CriticTriageBucket): ReplyLogRow[] {
  if (bucket !== undefined) {
    return db
      .select()
      .from(replyLog)
      .where(eq(replyLog.criticTriageBucket, bucket))
      .orderBy(desc(replyLog.repliedAt))
      .all();
  }
  return db
    .select()
    .from(replyLog)
    .where(sql`${replyLog.criticTriageBucket} IS NOT NULL`)
    .orderBy(desc(replyLog.repliedAt))
    .all();
}

function upsertCrmContactRow(db: XguruDb, input: UpsertCrmContactInput): AudienceCrmRow {
  const handle = normalizeHandle(input.handle);
  return writeTransaction(db, (tx) => {
    const existing = tx.select().from(audienceCrm).where(eq(audienceCrm.handle, handle)).get();
    const timestamp = nowIso();

    if (existing === undefined) {
      return requireRow(
        tx
          .insert(audienceCrm)
          .values({
            id: newId(),
            handle,
            displayName: input.displayName ?? null,
            isMutual: input.isMutual ?? false,
            isDailyReplyTarget: input.isDailyReplyTarget ?? false,
            topicPillarId: input.topicPillarId ?? null,
            buildingWhatNotes: input.buildingWhatNotes ?? "",
            createdAt: timestamp,
            updatedAt: timestamp,
          })
          .returning()
          .get(),
        "CRM_CREATE_FAILED",
        "Failed to create CRM contact.",
      );
    }

    return requireEntity(
      tx
        .update(audienceCrm)
        .set({
          displayName: input.displayName === undefined ? existing.displayName : input.displayName,
          isMutual: input.isMutual ?? existing.isMutual,
          isDailyReplyTarget: input.isDailyReplyTarget ?? existing.isDailyReplyTarget,
          topicPillarId:
            input.topicPillarId === undefined ? existing.topicPillarId : input.topicPillarId,
          buildingWhatNotes: input.buildingWhatNotes ?? existing.buildingWhatNotes,
          updatedAt: timestamp,
        })
        .where(eq(audienceCrm.id, existing.id))
        .returning()
        .get(),
      "audience_crm",
      existing.id,
    );
  });
}

function recordZeroPitchDmRow(
  db: XguruDb,
  rawHandle: string,
  atIso: string = nowIso(),
): AudienceCrmRow {
  const handle = normalizeHandle(rawHandle);
  return requireEntity(
    db
      .update(audienceCrm)
      .set({ lastZeroPitchDmAt: atIso, updatedAt: nowIso() })
      .where(eq(audienceCrm.handle, handle))
      .returning()
      .get(),
    "audience_crm",
    handle,
  );
}

export function createEngagementRepository(db: XguruDb) {
  return {
    logReply: (input: LogReplyInput) => logReplyRow(db, input),
    getDailyReplyCount: (replyDate?: string) => getDailyReplyCountSummary(db, replyDate),
    listRepliesByDate: (replyDate: string = todayUtcDate()) =>
      db
        .select()
        .from(replyLog)
        .where(eq(replyLog.replyDate, replyDate))
        .orderBy(desc(replyLog.repliedAt))
        .all(),
    listCriticTriage: (bucket?: CriticTriageBucket) => listCriticTriageRows(db, bucket),
    upsertCrmContact: (input: UpsertCrmContactInput) => upsertCrmContactRow(db, input),
    getCrmContactByHandle: (rawHandle: string) =>
      db
        .select()
        .from(audienceCrm)
        .where(eq(audienceCrm.handle, normalizeHandle(rawHandle)))
        .get(),
    listRecurringRegulars: (options: { minInteractions?: number; limit?: number } = {}) =>
      db
        .select()
        .from(audienceCrm)
        .where(gte(audienceCrm.interactionsCount, options.minInteractions ?? 2))
        .orderBy(desc(audienceCrm.interactionsCount), desc(audienceCrm.lastInteractionAt))
        .limit(options.limit ?? 20)
        .all(),
    listDailyReplyTargets: () =>
      db
        .select()
        .from(audienceCrm)
        .where(eq(audienceCrm.isDailyReplyTarget, true))
        .orderBy(desc(audienceCrm.isMutual), desc(audienceCrm.interactionsCount))
        .all(),
    recordZeroPitchDm: (rawHandle: string, atIso?: string) =>
      recordZeroPitchDmRow(db, rawHandle, atIso),
    getMutualCircleStats: (asOfIso?: string) => getMutualCircleStatsRow(db, asOfIso),
  };
}
