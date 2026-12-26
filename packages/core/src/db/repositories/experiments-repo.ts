import { desc, eq } from "drizzle-orm";
import { type XguruDb, writeTransaction } from "../migrate.js";
import { type ExperimentRow, experiments } from "../schema.js";
import type { ExperimentRepairKey, ExperimentTopicTest, PostShape } from "../types.js";
import { DbConstraintError, requireEntity, requireRow } from "./errors.js";
import { newId, nowIso } from "./utils.js";

export interface StartExperimentInput {
  repairRowKey: ExperimentRepairKey;
  hypothesis: string;
  variableChanged: string;
  lockedShape?: PostShape | null;
  targetPosts?: number;
  beforeMedian?: number | null;
}

function startExperimentRow(db: XguruDb, input: StartExperimentInput): ExperimentRow {
  return writeTransaction(db, (tx) => {
    const active = tx.select().from(experiments).where(eq(experiments.status, "active")).get();
    if (active !== undefined) {
      throw new DbConstraintError(
        "ACTIVE_EXPERIMENT_EXISTS",
        `An active 1-variable experiment already exists (${active.id}). Complete or abort it before starting another.`,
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
  return writeTransaction(db, (tx) => {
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
    if (existing.postsCounted >= existing.targetPosts) {
      throw new DbConstraintError(
        "EXPERIMENT_TARGET_REACHED",
        `Experiment ${experimentId} already counted ${String(existing.postsCounted)}/${String(existing.targetPosts)} target posts.`,
      );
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
  status: "completed" | "aborted",
  afterMedian?: number | null,
): ExperimentRow {
  return writeTransaction(db, (tx) => {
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

    const timestamp = nowIso();
    const patch =
      status === "completed"
        ? { status, afterMedian: afterMedian ?? null, completedAt: timestamp, updatedAt: timestamp }
        : { status, completedAt: timestamp, updatedAt: timestamp };
    return requireEntity(
      tx.update(experiments).set(patch).where(eq(experiments.id, experimentId)).returning().get(),
      "experiment",
      experimentId,
    );
  });
}

export function createExperimentsRepository(db: XguruDb) {
  return {
    startExperiment: (input: StartExperimentInput) => startExperimentRow(db, input),
    getActiveExperiment: () =>
      db.select().from(experiments).where(eq(experiments.status, "active")).get(),
    recordExperimentPost: (experimentId: string, postId: string) =>
      recordExperimentPostRow(db, experimentId, postId),
    updateExperimentTopicTests: (experimentId: string, topicTests: ExperimentTopicTest[]) =>
      updateExperimentTopicTestRows(db, experimentId, topicTests),
    completeExperiment: (experimentId: string, afterMedian: number | null) =>
      finalizeExperimentRow(db, experimentId, "completed", afterMedian),
    abortExperiment: (experimentId: string) => finalizeExperimentRow(db, experimentId, "aborted"),
    listExperiments: () => db.select().from(experiments).orderBy(desc(experiments.startedAt)).all(),
  };
}
