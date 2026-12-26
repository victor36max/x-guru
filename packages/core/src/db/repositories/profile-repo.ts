import { asc, eq } from "drizzle-orm";
import { type XguruDb, type XguruTransaction, writeTransaction } from "../migrate.js";
import {
  type AccountProfileRow,
  type TopicPillarRow,
  accountProfile,
  topicPillars,
} from "../schema.js";
import type {
  AccountStage,
  AvailabilityWindow,
  ByokLlmConfig,
  PlanTier,
  TopicPillarCategory,
} from "../types.js";
import { DbConstraintError, requireRow } from "./errors.js";
import { newId, nowIso } from "./utils.js";

const DEFAULT_PROFILE_ID = "default";

export interface UpdateProfileInput {
  handle?: string;
  planTier?: PlanTier;
  followerCount?: number;
  verifiedFollowerCount?: number;
  bio?: string;
  avatarPath?: string | null;
  pinnedPostId?: string | null;
  offlineAnchor?: string;
  currentStage?: AccountStage;
  xApiEnabled?: boolean;
  dailyCreditBudget?: number;
  byokLlmConfigJson?: ByokLlmConfig | null;
  availabilityWindowsJson?: AvailabilityWindow[];
}

export interface TopicPillarInput {
  slot: 1 | 2 | 3;
  label: string;
  category?: TopicPillarCategory;
}

function validateTopicPillarInputs(pillars: readonly TopicPillarInput[]): void {
  if (pillars.length === 0 || pillars.length > 3) {
    throw new DbConstraintError(
      "TOPIC_PILLAR_COUNT",
      `Active topic pillars must be between 1 and 3 (received ${String(pillars.length)}).`,
    );
  }

  const seenSlots = new Set<number>();
  for (const pillar of pillars) {
    if (pillar.slot < 1 || pillar.slot > 3) {
      throw new DbConstraintError(
        "TOPIC_PILLAR_SLOT",
        `Topic pillar slot must be 1, 2, or 3 (received ${String(pillar.slot)}).`,
      );
    }
    if (seenSlots.has(pillar.slot)) {
      throw new DbConstraintError(
        "TOPIC_PILLAR_DUPLICATE_SLOT",
        `Duplicate topic pillar slot: ${String(pillar.slot)}.`,
      );
    }
    seenSlots.add(pillar.slot);

    if (pillar.label.trim().length === 0) {
      throw new DbConstraintError(
        "TOPIC_PILLAR_EMPTY_LABEL",
        "Topic pillar label cannot be empty.",
      );
    }
  }
}

function getOrCreateProfileRow(db: XguruDb | XguruTransaction): AccountProfileRow {
  const existing = db
    .select()
    .from(accountProfile)
    .where(eq(accountProfile.id, DEFAULT_PROFILE_ID))
    .get();
  if (existing !== undefined) {
    return existing;
  }

  const timestamp = nowIso();
  const inserted = db
    .insert(accountProfile)
    .values({
      id: DEFAULT_PROFILE_ID,
      xApiEnabled: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .onConflictDoNothing()
    .returning()
    .get();
  return requireRow(
    inserted ??
      db.select().from(accountProfile).where(eq(accountProfile.id, DEFAULT_PROFILE_ID)).get(),
    "PROFILE_INIT_FAILED",
    "Failed to initialize account profile.",
  );
}

function updateProfileRow(db: XguruDb, patch: UpdateProfileInput): AccountProfileRow {
  return writeTransaction(db, (tx) => {
    getOrCreateProfileRow(tx);
    return requireRow(
      tx
        .update(accountProfile)
        .set({ ...patch, updatedAt: nowIso() })
        .where(eq(accountProfile.id, DEFAULT_PROFILE_ID))
        .returning()
        .get(),
      "PROFILE_UPDATE_FAILED",
      "Failed to update account profile.",
    );
  });
}

function listTopicPillarRows(
  db: XguruDb,
  options: { activeOnly?: boolean } = {},
): TopicPillarRow[] {
  const activeOnly = options.activeOnly ?? true;
  if (activeOnly) {
    return db
      .select()
      .from(topicPillars)
      .where(eq(topicPillars.isActive, true))
      .orderBy(asc(topicPillars.slot))
      .all();
  }
  return db
    .select()
    .from(topicPillars)
    .orderBy(asc(topicPillars.slot), asc(topicPillars.createdAt))
    .all();
}

function setTopicPillarRows(db: XguruDb, pillars: readonly TopicPillarInput[]): TopicPillarRow[] {
  validateTopicPillarInputs(pillars);

  return writeTransaction(db, (tx) => {
    const timestamp = nowIso();
    tx.update(topicPillars)
      .set({ isActive: false, updatedAt: timestamp })
      .where(eq(topicPillars.isActive, true))
      .run();

    const inserted: TopicPillarRow[] = [];
    for (const pillar of pillars) {
      const row = tx
        .insert(topicPillars)
        .values({
          id: newId(),
          slot: pillar.slot,
          label: pillar.label.trim(),
          category: pillar.category ?? "custom",
          isActive: true,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning()
        .get();
      if (row !== undefined) {
        inserted.push(row);
      }
    }

    return inserted.toSorted((left, right) => left.slot - right.slot);
  });
}

function replaceTopicPillarRow(
  db: XguruDb,
  slot: 1 | 2 | 3,
  input: { label: string; category?: TopicPillarCategory },
): TopicPillarRow {
  validateTopicPillarInputs([{ slot, label: input.label, category: input.category }]);

  return writeTransaction(db, (tx) => {
    const timestamp = nowIso();
    const currentActive = tx
      .select()
      .from(topicPillars)
      .where(eq(topicPillars.isActive, true))
      .all();

    for (const existing of currentActive) {
      if (existing.slot === slot) {
        tx.update(topicPillars)
          .set({ isActive: false, updatedAt: timestamp })
          .where(eq(topicPillars.id, existing.id))
          .run();
      }
    }

    return requireRow(
      tx
        .insert(topicPillars)
        .values({
          id: newId(),
          slot,
          label: input.label.trim(),
          category: input.category ?? "custom",
          isActive: true,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .returning()
        .get(),
      "TOPIC_PILLAR_CREATE_FAILED",
      "Failed to replace topic pillar.",
    );
  });
}

export function createProfileRepository(db: XguruDb) {
  return {
    getOrCreateProfile: () => getOrCreateProfileRow(db),
    updateProfile: (patch: UpdateProfileInput) => updateProfileRow(db, patch),
    setXApiEnabled: (enabled: boolean) => updateProfileRow(db, { xApiEnabled: enabled }),
    listTopicPillars: (options?: { activeOnly?: boolean }) => listTopicPillarRows(db, options),
    setTopicPillars: (pillars: readonly TopicPillarInput[]) => setTopicPillarRows(db, pillars),
    replaceTopicPillar: (
      slot: 1 | 2 | 3,
      input: { label: string; category?: TopicPillarCategory },
    ) => replaceTopicPillarRow(db, slot, input),
  };
}
