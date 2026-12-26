import { desc, eq } from "drizzle-orm";
import type { XguruDb } from "../migrate.js";
import { type ExperimentRow, experiments } from "../schema.js";
import type { ExperimentTopicTest, PostShape, RepairRowKey } from "../types.js";
import { DbConstraintError, newId, nowIso, requireRow } from "./errors.js";
import {
  createHealthLedgerRepository,
  type CreateHealthAuditInput,
  type LogOffPlatformConversionInput,
  type RecordXApiCallInput,
} from "./health-ledger-repo.js";
import { requireEntity } from "./not-found-error.js";

export type { CreateHealthAuditInput, LogOffPlatformConversionInput, RecordXApiCallInput };

export interface StartExperimentInput {
  repairRowKey: RepairRowKey;
  hypothesis: string;
  variableChanged: string;
  lockedShape?: PostShape | null;
  targetPosts?: number;
  beforeMedian?: number | null;
}

function startExperimentRow(db: XguruDb, input: StartExperimentInput): ExperimentRow {
  return db.transaction((tx) => {
    const active = tx.select().from(experiments).where(eq(experiments.status, "active")).get();
    if (active !== undefined) {
      throw new DbConstraintError(
        "ACTIVE_EXPERIMENT_EXISTS",
        `An active 1-variable experiment already exists (${active.id}). Complete or abandon it before starting another.`,
      );
    }

    const timestamp = nowIso();
    return requireRow(
      tx
        .insert(experiments)
        .values({
          id: newId(),
          status: "active",
          repairRowKey: input.repairRowKey,
          hypothesis: input.hypothesis,
          variableChanged: input.variableChanged,
          lockedShape: input.lockedShape ?? null,
          topicTestsJson: [],
          postIdsJson: [],
          postsCounted: 0,
          targetPosts: input.targetPosts ?? 10,
          beforeMedian: input.beforeMedian ?? null,
          startedAt: timestamp,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning()
        .get(),
      "EXPERIMENT_CREATE_FAILED",
      "Failed to start experiment.",
    );
  });
}

function recordExperimentPostRow(db: XguruDb, experimentId: string, postId: string): ExperimentRow {
  return db.transaction((tx) => {
    const existing = requireEntity(
      tx.select().from(experiments).where(eq(experiments.id, experimentId)).get(),
      "experiment",
      experimentId,
    );
    if (existing.status !== "active") {
      throw new DbConstraintError(
        "EXPERIMENT_NOT_ACTIVE",
        `Experiment ${experimentId} is ${existing.status}, not active.`,
      );
    }
    if (existing.postIdsJson.includes(postId)) {
      return existing;
    }

    const nextPostIds = [...existing.postIdsJson, postId];
    return requireEntity(
      tx
        .update(experiments)
        .set({ postIdsJson: nextPostIds, postsCounted: nextPostIds.length, updatedAt: nowIso() })
        .where(eq(experiments.id, experimentId))
        .returning()
        .get(),
      "experiment",
      experimentId,
    );
  });
}

function updateExperimentTopicTestRows(
  db: XguruDb,
  experimentId: string,
  topicTests: ExperimentTopicTest[],
): ExperimentRow {
  return requireEntity(
    db
      .update(experiments)
      .set({ topicTestsJson: topicTests, updatedAt: nowIso() })
      .where(eq(experiments.id, experimentId))
      .returning()
      .get(),
    "experiment",
    experimentId,
  );
}

function finalizeExperimentRow(
  db: XguruDb,
  experimentId: string,
  status: "completed" | "abandoned",
  afterMedian?: number | null,
): ExperimentRow {
  const timestamp = nowIso();
  const patch =
    status === "completed"
      ? { status, afterMedian: afterMedian ?? null, completedAt: timestamp, updatedAt: timestamp }
      : { status, completedAt: timestamp, updatedAt: timestamp };
  return requireEntity(
    db.update(experiments).set(patch).where(eq(experiments.id, experimentId)).returning().get(),
    "experiment",
    experimentId,
  );
}

export function createExperimentsHealthRepository(db: XguruDb) {
  return {
    ...createHealthLedgerRepository(db),
    startExperiment: (input: StartExperimentInput) => startExperimentRow(db, input),
    getActiveExperiment: () =>
      db.select().from(experiments).where(eq(experiments.status, "active")).get(),
    recordExperimentPost: (experimentId: string, postId: string) =>
      recordExperimentPostRow(db, experimentId, postId),
    updateExperimentTopicTests: (experimentId: string, topicTests: ExperimentTopicTest[]) =>
      updateExperimentTopicTestRows(db, experimentId, topicTests),
    completeExperiment: (experimentId: string, afterMedian: number | null) =>
      finalizeExperimentRow(db, experimentId, "completed", afterMedian),
    abandonExperiment: (experimentId: string) =>
      finalizeExperimentRow(db, experimentId, "abandoned"),
    listExperiments: () => db.select().from(experiments).orderBy(desc(experiments.startedAt)).all(),
  };
}
