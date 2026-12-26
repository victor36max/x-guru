import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DbConstraintError,
  EntityNotFoundError,
  type XguruDatabaseHandle,
  openDatabase,
} from "./index.js";

const handles: XguruDatabaseHandle[] = [];
const tempDirs: string[] = [];

function createTestDb(): XguruDatabaseHandle {
  const dir = mkdtempSync(join(tmpdir(), "xguru-profile-vault-"));
  tempDirs.push(dir);
  const handle = openDatabase({ env: { XGURU_DATA_DIR: dir } });
  handles.push(handle);
  return handle;
}

afterEach(() => {
  for (const handle of handles.splice(0)) {
    handle.close();
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("account_profile repository", () => {
  it("initializes with X API OFF and updates JSON config cleanly", () => {
    const { repos } = createTestDb();
    const initial = repos.profile.getOrCreateProfile();
    expect(initial.xApiEnabled).toBe(false);
    expect(initial.planTier).toBe("free");
    expect(initial.currentStage).toBe("pre_1k");

    const updated = repos.profile.updateProfile({
      handle: "builder_demo",
      planTier: "premium_plus",
      followerCount: 120,
      verifiedFollowerCount: 24,
      offlineAnchor: "Evening walk with family",
      dailyCreditBudget: 15,
      byokLlmConfigJson: { provider: "openai", model: "gpt-4.1-mini" },
      availabilityWindowsJson: [{ label: "Lunch", startTime: "12:30", durationMinutes: 120 }],
    });

    expect(updated.planTier).toBe("premium_plus");
    expect(updated.byokLlmConfigJson?.model).toBe("gpt-4.1-mini");
    expect(updated.availabilityWindowsJson).toHaveLength(1);
    expect(repos.profile.setXApiEnabled(true).xApiEnabled).toBe(true);
    expect(repos.profile.setXApiEnabled(false).xApiEnabled).toBe(false);
  });
});

describe("topic_pillars strict 1..3 repository", () => {
  it("validates count, slot uniqueness, non-empty label, and preserves swap history", () => {
    const { repos } = createTestDb();
    expect(() => repos.profile.setTopicPillars([])).toThrow(DbConstraintError);
    expect(() =>
      repos.profile.setTopicPillars([
        { slot: 1, label: "A" },
        { slot: 1, label: "B" },
      ]),
    ).toThrow(DbConstraintError);
    expect(() => repos.profile.setTopicPillars([{ slot: 1, label: "   " }])).toThrow(
      DbConstraintError,
    );

    const active = repos.profile.setTopicPillars([
      { slot: 1, label: "Bootstrapped SaaS", category: "money" },
      { slot: 2, label: "Engineering Craft", category: "arguing" },
      { slot: 3, label: "Parenting", category: "love" },
    ]);
    expect(active).toHaveLength(3);

    const swapped = repos.profile.replaceTopicPillar(2, {
      label: "Local-First Tools",
      category: "arguing",
    });
    expect(swapped.label).toBe("Local-First Tools");
    expect(repos.profile.listTopicPillars({ activeOnly: true })).toHaveLength(3);
    expect(repos.profile.listTopicPillars({ activeOnly: false })).toHaveLength(4);
  });
});

describe("interview_sessions and story_bank repositories", () => {
  it("manages bilingual interview turns and linked story cards", () => {
    const { repos } = createTestDb();
    const [pillar] = repos.profile.setTopicPillars([
      { slot: 1, label: "Solo Building", category: "money" },
    ]);

    const session = repos.vault.createInterviewSession({
      title: "Day 3 Life Interview",
      sourceLanguage: "bilingual",
      starterQuestionIndex: 1,
    });
    const withTurn = repos.vault.appendInterviewTurn(session.id, {
      role: "creator",
      rawText: "Rough bilingual brain-dump",
      sharpenedEnglish: "I shipped three apps nobody bought before changing my first line.",
    });
    expect(withTurn.turnsJson).toHaveLength(1);
    expect(repos.vault.completeInterviewSession(session.id).status).toBe("completed");
    expect(repos.vault.getInterviewSession(session.id)?.status).toBe("completed");
    expect(repos.vault.listInterviewSessions()).toHaveLength(1);

    const story = repos.vault.createStory({
      interviewSessionId: session.id,
      topicPillarId: pillar?.id,
      title: "41 whiteboards",
      rawNote: "School budget burned in June",
      sharpDetail: "41 whiteboards for 22 classrooms",
      onlyIKnowFact: "I signed the purchase order myself",
    });
    expect(repos.vault.listStories({ topicPillarId: pillar?.id })).toHaveLength(1);
    expect(repos.vault.listStories()).toHaveLength(1);
    expect(repos.vault.updateStory(story.id, { title: "41 whiteboards in June" }).title).toBe(
      "41 whiteboards in June",
    );
    expect(repos.vault.incrementStoryUsedCount(story.id).usedCount).toBe(1);
    expect(repos.vault.getStory(story.id)?.usedCount).toBe(1);
    expect(repos.vault.deleteStory(story.id)).toBe(true);
  });
});

describe("intro_versions repository and error paths", () => {
  it("versions 4-line intros, enforces single pinned intro, and handles missing IDs", () => {
    const { repos } = createTestDb();
    const v1 = repos.vault.createIntroVersion({
      line1Number: "10 years writing code, 67 followers.",
      line2Role: "Solo builder.",
      line3Splinter: "Building local-first tools after three flops.",
      line4Who: "Reply with what you are shipping.",
      durationSec: 420,
      isPinned: true,
    });
    const v2 = repos.vault.createIntroVersion({
      line1Number: "3 apps built, 1 finally stuck.",
      line2Role: "Systems engineer.",
      line3Splinter: "Learning to write for strangers.",
      line4Who: "Tell me what you build.",
      durationSec: 390,
    });

    expect(v1.versionNumber).toBe(1);
    expect(v2.versionNumber).toBe(2);
    expect(repos.vault.pinIntroVersion(v2.id).id).toBe(v2.id);
    expect(repos.vault.getPinnedIntro()?.id).toBe(v2.id);
    expect(repos.vault.updateIntroMetrics(v1.id, { views: 4200, followsGained: 31 }).views).toBe(
      4200,
    );
    expect(repos.vault.listIntroVersions()).toHaveLength(2);

    expect(() => repos.vault.pinIntroVersion("missing")).toThrow(EntityNotFoundError);
    expect(() => repos.vault.updateIntroMetrics("missing", { views: 1 })).toThrow(
      EntityNotFoundError,
    );
    expect(() =>
      repos.vault.appendInterviewTurn("missing", { role: "creator", rawText: "x" }),
    ).toThrow(EntityNotFoundError);
    expect(() => repos.vault.completeInterviewSession("missing")).toThrow(EntityNotFoundError);
    expect(() => repos.vault.updateStory("missing", { title: "x" })).toThrow(EntityNotFoundError);
    expect(() => repos.vault.incrementStoryUsedCount("missing")).toThrow(EntityNotFoundError);
  });
});
