import { audienceCrm, dailySprints, questProgress, replyLog } from "./schema/engagement.js";
import {
  experiments,
  healthAudits,
  offPlatformConversions,
  xApiLedger,
} from "./schema/operations.js";
import { hookCandidates, posts, v2CommentMines, visualAssets } from "./schema/posts.js";
import {
  accountProfile,
  interviewSessions,
  introVersions,
  storyBank,
  topicPillars,
} from "./schema/profile.js";

export {
  accountProfile,
  audienceCrm,
  dailySprints,
  experiments,
  healthAudits,
  hookCandidates,
  interviewSessions,
  introVersions,
  offPlatformConversions,
  posts,
  questProgress,
  replyLog,
  storyBank,
  topicPillars,
  v2CommentMines,
  visualAssets,
  xApiLedger,
};

export const schema = {
  accountProfile,
  topicPillars,
  interviewSessions,
  storyBank,
  introVersions,
  posts,
  hookCandidates,
  visualAssets,
  v2CommentMines,
  replyLog,
  audienceCrm,
  dailySprints,
  questProgress,
  experiments,
  healthAudits,
  offPlatformConversions,
  xApiLedger,
};

export type Schema = typeof schema;

export type AccountProfileRow = typeof accountProfile.$inferSelect;
export type NewAccountProfileRow = typeof accountProfile.$inferInsert;
export type TopicPillarRow = typeof topicPillars.$inferSelect;
export type NewTopicPillarRow = typeof topicPillars.$inferInsert;
export type InterviewSessionRow = typeof interviewSessions.$inferSelect;
export type NewInterviewSessionRow = typeof interviewSessions.$inferInsert;
export type StoryBankRow = typeof storyBank.$inferSelect;
export type NewStoryBankRow = typeof storyBank.$inferInsert;
export type IntroVersionRow = typeof introVersions.$inferSelect;
export type NewIntroVersionRow = typeof introVersions.$inferInsert;
export type PostRow = typeof posts.$inferSelect;
export type NewPostRow = typeof posts.$inferInsert;
export type HookCandidateRow = typeof hookCandidates.$inferSelect;
export type NewHookCandidateRow = typeof hookCandidates.$inferInsert;
export type VisualAssetRow = typeof visualAssets.$inferSelect;
export type NewVisualAssetRow = typeof visualAssets.$inferInsert;
export type V2CommentMineRow = typeof v2CommentMines.$inferSelect;
export type NewV2CommentMineRow = typeof v2CommentMines.$inferInsert;
export type ReplyLogRow = typeof replyLog.$inferSelect;
export type NewReplyLogRow = typeof replyLog.$inferInsert;
export type AudienceCrmRow = typeof audienceCrm.$inferSelect;
export type NewAudienceCrmRow = typeof audienceCrm.$inferInsert;
export type DailySprintRow = typeof dailySprints.$inferSelect;
export type NewDailySprintRow = typeof dailySprints.$inferInsert;
export type QuestProgressRow = typeof questProgress.$inferSelect;
export type NewQuestProgressRow = typeof questProgress.$inferInsert;
export type ExperimentRow = typeof experiments.$inferSelect;
export type NewExperimentRow = typeof experiments.$inferInsert;
export type HealthAuditRow = typeof healthAudits.$inferSelect;
export type NewHealthAuditRow = typeof healthAudits.$inferInsert;
export type OffPlatformConversionRow = typeof offPlatformConversions.$inferSelect;
export type NewOffPlatformConversionRow = typeof offPlatformConversions.$inferInsert;
export type XApiLedgerRow = typeof xApiLedger.$inferSelect;
export type NewXApiLedgerRow = typeof xApiLedger.$inferInsert;
