import { getTableConfig } from "drizzle-orm/sqlite-core";
import { afterEach, describe, expect, it } from "vitest";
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
import { createTestDbHarness } from "./test-harness.js";
import {
  EXPERIMENT_REPAIR_KEYS,
  EXPERIMENT_STATUSES,
  HEALTH_AUDIT_STEPS,
  HOOK_ARCHETYPE_IDS,
  POST_SHAPES,
  REPLY_SCAFFOLD_IDS,
} from "./types.js";

const harness = createTestDbHarness("xguru-schema-");

afterEach(() => {
  harness.cleanup();
});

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

describe("SQLite CHECK constraints on posts and hook_candidates", () => {
  it("enforces posts.shape, posts.hook_archetype, hook_candidates.archetype, and quote audition rules", () => {
    const { sqlite, repos } = harness.createTestDb();

    for (const shape of POST_SHAPES) {
      expect(repos.posts.createScratchPost({ shape, body: shape }).shape).toBe(shape);
    }
    for (const archetype of HOOK_ARCHETYPE_IDS) {
      expect(
        repos.posts.createScratchPost({ hookArchetype: archetype, body: archetype }).hookArchetype,
      ).toBe(archetype);
    }
    for (const scaffoldUsed of REPLY_SCAFFOLD_IDS) {
      expect(
        repos.engagement.logReply({
          targetHandle: "peer",
          replyBody: `Scaffold ${scaffoldUsed}`,
          scaffoldUsed,
        }).reply.scaffoldUsed,
      ).toBe(scaffoldUsed);
    }

    expect(() =>
      sqlite.prepare("INSERT INTO posts (id, shape) VALUES ('bad-shape', 'invalid')").run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite.prepare("INSERT INTO posts (id, shape) VALUES ('old-letter', 'letter')").run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite.prepare("INSERT INTO posts (id, hook_archetype) VALUES ('bad-hook', 'slop')").run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO posts (id, kind, audition_ends_at) VALUES ('bad-q', 'quote', '2026-12-26T12:00:00.000Z')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/u);

    const parent = repos.posts.createScratchPost({ body: "Hook parent" });
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO hook_candidates (id, post_id, slot, text, archetype) VALUES ('bad-hc', ?, 1, 'Line', 'fake')",
        )
        .run(parent.id),
    ).toThrow(/CHECK constraint failed/u);
  });
});

describe("SQLite CHECK constraints from 0003_dec_2026_guardrails", () => {
  it("enforces account_profile.following_count >= 0 and posts.retry_count BETWEEN 0 AND 3", () => {
    const { sqlite, repos } = harness.createTestDb();
    repos.profile.getOrCreateProfile();

    expect(() =>
      sqlite.prepare("UPDATE account_profile SET following_count = -1 WHERE id = 'default'").run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite.prepare("INSERT INTO posts (id, retry_count) VALUES ('bad-retry-neg', -1)").run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite.prepare("INSERT INTO posts (id, retry_count) VALUES ('bad-retry-4', 4)").run(),
    ).toThrow(/CHECK constraint failed/u);
    sqlite.prepare("INSERT INTO posts (id, retry_count) VALUES ('ok-retry-3', 3)").run();
  });
});

describe("SQLite CHECK constraints on experiments", () => {
  it("enforces status, repair_row_key, locked_shape, and posts_counted <= target_posts", () => {
    const { sqlite } = harness.createTestDb();

    for (const repairRowKey of EXPERIMENT_REPAIR_KEYS) {
      sqlite
        .prepare(
          "INSERT INTO experiments (id, status, repair_row_key, hypothesis, variable_changed, locked_shape) VALUES (?, 'completed', ?, 'h', 'v', 'letter_to_someone')",
        )
        .run(`exp-${repairRowKey}`, repairRowKey);
    }

    for (const status of EXPERIMENT_STATUSES) {
      sqlite
        .prepare(
          "INSERT INTO experiments (id, status, repair_row_key, hypothesis, variable_changed) VALUES (?, ?, 'views_fine_no_follows', 'h', 'v')",
        )
        .run(`exp-status-${status}`, status);
    }

    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO experiments (id, status, repair_row_key, hypothesis, variable_changed) VALUES ('bad-status', 'abandoned', 'under_200_views', 'h', 'v')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO experiments (id, status, repair_row_key, hypothesis, variable_changed) VALUES ('bad-r', 'completed', 'unknown', 'h', 'v')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO experiments (id, status, repair_row_key, hypothesis, variable_changed, locked_shape) VALUES ('bad-s', 'completed', 'under_200_views', 'h', 'v', 'letter')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/u);
    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO experiments (id, status, repair_row_key, hypothesis, variable_changed, posts_counted, target_posts) VALUES ('over', 'completed', 'under_200_views', 'h', 'v', 11, 10)",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/u);
  });
});

describe("SQLite CHECK constraints on health_audits", () => {
  it("accepts every canonical HealthAuditStep (including profile_visits) and rejects legacy profile", () => {
    const { sqlite } = harness.createTestDb();

    for (const step of HEALTH_AUDIT_STEPS) {
      sqlite
        .prepare(
          "INSERT INTO health_audits (id, audit_date, first_failing_step, shadowban_steps_json, creator_studio_json) VALUES (?, '2026-12-26', ?, '{}', '{}')",
        )
        .run(`ha-${step}`, step);
    }

    expect(() =>
      sqlite
        .prepare(
          "INSERT INTO health_audits (id, audit_date, first_failing_step, shadowban_steps_json, creator_studio_json) VALUES ('bad-step', '2026-12-26', 'profile', '{}', '{}')",
        )
        .run(),
    ).toThrow(/CHECK constraint failed/u);
  });
});
