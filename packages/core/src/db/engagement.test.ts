import { afterEach, describe, expect, it } from "vitest";
import {
  DAILY_REPLY_CAP,
  DAILY_REPLY_WARNING_THRESHOLD,
  DbConstraintError,
  EntityNotFoundError,
  REPLY_CAP_HARD_LIMIT,
  REPLY_CAP_WARNING,
  addHoursIso,
  extractUtcDate,
  normalizeHandle,
  todayUtcDate,
} from "./index.js";
import { createTestDbHarness } from "./test-harness.js";

const harness = createTestDbHarness("xguru-engagement-");

afterEach(() => {
  harness.cleanup();
});

describe("reply_log and audience_crm interactions", () => {
  it("logs replies atomically with CRM upsert, daily targets, and handle validation", () => {
    const { repos } = harness.createTestDb();
    const date = "2026-12-26";

    const first = repos.engagement.logReply({
      targetHandle: "@PeerBuilder",
      replyBody: "What broke first when you moved to WAL?",
      scaffoldUsed: "question",
      isMutual: true,
      isStrangerRoom: true,
      dwellSeconds: 42,
      replyDate: date,
    });
    expect(first.crmContact?.handle).toBe("peerbuilder");
    expect(first.capStatus).toBe("ok");

    const second = repos.engagement.logReply({
      targetHandle: "peerbuilder",
      replyBody: "Guilty as charged — what gave it away?",
      criticTriageBucket: "funny",
      replyDate: date,
    });
    expect(second.crmContact?.interactionsCount).toBe(2);
    expect(repos.engagement.listRecurringRegulars({ minInteractions: 2 })).toHaveLength(1);
    expect(repos.engagement.listCriticTriage("funny")).toHaveLength(1);
    expect(repos.engagement.listRepliesByDate(date)).toHaveLength(2);

    repos.engagement.upsertCrmContact({
      handle: "@BigAccount",
      displayName: "Big Builder",
      isDailyReplyTarget: true,
      buildingWhatNotes: "Shipping devtools",
    });
    repos.engagement.upsertCrmContact({ handle: "bigaccount", isMutual: true });
    expect(repos.engagement.listDailyReplyTargets()).toHaveLength(1);
    expect(repos.engagement.recordZeroPitchDm("@peerbuilder").lastZeroPitchDmAt).not.toBeNull();
    expect(repos.engagement.getCrmContactByHandle("PEERBUILDER")?.isMutual).toBe(true);
    expect(extractUtcDate("2026-12-26T15:00:00.000Z")).toBe("2026-12-26");
    expect(todayUtcDate(new Date("2026-12-26T15:00:00.000Z"))).toBe("2026-12-26");
    expect(() => normalizeHandle("@@@")).toThrow(DbConstraintError);
    expect(() => addHoursIso("not-a-date", 2)).toThrow(DbConstraintError);
    expect(() => repos.engagement.recordZeroPitchDm("nobody")).toThrow(EntityNotFoundError);
  });
});

describe("critic triage mute exclusions", () => {
  it("excludes muted critics from the 80/day reply cap and CRM interactions", () => {
    const { repos } = harness.createTestDb();
    const date = "2026-12-26";
    repos.engagement.logReply({
      targetHandle: "@peerbuilder",
      replyBody: "Helpful point.",
      replyDate: date,
    });

    const mutedNew = repos.engagement.logReply({
      targetHandle: "@NoiseTroll",
      replyBody: "",
      criticTriageBucket: "mute",
      replyDate: date,
    });
    expect(mutedNew.crmContact).toBeNull();
    expect(mutedNew.dailyCount).toBe(1);
    expect(repos.engagement.getCrmContactByHandle("noisetroll")).toBeUndefined();

    const mutedExisting = repos.engagement.logReply({
      targetHandle: "@peerbuilder",
      replyBody: "",
      criticTriageBucket: "mute",
      replyDate: date,
    });
    expect(mutedExisting.crmContact).toBeNull();
    expect(mutedExisting.dailyCount).toBe(1);
    expect(repos.engagement.getCrmContactByHandle("peerbuilder")?.interactionsCount).toBe(1);
    expect(repos.engagement.listCriticTriage("mute")).toHaveLength(2);
  });
});

describe("critic triage precise exclusions", () => {
  it("excludes precise V2-backlog critics from the 80/day reply cap and CRM interactions", () => {
    const { repos } = harness.createTestDb();
    const date = "2026-12-26";
    repos.engagement.logReply({
      targetHandle: "@peerbuilder",
      replyBody: "Helpful point.",
      replyDate: date,
    });

    const preciseNew = repos.engagement.logReply({
      targetHandle: "@PreciseCritic",
      replyBody: "[V2 Backlog] You forgot Germany in this dataset.",
      criticTriageBucket: "precise",
      replyDate: date,
    });
    expect(preciseNew.crmContact).toBeNull();
    expect(preciseNew.dailyCount).toBe(1);
    expect(repos.engagement.getCrmContactByHandle("precisecritic")).toBeUndefined();

    const preciseExisting = repos.engagement.logReply({
      targetHandle: "@peerbuilder",
      replyBody: "[V2 Backlog] Missing 2025 baseline.",
      criticTriageBucket: "precise",
      replyDate: date,
    });
    expect(preciseExisting.crmContact).toBeNull();
    expect(preciseExisting.dailyCount).toBe(1);
    expect(repos.engagement.getCrmContactByHandle("peerbuilder")?.interactionsCount).toBe(1);
    expect(repos.engagement.listRecurringRegulars({ minInteractions: 2 })).toHaveLength(0);
    expect(repos.engagement.getDailyReplyCount(date)).toEqual({
      replyDate: date,
      count: 1,
      capStatus: "ok",
    });
    expect(repos.engagement.listCriticTriage("precise")).toHaveLength(2);
    expect(repos.engagement.listCriticTriage()).toHaveLength(2);
  });
});

describe("reply_log 65/80 daily cap", () => {
  it("transitions daily reply cap from ok to amber (65) and friction (80) while ignoring mute entries", () => {
    expect(DAILY_REPLY_WARNING_THRESHOLD).toBe(REPLY_CAP_WARNING);
    expect(DAILY_REPLY_CAP).toBe(REPLY_CAP_HARD_LIMIT);
    const { repos } = harness.createTestDb();
    const date = "2026-12-27";

    for (let index = 1; index <= 64; index += 1) {
      repos.engagement.logReply({
        targetHandle: `user_${String(index)}`,
        replyBody: "Why did you pick that?",
        replyDate: date,
      });
    }

    expect(
      repos.engagement.logReply({
        targetHandle: "muted_critic_1",
        replyBody: "",
        criticTriageBucket: "mute",
        replyDate: date,
      }).capStatus,
    ).toBe("ok");
    expect(repos.engagement.getDailyReplyCount(date).capStatus).toBe("ok");

    expect(
      repos.engagement.logReply({
        targetHandle: "user_65",
        replyBody: "Solid exception.",
        criticTriageBucket: "funny",
        replyDate: date,
      }).capStatus,
    ).toBe("amber");

    for (let index = 66; index <= 80; index += 1) {
      repos.engagement.logReply({
        targetHandle: `user_${String(index)}`,
        replyBody: "What are you building?",
        replyDate: date,
      });
    }
    expect(repos.engagement.getDailyReplyCount(date)).toEqual({
      replyDate: date,
      count: 80,
      capStatus: "friction",
    });
  });
});
