import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCliBin } from "./bin.js";
import { CLI_NAME, formatCliBanner, listRegisteredCliCommands, runCli } from "./index.js";
import {
  FIXED_NOW,
  cleanupTempDataDir,
  createTempDataDir,
  execCliHuman,
  execCliJson,
  getArrayLength,
  getNestedId,
  seedPublishedPosts,
} from "./test-helpers.js";

const cleanups: (() => void)[] = [];

function makeDir(): string {
  const dir = createTempDataDir();
  cleanups.push(() => {
    cleanupTempDataDir(dir);
  });
  return dir;
}

function noop(): void {
  // Silent output sink
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("@x-guru/cli metadata & HITL", () => {
  it("exposes banner, commands, and omits auto-post/auto-reply", async () => {
    const dir = makeDir();
    expect(CLI_NAME).toBe("xguru");
    expect(formatCliBanner()).toContain("xguru");
    const commands = listRegisteredCliCommands();
    expect(commands).toContain("status");
    expect(commands).toContain("chart render");
    for (const bad of ["publish", "auto-post", "auto-reply", "post publish", "reply send"]) {
      expect(commands).not.toContain(bad);
    }
    const binRes = await runCliBin(["--json", "--data-dir", dir, "status"], {
      now: FIXED_NOW,
      stdout: noop,
      stderr: noop,
    });
    expect(binRes.exitCode).toBe(0);
  });
});

describe("@x-guru/cli status, today, daily & sync", () => {
  it("runs status, today, audition, runway, quest, daily log, tomorrow, anchor & sync", async () => {
    const dir = makeDir();
    seedPublishedPosts(dir);
    expect((await execCliJson(dir, ["status"]))["profile"]).toMatchObject({ xApiEnabled: true });
    expect(await execCliHuman(dir, ["today"])).toContain("Today (2026-12-27)");
    expect(getArrayLength(await execCliJson(dir, ["audition", "status"]), "activeAuditions")).toBe(
      1,
    );
    expect((await execCliJson(dir, ["quest", "current"]))["current"]).toMatchObject({ day: 1 });
    expect(
      (await execCliJson(dir, ["quest", "complete", "1", "--notes", "Done"]))["day"],
    ).toMatchObject({
      dayNumber: 1,
      status: "completed",
    });
    expect(
      (
        await execCliJson(dir, [
          "log",
          "daily",
          "--followers",
          "85",
          "--strange",
          "Note",
          "--block1",
        ])
      )["sprint"],
    ).toMatchObject({ followersSnapshot: 85, block1Completed: true });
    expect((await execCliJson(dir, ["tomorrow", "add", "Line", "one"]))["sprint"]).toMatchObject({
      tomorrowThreeLinesJson: ["Line one"],
    });
    expect((await execCliJson(dir, ["anchor", "set", "Walk", "outside"]))["profile"]).toMatchObject(
      {
        offlineAnchor: "Walk outside",
      },
    );
    expect((await execCliJson(dir, ["runway"]))["storyBankTarget"]).toBe(100);
    expect(await execCliJson(dir, ["sync", "--dry-run", "--handle", "builder"])).toMatchObject({
      dryRun: true,
      xApiEnabled: true,
    });
    expect(await execCliJson(dir, ["sync", "--dry-run"])).toMatchObject({ dryRun: true });
    expect(await execCliJson(dir, ["sync", "--handle", "builder"])).toMatchObject({
      ok: false,
      mode: "missing_credentials",
      reason: "x_api_credentials_missing",
    });
  });
});

describe("@x-guru/cli vault topics & interview", () => {
  it("locks 3 topics and runs full text interview lifecycle", async () => {
    const dir = makeDir();
    const topics = await execCliJson(dir, [
      "topics",
      "set",
      "Indie",
      "SQLite",
      "Writing",
      "--categories",
      "money,arguing,love",
    ]);
    expect(getArrayLength(topics, "topics")).toBe(3);
    expect((await execCliJson(dir, ["interview"]))["action"]).toBe("overview");
    const started = await execCliJson(dir, ["interview", "--start", "Mistakes", "--question", "1"]);
    const sid = getNestedId(started, "session");
    expect(
      (await execCliJson(dir, ["interview", "--session", sid, "--answer", "Spent $4200"]))[
        "action"
      ],
    ).toBe("turn_added");
    expect((await execCliJson(dir, ["interview", "--complete", sid]))["action"]).toBe("completed");
  });
});

describe("@x-guru/cli vault stories & 4-line intro", () => {
  it("saves stories and versioned 4-line intros", async () => {
    const dir = makeDir();
    const story = await execCliJson(dir, [
      "stories",
      "add",
      "--title",
      "Idle GPU",
      "--raw",
      "Forgot GPUs",
      "--detail",
      "$4,200",
      "--only-i-know",
      "Alert in spam",
    ]);
    expect(story["story"]).toMatchObject({ title: "Idle GPU" });
    expect(getArrayLength(await execCliJson(dir, ["stories", "list"]), "stories")).toBe(1);
    const intro = await execCliJson(dir, [
      "intro",
      "create",
      "--line1",
      "Built 4 tools in 6 years and burned $4,200.",
      "--line2",
      "Solo engineer",
      "--line3",
      "Building local-first CLI tools while scared of marketing.",
      "--line4",
      "Looking to meet indie builders.",
      "--pin",
    ]);
    expect(intro["intro"]).toMatchObject({ isPinned: true, versionNumber: 1 });
    expect(getArrayLength(await execCliJson(dir, ["intro", "history"]), "versions")).toBe(1);
  });
});

describe("@x-guru/cli studio starters & hooks", () => {
  it("lists/picks starters and runs 5-line hook lab & hook attack", async () => {
    const dir = makeDir();
    expect(getArrayLength(await execCliJson(dir, ["starters", "list"]), "starters")).toBe(40);
    expect(
      getArrayLength(
        await execCliJson(dir, ["starters", "list", "--category", "from_your_life"]),
        "starters",
      ),
    ).toBe(10);
    expect((await execCliJson(dir, ["starters", "pick"]))["starter"]).toBeDefined();
    expect(
      (await execCliJson(dir, ["starters", "pick", "--id", "life-01"]))["starter"],
    ).toMatchObject({
      id: "life-01",
    });
    const postId = getNestedId(
      await execCliJson(dir, ["post", "create", "--body", "Scratch"]),
      "post",
    );
    expect((await execCliJson(dir, ["hooks", "lab"]))["persisted"]).toBeNull();
    const lab = await execCliJson(dir, [
      "hooks",
      "lab",
      "L1",
      "L2",
      "L3",
      "I wasted $4,200 on idle GPUs.",
      "Every dev pays the idle tax.",
      "--line2",
      "3 alerts.",
      "--archetype",
      "uncomfortable_number",
      "--values",
      "4200,GPUs",
      "--selected",
      "4",
      "--post-id",
      postId,
    ]);
    expect(getArrayLength(lab, "persisted")).toBe(5);
    expect((await execCliJson(dir, ["hooks", "attack", "Wasted $4,200."]))["prompt"]).toMatchObject(
      {
        kind: "attacking_hook",
      },
    );
  });
});

describe("@x-guru/cli studio polish, list, links, prompts, qa & lint", () => {
  it("runs chair, polish, list check, links split, prompts 1..4, qa numbers & lint", async () => {
    const dir = makeDir();
    expect((await execCliJson(dir, ["rewrite", "chair", "What I learned"]))["needsTurn"]).toBe(
      true,
    );
    const draftPath = join(dir, "draft.txt");
    writeFileSync(draftPath, "Actually basically ship #buildinpublic", "utf8");
    expect(
      String((await execCliJson(dir, ["polish", "human", "--file", draftPath]))["cleanedText"]),
    ).not.toContain("#buildinpublic");
    expect(
      (await execCliJson(dir, ["list", "check", "1. Set $50 alert.\nWhat broke?"]))["total"],
    ).toBe(10);
    expect(
      (await execCliJson(dir, ["links", "split", "See https://example.com"]))["hasLinks"],
    ).toBe(true);
    expect(await execCliHuman(dir, ["links", "split", "Clean body"])).toContain("Clean.");
    const prompts = await Promise.all(
      ["1", "2", "3", "4"].map((id) =>
        execCliJson(dir, ["prompt", id, "--first-line", "L1", "--post", "P1", "--opinion", "O1"]),
      ),
    );
    expect(prompts).toHaveLength(4);
    expect(
      getArrayLength(await execCliJson(dir, ["qa", "numbers", "67 to 500 in 90d"]), "claims"),
    ).toBeGreaterThanOrEqual(2);
    expect(
      (await execCliJson(dir, ["lint", "Excited to share https://x.test"]))["links"],
    ).toMatchObject({
      hasLinks: true,
    });
    expect(
      (await execCliJson(dir, ["lint", "antipatterns", "Follow me!"]))["stranger"],
    ).toBeUndefined();
  });
});

describe("@x-guru/cli error handling", () => {
  it("returns exitCode 1 on invalid CLI flags and inputs", async () => {
    const dir = makeDir();
    const cases: readonly (readonly string[])[] = [
      ["quest", "complete", "99"],
      ["prompt", "99"],
      ["topics", "set", "A", "B", "C", "D"],
      ["log", "daily", "--followers", "bad"],
      ["starters", "list", "--category", "nope"],
      ["starters", "pick", "--id", "missing"],
      ["chart", "render", "--spec-json", '{"kind":"unknown"}'],
      ["chart", "render"],
      ["experiment", "log"],
      ["sync"],
    ];
    const results = await Promise.all(
      cases.map((args) => runCli(["--data-dir", dir, ...args], { now: FIXED_NOW })),
    );
    for (const res of results) {
      expect(res.exitCode).toBe(1);
    }
  });
});
