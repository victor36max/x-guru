import { and, asc, desc, eq } from "drizzle-orm";
import { type XguruDb, writeTransaction } from "../migrate.js";
import {
  type HookCandidateRow,
  type V2CommentMineRow,
  type VisualAssetRow,
  hookCandidates,
  posts,
  v2CommentMines,
  visualAssets,
} from "../schema.js";
import type {
  CommentMineClusterType,
  HookArchetypeId,
  VisualAssetSpec,
  VisualAssetTemplate,
} from "../types.js";
import { DbConstraintError, requireEntity, requireRow } from "./errors.js";
import { newId, nowIso } from "./utils.js";

export interface HookCandidateInput {
  slot: 1 | 2 | 3 | 4 | 5;
  text: string;
  archetype?: HookArchetypeId | null;
  selected?: boolean;
  redTeamNotes?: string | null;
}

export interface CreateVisualAssetInput {
  postId?: string | null;
  templateType: VisualAssetTemplate;
  title: string;
  specJson: VisualAssetSpec;
  watermarkHandle: string;
  disclaimerText?: string;
  widthPx?: number;
  heightPx?: number;
  renderedPngPath?: string | null;
  carouselSlideOrder?: number;
  numericQaVerified?: boolean;
}

export interface CreateCommentMineInput {
  sourcePostId: string;
  v2PostId?: string | null;
  clusterType: CommentMineClusterType;
  clusterLabel: string;
  commentCount?: number;
  sampleComments?: string[];
  includedInV2?: boolean;
}

export type UpdateVisualAssetInput = Partial<
  Pick<
    VisualAssetRow,
    | "postId"
    | "title"
    | "specJson"
    | "watermarkHandle"
    | "disclaimerText"
    | "renderedPngPath"
    | "carouselSlideOrder"
    | "numericQaVerified"
  >
>;

function validateHookCandidates(candidates: readonly HookCandidateInput[]): void {
  const seenSlots = new Set<number>();
  let selectedCount = 0;

  for (const candidate of candidates) {
    if (candidate.slot < 1 || candidate.slot > 5) {
      throw new DbConstraintError(
        "HOOK_SLOT_RANGE",
        `Hook candidate slot must be 1..5 (received ${String(candidate.slot)}).`,
      );
    }
    if (seenSlots.has(candidate.slot)) {
      throw new DbConstraintError(
        "HOOK_DUPLICATE_SLOT",
        `Duplicate hook slot: ${String(candidate.slot)}.`,
      );
    }
    seenSlots.add(candidate.slot);
    if (candidate.selected === true) {
      selectedCount += 1;
    }
  }

  if (selectedCount > 1) {
    throw new DbConstraintError(
      "HOOK_MULTIPLE_SELECTED",
      "At most one hook candidate may be selected.",
    );
  }
}

function upsertHookCandidateRows(
  db: XguruDb,
  postId: string,
  candidates: readonly HookCandidateInput[],
): HookCandidateRow[] {
  validateHookCandidates(candidates);

  return writeTransaction(db, (tx) => {
    requireEntity(
      tx.select({ id: posts.id }).from(posts).where(eq(posts.id, postId)).get(),
      "post",
      postId,
    );

    tx.delete(hookCandidates).where(eq(hookCandidates.postId, postId)).run();
    const timestamp = nowIso();
    const inserted: HookCandidateRow[] = [];

    for (const candidate of candidates) {
      const row = requireRow(
        tx
          .insert(hookCandidates)
          .values({
            id: newId(),
            postId,
            slot: candidate.slot,
            text: candidate.text,
            archetype: candidate.archetype ?? null,
            selected: candidate.selected ?? false,
            redTeamNotes: candidate.redTeamNotes ?? null,
            createdAt: timestamp,
            updatedAt: timestamp,
          })
          .returning()
          .get(),
        "HOOK_CREATE_FAILED",
        "Failed to insert hook candidate.",
      );
      inserted.push(row);
    }

    return inserted.toSorted((left, right) => left.slot - right.slot);
  });
}

