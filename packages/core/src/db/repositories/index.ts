import type { XguruDb } from "../migrate.js";
import { createEngagementRepository } from "./engagement-repo.js";
import { createOperationsRepository } from "./operations-repo.js";
import { createPostsRepository } from "./posts-repo.js";
import { createProfileRepository } from "./profile-repo.js";
import { createVaultRepository } from "./vault-repo.js";

export function createRepositories(db: XguruDb) {
  return {
    profile: createProfileRepository(db),
    vault: createVaultRepository(db),
    posts: createPostsRepository(db),
    engagement: createEngagementRepository(db),
    operations: createOperationsRepository(db),
  };
}

export type XguruRepositories = ReturnType<typeof createRepositories>;

export {
  DAILY_REPLY_CAP,
  DAILY_REPLY_WARNING_THRESHOLD,
  REPLY_CAP_HARD_LIMIT,
  REPLY_CAP_WARNING,
  createEngagementRepository,
  type LogReplyInput,
  type LogReplyResult,
  type ReplyCapStatus,
  type UpsertCrmContactInput,
} from "./engagement-repo.js";
export { DbConstraintError, EntityNotFoundError } from "./errors.js";
export {
  addHoursIso,
  extractUtcDate,
  newId,
  normalizeHandle,
  nowIso,
  todayUtcDate,
} from "./utils.js";
export {
  createOperationsRepository,
  type CreateHealthAuditInput,
  type LogOffPlatformConversionInput,
  type RecordXApiCallInput,
  type StartExperimentInput,
  type UpdateDailySprintInput,
  type UpdateQuestDayInput,
} from "./operations-repo.js";
export {
  type CreateCommentMineInput,
  type CreateVisualAssetInput,
  type HookCandidateInput,
  type UpdateVisualAssetInput,
} from "./posts-artifacts-repo.js";
export {
  createPostsRepository,
  type CreateScratchPostInput,
  type FiveChecksInput,
  type PublishPostOptions,
  type UpdatePostInput,
  type UpdatePostMetricsInput,
} from "./posts-repo.js";
export {
  createProfileRepository,
  type TopicPillarInput,
  type UpdateProfileInput,
} from "./profile-repo.js";
export {
  createVaultRepository,
  type CreateInterviewSessionInput,
  type CreateIntroVersionInput,
  type CreateStoryInput,
  type UpdateIntroMetricsInput,
  type UpdateStoryInput,
} from "./vault-repo.js";
