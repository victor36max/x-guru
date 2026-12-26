import { getTableConfig } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import {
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
  schema,
  storyBank,
  topicPillars,
  v2CommentMines,
  visualAssets,
  xApiLedger,
} from "./schema.js";

describe("Drizzle SQLite schema definitions", () => {
  it("exports all 17 DESIGN_BRIEF tables with expected SQL table names", () => {
    const expectedTables = [
      ["account_profile", accountProfile],
      ["topic_pillars", topicPillars],
      ["interview_sessions", interviewSessions],
      ["story_bank", storyBank],
      ["intro_versions", introVersions],
      ["posts", posts],
      ["hook_candidates", hookCandidates],
      ["visual_assets", visualAssets],
      ["v2_comment_mines", v2CommentMines],
      ["reply_log", replyLog],
      ["audience_crm", audienceCrm],
      ["daily_sprints", dailySprints],
      ["quest_progress", questProgress],
      ["experiments", experiments],
      ["health_audits", healthAudits],
      ["off_platform_conversions", offPlatformConversions],
      ["x_api_ledger", xApiLedger],
    ] as const;

    expect(Object.keys(schema)).toHaveLength(17);

    for (const [sqlName, table] of expectedTables) {
      const config = getTableConfig(table);
      expect(config.name).toBe(sqlName);
      for (const fk of config.foreignKeys) {
        expect(fk.reference().foreignColumns.length).toBeGreaterThan(0);
      }
    }
  });
});
