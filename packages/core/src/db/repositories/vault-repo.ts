import { desc, eq, sql } from "drizzle-orm";
import { type XguruDb, writeTransaction } from "../migrate.js";
import {
  type InterviewSessionRow,
  type StoryBankRow,
  interviewSessions,
  storyBank,
} from "../schema.js";
import type { InterviewTurn } from "../types.js";
import { requireEntity, requireRow } from "./errors.js";
import {
  createIntroRepository,
  type CreateIntroVersionInput,
  type UpdateIntroMetricsInput,
} from "./intro-repo.js";
import { newId, nowIso } from "./utils.js";

export type { CreateIntroVersionInput, UpdateIntroMetricsInput };

export interface CreateInterviewSessionInput {
  title: string;
  sourceLanguage?: string;
  starterQuestionIndex?: number | null;
  turns?: InterviewTurn[];
}

export interface CreateStoryInput {
  interviewSessionId?: string | null;
  topicPillarId?: string | null;
  title: string;
  rawNote: string;
  sharpDetail: string;
  onlyIKnowFact: string;
}

export interface UpdateStoryInput {
  topicPillarId?: string | null;
  title?: string;
  rawNote?: string;
  sharpDetail?: string;
  onlyIKnowFact?: string;
}

function createInterviewSessionRow(
  db: XguruDb,
  input: CreateInterviewSessionInput,
): InterviewSessionRow {
  const timestamp = nowIso();
  return requireRow(
    db
      .insert(interviewSessions)
      .values({
        id: newId(),
        title: input.title.trim(),
        sourceLanguage: input.sourceLanguage ?? "en",
        starterQuestionIndex: input.starterQuestionIndex ?? null,
        turnsJson: input.turns ?? [],
        status: "in_progress",
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "INTERVIEW_CREATE_FAILED",
    "Failed to create interview session.",
  );
}

function appendInterviewTurnRow(
  db: XguruDb,
  sessionId: string,
  turn: Omit<InterviewTurn, "id" | "createdAt"> & { id?: string; createdAt?: string },
): InterviewSessionRow {
  return writeTransaction(db, (tx) => {
    const session = requireEntity(
      tx.select().from(interviewSessions).where(eq(interviewSessions.id, sessionId)).get(),
      "interview_session",
      sessionId,
    );

    const timestamp = nowIso();
    const nextTurn: InterviewTurn = {
      id: turn.id ?? newId(),
      role: turn.role,
      rawText: turn.rawText,
      sharpenedEnglish: turn.sharpenedEnglish,
      languageHint: turn.languageHint,
      createdAt: turn.createdAt ?? timestamp,
    };
    return requireEntity(
      tx
        .update(interviewSessions)
        .set({ turnsJson: [...session.turnsJson, nextTurn], updatedAt: timestamp })
        .where(eq(interviewSessions.id, sessionId))
        .returning()
        .get(),
      "interview_session",
      sessionId,
    );
  });
}

function completeInterviewSessionRow(db: XguruDb, sessionId: string): InterviewSessionRow {
  return requireEntity(
    db
      .update(interviewSessions)
      .set({ status: "completed", updatedAt: nowIso() })
      .where(eq(interviewSessions.id, sessionId))
      .returning()
      .get(),
    "interview_session",
    sessionId,
  );
}

function createStoryRow(db: XguruDb, input: CreateStoryInput): StoryBankRow {
  const timestamp = nowIso();
  return requireRow(
    db
      .insert(storyBank)
      .values({
        id: newId(),
        interviewSessionId: input.interviewSessionId ?? null,
        topicPillarId: input.topicPillarId ?? null,
        title: input.title.trim(),
        rawNote: input.rawNote,
        sharpDetail: input.sharpDetail,
        onlyIKnowFact: input.onlyIKnowFact,
        usedCount: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "STORY_CREATE_FAILED",
    "Failed to create story card.",
  );
}

function listStoryRows(db: XguruDb, filter: { topicPillarId?: string } = {}): StoryBankRow[] {
  if (filter.topicPillarId !== undefined) {
    return db
      .select()
      .from(storyBank)
      .where(eq(storyBank.topicPillarId, filter.topicPillarId))
      .orderBy(desc(storyBank.createdAt))
      .all();
  }
  return db.select().from(storyBank).orderBy(desc(storyBank.createdAt)).all();
}

function updateStoryRow(db: XguruDb, id: string, patch: UpdateStoryInput): StoryBankRow {
  return requireEntity(
    db
      .update(storyBank)
      .set({ ...patch, updatedAt: nowIso() })
      .where(eq(storyBank.id, id))
      .returning()
      .get(),
    "story",
    id,
  );
}

function incrementStoryUsedCountRow(db: XguruDb, id: string): StoryBankRow {
  return requireEntity(
    db
      .update(storyBank)
      .set({ usedCount: sql`${storyBank.usedCount} + 1`, updatedAt: nowIso() })
      .where(eq(storyBank.id, id))
      .returning()
      .get(),
    "story",
    id,
  );
}

export function createVaultRepository(db: XguruDb) {
  return {
    ...createIntroRepository(db),
    createInterviewSession: (input: CreateInterviewSessionInput) =>
      createInterviewSessionRow(db, input),
    getInterviewSession: (id: string) =>
      db.select().from(interviewSessions).where(eq(interviewSessions.id, id)).get(),
    listInterviewSessions: () =>
      db.select().from(interviewSessions).orderBy(desc(interviewSessions.createdAt)).all(),
    appendInterviewTurn: (
      sessionId: string,
      turn: Omit<InterviewTurn, "id" | "createdAt"> & { id?: string; createdAt?: string },
    ) => appendInterviewTurnRow(db, sessionId, turn),
    completeInterviewSession: (sessionId: string) => completeInterviewSessionRow(db, sessionId),
    createStory: (input: CreateStoryInput) => createStoryRow(db, input),
    getStory: (id: string) => db.select().from(storyBank).where(eq(storyBank.id, id)).get(),
    listStories: (filter?: { topicPillarId?: string }) => listStoryRows(db, filter),
    updateStory: (id: string, patch: UpdateStoryInput) => updateStoryRow(db, id, patch),
    incrementStoryUsedCount: (id: string) => incrementStoryUsedCountRow(db, id),
    deleteStory: (id: string) => db.delete(storyBank).where(eq(storyBank.id, id)).run().changes > 0,
  };
}
