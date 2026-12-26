import { desc, eq } from "drizzle-orm";
import { type XguruDb, writeTransaction } from "../migrate.js";
import { type IntroVersionRow, introVersions } from "../schema.js";
import { requireEntity, requireRow } from "./errors.js";
import { newId, nowIso } from "./utils.js";

export interface CreateIntroVersionInput {
  line1Number: string;
  line2Role: string;
  line3Splinter: string;
  line4Who: string;
  durationSec: number;
  xPostId?: string | null;
  isPinned?: boolean;
}

export interface UpdateIntroMetricsInput {
  xPostId?: string | null;
  views?: number;
  replies?: number;
  bookmarks?: number;
  followsGained?: number;
}

function createIntroVersionRow(db: XguruDb, input: CreateIntroVersionInput): IntroVersionRow {
  return writeTransaction(db, (tx) => {
    const timestamp = nowIso();
    const latest = tx
      .select({ versionNumber: introVersions.versionNumber })
      .from(introVersions)
      .orderBy(desc(introVersions.versionNumber))
      .limit(1)
      .get();
    const nextVersion = (latest?.versionNumber ?? 0) + 1;

    if (input.isPinned === true) {
      tx.update(introVersions)
        .set({ isPinned: false, updatedAt: timestamp })
        .where(eq(introVersions.isPinned, true))
        .run();
    }

    return requireRow(
      tx
        .insert(introVersions)
        .values({
          id: newId(),
          versionNumber: nextVersion,
          line1Number: input.line1Number,
          line2Role: input.line2Role,
          line3Splinter: input.line3Splinter,
          line4Who: input.line4Who,
          durationSec: input.durationSec,
          xPostId: input.xPostId ?? null,
          isPinned: input.isPinned ?? false,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning()
        .get(),
      "INTRO_CREATE_FAILED",
      "Failed to create intro version.",
    );
  });
}

function pinIntroVersionRow(db: XguruDb, id: string): IntroVersionRow {
  return writeTransaction(db, (tx) => {
    requireEntity(
      tx.select().from(introVersions).where(eq(introVersions.id, id)).get(),
      "intro_version",
      id,
    );

    const timestamp = nowIso();
    tx.update(introVersions)
      .set({ isPinned: false, updatedAt: timestamp })
      .where(eq(introVersions.isPinned, true))
      .run();

    return requireEntity(
      tx
        .update(introVersions)
        .set({ isPinned: true, updatedAt: timestamp })
        .where(eq(introVersions.id, id))
        .returning()
        .get(),
      "intro_version",
      id,
    );
  });
}

function updateIntroMetricsRow(
  db: XguruDb,
  id: string,
  metrics: UpdateIntroMetricsInput,
): IntroVersionRow {
  return requireEntity(
    db
      .update(introVersions)
      .set({ ...metrics, updatedAt: nowIso() })
      .where(eq(introVersions.id, id))
      .returning()
      .get(),
    "intro_version",
    id,
  );
}

export function createIntroRepository(db: XguruDb) {
  return {
    createIntroVersion: (input: CreateIntroVersionInput) => createIntroVersionRow(db, input),
    listIntroVersions: () =>
      db.select().from(introVersions).orderBy(desc(introVersions.versionNumber)).all(),
    getPinnedIntro: () =>
      db.select().from(introVersions).where(eq(introVersions.isPinned, true)).get(),
    pinIntroVersion: (id: string) => pinIntroVersionRow(db, id),
    updateIntroMetrics: (id: string, metrics: UpdateIntroMetricsInput) =>
      updateIntroMetricsRow(db, id, metrics),
  };
}