function selectHookCandidateRow(
  db: XguruDb,
  postId: string,
  slot: 1 | 2 | 3 | 4 | 5,
): HookCandidateRow {
  return writeTransaction(db, (tx) => {
    const target = requireEntity(
      tx
        .select()
        .from(hookCandidates)
        .where(and(eq(hookCandidates.postId, postId), eq(hookCandidates.slot, slot)))
        .get(),
      "hook_candidate",
      `${postId}:slot:${String(slot)}`,
    );

    const timestamp = nowIso();
    tx.update(hookCandidates)
      .set({ selected: false, updatedAt: timestamp })
      .where(eq(hookCandidates.postId, postId))
      .run();

    return requireEntity(
      tx
        .update(hookCandidates)
        .set({ selected: true, updatedAt: timestamp })
        .where(eq(hookCandidates.id, target.id))
        .returning()
        .get(),
      "hook_candidate",
      target.id,
    );
  });
}

function createVisualAssetRow(db: XguruDb, input: CreateVisualAssetInput): VisualAssetRow {
  const timestamp = nowIso();
  return requireRow(
    db
      .insert(visualAssets)
      .values({
        id: newId(),
        postId: input.postId ?? null,
        templateType: input.templateType,
        title: input.title,
        specJson: input.specJson,
        watermarkHandle: input.watermarkHandle,
        disclaimerText: input.disclaimerText ?? "",
        widthPx: input.widthPx ?? 2000,
        heightPx: input.heightPx ?? 2000,
        renderedPngPath: input.renderedPngPath ?? null,
        carouselSlideOrder: input.carouselSlideOrder ?? 1,
        numericQaVerified: input.numericQaVerified ?? false,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "VISUAL_ASSET_CREATE_FAILED",
    "Failed to create visual asset.",
  );
}

function listVisualAssetRows(db: XguruDb, postId?: string): VisualAssetRow[] {
  if (postId !== undefined) {
    return db
      .select()
      .from(visualAssets)
      .where(eq(visualAssets.postId, postId))
      .orderBy(asc(visualAssets.carouselSlideOrder))
      .all();
  }
  return db.select().from(visualAssets).orderBy(desc(visualAssets.createdAt)).all();
}

function updateVisualAssetRow(
  db: XguruDb,
  id: string,
  patch: UpdateVisualAssetInput,
): VisualAssetRow {
  return requireEntity(
    db
      .update(visualAssets)
      .set({ ...patch, updatedAt: nowIso() })
      .where(eq(visualAssets.id, id))
      .returning()
      .get(),
    "visual_asset",
    id,
  );
}

function createCommentMineRow(db: XguruDb, input: CreateCommentMineInput): V2CommentMineRow {
  const timestamp = nowIso();
  return requireRow(
    db
      .insert(v2CommentMines)
      .values({
        id: newId(),
        sourcePostId: input.sourcePostId,
        v2PostId: input.v2PostId ?? null,
        clusterType: input.clusterType,
        clusterLabel: input.clusterLabel,
        commentCount: input.commentCount ?? 1,
        sampleCommentsJson: input.sampleComments ?? [],
        includedInV2: input.includedInV2 ?? false,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get(),
    "COMMENT_MINE_CREATE_FAILED",
    "Failed to create comment mine.",
  );
}

export function createPostsArtifactsRepository(db: XguruDb) {
  return {
    upsertHookCandidates: (postId: string, candidates: readonly HookCandidateInput[]) =>
      upsertHookCandidateRows(db, postId, candidates),
    listHookCandidates: (postId: string) =>
      db
        .select()
        .from(hookCandidates)
        .where(eq(hookCandidates.postId, postId))
        .orderBy(asc(hookCandidates.slot))
        .all(),
    selectHookCandidate: (postId: string, slot: 1 | 2 | 3 | 4 | 5) =>
      selectHookCandidateRow(db, postId, slot),
    createVisualAsset: (input: CreateVisualAssetInput) => createVisualAssetRow(db, input),
    listVisualAssets: (postId?: string) => listVisualAssetRows(db, postId),
    updateVisualAsset: (id: string, patch: UpdateVisualAssetInput) =>
      updateVisualAssetRow(db, id, patch),
    createCommentMine: (input: CreateCommentMineInput) => createCommentMineRow(db, input),
    listCommentMines: (sourcePostId: string) =>
      db
        .select()
        .from(v2CommentMines)
        .where(eq(v2CommentMines.sourcePostId, sourcePostId))
        .orderBy(desc(v2CommentMines.commentCount))
        .all(),
    linkCommentMinesToV2: (sourcePostId: string, v2PostId: string) =>
      db
        .update(v2CommentMines)
        .set({ v2PostId, includedInV2: true, updatedAt: nowIso() })
        .where(eq(v2CommentMines.sourcePostId, sourcePostId))
        .returning()
        .all(),
  };
}
