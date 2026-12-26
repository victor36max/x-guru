import { asc, desc, eq } from "drizzle-orm";
import { type XguruDb, type XguruTransaction, writeTransaction } from "../migrate.js";
import {
  type DailySprintRow,
  type QuestProgressRow,
  dailySprints,
  questProgress,
} from "../schema.js";
import type { DailySprintSlots, QuestDayStatus, QuestPhase } from "../types.js";
import { DbConstraintError, requireEntity, requireRow } from "./errors.js";
import { newId, nowIso, todayUtcDate } from "./utils.js";

const DEFAULT_SPRINT_SLOTS: DailySprintSlots = {
  readAndSaveDone: false,
  writeTwoPostsDone: false,
  quoteClimbingDone: false,
  answerAndFiveRepliesDone: false,
  dailyLogDone: false,
  tomorrowThreeLinesDone: false,
};

export interface UpdateDailySprintInput {
  block1Completed?: boolean;
  block2Completed?: boolean;
  block3Completed?: boolean;
  slotsJson?: DailySprintSlots;
  followersSnapshot?: number | null;
  bestPostId?: string | null;
  oneStrangeThing?: string | null;
  tomorrowThreeLinesJson?: string[];
  offlineAnchorCompleted?: boolean;
}

export interface UpdateQuestDayInput {
  status: QuestDayStatus;
  notes?: string | null;
  evidencePostId?: string | null;
  completedAt?: string | null;
}

function phaseForQuestDay(dayNumber: number): QuestPhase {
  if (dayNumber <= 7) {
    return "get_a_face";
  }
  if (dayNumber <= 14) {
    return "make_noise";
  }
  if (dayNumber <= 21) {
    return "find_the_shape";
  }
  return "ride_it";
}

function getOrCreateDailySprintRow(
  db: XguruDb | XguruTransaction,
  sprintDate: string = todayUtcDate(),
): DailySprintRow {
  const existing = db
    .select()
    .from(dailySprints)
    .where(eq(dailySprints.sprintDate, sprintDate))
    .get();
  if (existing !== undefined) {
    return existing;
  }

  const timestamp = nowIso();
  const inserted = db
    .insert(dailySprints)
    .values({
      id: newId(),
      sprintDate,
      slotsJson: { ...DEFAULT_SPRINT_SLOTS },
      tomorrowThreeLinesJson: [],
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .onConflictDoNothing()
    .returning()
    .get();
  return requireRow(
    inserted ?? db.select().from(dailySprints).where(eq(dailySprints.sprintDate, sprintDate)).get(),
    "SPRINT_INIT_FAILED",
    `Failed to initialize sprint ${sprintDate}.`,
  );
}

function updateDailySprintRow(
  db: XguruDb,
  sprintDate: string,
  patch: UpdateDailySprintInput,
): DailySprintRow {
  return writeTransaction(db, (tx) => {
    getOrCreateDailySprintRow(tx, sprintDate);
    return requireEntity(
      tx
        .update(dailySprints)
        .set({ ...patch, updatedAt: nowIso() })
        .where(eq(dailySprints.sprintDate, sprintDate))
        .returning()
        .get(),
      "daily_sprint",
      sprintDate,
    );
  });
}

function addTomorrowLineRow(db: XguruDb, sprintDate: string, line: string): DailySprintRow {
  const trimmed = line.trim();
  if (trimmed.length === 0) {
    throw new DbConstraintError("EMPTY_TOMORROW_LINE", "Tomorrow line cannot be empty.");
  }

  return writeTransaction(db, (tx) => {
    const existing = tx
      .select()
      .from(dailySprints)
      .where(eq(dailySprints.sprintDate, sprintDate))
      .get();
    const timestamp = nowIso();

    if (existing === undefined) {
      return requireRow(
        tx
          .insert(dailySprints)
          .values({
            id: newId(),
            sprintDate,
            slotsJson: { ...DEFAULT_SPRINT_SLOTS },
            tomorrowThreeLinesJson: [trimmed],
            createdAt: timestamp,
            updatedAt: timestamp,
          })
          .returning()
          .get(),
        "SPRINT_CREATE_FAILED",
        "Failed to create daily sprint.",
      );
    }

    return requireEntity(
      tx
        .update(dailySprints)
        .set({
          tomorrowThreeLinesJson: [...existing.tomorrowThreeLinesJson, trimmed],
          updatedAt: timestamp,
        })
        .where(eq(dailySprints.id, existing.id))
        .returning()
        .get(),
      "daily_sprint",
      sprintDate,
    );
  });
}

function ensureQuestDayRows(tx: XguruTransaction): QuestProgressRow[] {
  const timestamp = nowIso();
  for (let day = 1; day <= 30; day += 1) {
    tx.insert(questProgress)
      .values({
        dayNumber: day,
        phase: phaseForQuestDay(day),
        status: "pending",
        updatedAt: timestamp,
      })
      .onConflictDoNothing()
      .run();
  }
  return tx.select().from(questProgress).orderBy(asc(questProgress.dayNumber)).all();
}

function initializeQuestDayRows(db: XguruDb): QuestProgressRow[] {
  return writeTransaction(db, (tx) => ensureQuestDayRows(tx));
}

function getQuestProgressRows(db: XguruDb): QuestProgressRow[] {
  const rows = db.select().from(questProgress).orderBy(asc(questProgress.dayNumber)).all();
  if (rows.length < 30) {
    return initializeQuestDayRows(db);
  }
  return rows;
}

function updateQuestDayRow(
  db: XguruDb,
  dayNumber: number,
  patch: UpdateQuestDayInput,
): QuestProgressRow {
  if (dayNumber < 1 || dayNumber > 30) {
    throw new DbConstraintError(
      "QUEST_DAY_RANGE",
      `Quest day must be between 1 and 30 (received ${String(dayNumber)}).`,
    );
  }

  return writeTransaction(db, (tx) => {
    ensureQuestDayRows(tx);
    const timestamp = nowIso();
    const completedAt =
      patch.status === "completed" ? (patch.completedAt ?? timestamp) : (patch.completedAt ?? null);

    return requireEntity(
      tx
        .update(questProgress)
        .set({
          status: patch.status,
          notes: patch.notes,
          evidencePostId: patch.evidencePostId,
          completedAt,
          updatedAt: timestamp,
        })
        .where(eq(questProgress.dayNumber, dayNumber))
        .returning()
        .get(),
      "quest_day",
      String(dayNumber),
    );
  });
}

export function createSprintsQuestRepository(db: XguruDb) {
  return {
    getOrCreateDailySprint: (sprintDate?: string) => getOrCreateDailySprintRow(db, sprintDate),
    updateDailySprint: (sprintDate: string, patch: UpdateDailySprintInput) =>
      updateDailySprintRow(db, sprintDate, patch),
    addTomorrowLine: (sprintDate: string, line: string) => addTomorrowLineRow(db, sprintDate, line),
    listDailySprints: (limit = 30) =>
      db.select().from(dailySprints).orderBy(desc(dailySprints.sprintDate)).limit(limit).all(),
    initializeQuestDays: () => initializeQuestDayRows(db),
    getQuestProgress: () => getQuestProgressRows(db),
    updateQuestDay: (dayNumber: number, patch: UpdateQuestDayInput) =>
      updateQuestDayRow(db, dayNumber, patch),
  };
}
