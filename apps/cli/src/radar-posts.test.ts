import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "./index.js";
import {
  FIXED_NOW,
  cleanupTempDataDir,
  createTempDataDir,
  execCliJson,
  getArrayLength,
  getNestedId,
} from "./test-helpers.js";

const cleanups: (() => void)[] = [];

function makeDir(): string {
  const dir = createTempDataDir("xguru-cli-rp-");
  cleanups.push(() => {
    cleanupTempDataDir(dir);
  });
  return dir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

const SAMPLE_QUADRANT_SPEC = {
  kind: "quadrant",
  title: "Developer Databases",
  watermarkHandle: "@builder",
  includeDefaultDisclaimer: true,
  xAxis: { leftLabel: "Slow", rightLabel: "Fast" },
  yAxis: { topLabel: "Simple", bottomLabel: "Complex" },
  points: [{ id: "sqlite", label: "SQLite WAL", x: 80, y: 85, debatable: true }],
};

const CREATE_POST_ARGS = [
  "post",
  "create",
  "--body",
  "How much did your last idle server cost?\nMine cost $4,200.",
  "--shape",
  "list",
  "--send-who",
  "a solo founder",
  "--send-why",
  "they forgot a staging GPU",
  "--first-comment",
  "AWS billing page is scary )",
];

describe("@x-guru/cli post workflow & spacing queue", () => {
  it("enforces 5-check gate before spacing queue and inspects queue", async () => {
    const dir = makeDir();
    const postId = getNestedId(await execCliJson(dir, CREATE_POST_ARGS), "post");
    expect((await execCliJson(dir, ["post", "check", postId]))["sendability"]).toMatchObject({
      valid: true,
    });
    expect(
      (await execCliJson(dir, ["post", "check", "Inline text with $10"]))["postId"],
    ).toBeNull();
    const blocked = await runCli(["--data-dir", dir, "schedule", "spread", postId], {
      now: FIXED_NOW,
    });
    expect(blocked.exitCode).toBe(1);
    expect((await execCliJson(dir, ["post", "gate", postId, "--stranger"]))["post"]).toMatchObject({
      gatePassed: false,
    });
    const passGate = await execCliJson(dir, [
      "post",
      "gate",
      postId,
      "--stranger",
      "--line1",
      "--sendability",
      "--only-i-know",
      "--stay-2h",
      "--read-aloud",
    ]);
    expect(passGate["post"]).toMatchObject({ gatePassed: true });
    expect(passGate["offlinePack"]).toBeDefined();
    expect((await execCliJson(dir, ["schedule", "spread"]))["queuedCount"]).toBe(0);
    const queued = await execCliJson(dir, [
      "schedule",
      "spread",
      postId,
      "--at",
      "2026-12-27T14:00:00.000Z",
    ]);
    expect(queued["queuedCount"]).toBe(1);
  });
});

describe("@x-guru/cli chart render", () => {
  it("renders 2000x2000 PNG + SVG and persists visual asset in SQLite", async () => {
    const dir = makeDir();
    const postId = getNestedId(
      await execCliJson(dir, ["post", "create", "--body", "Chart post"]),
      "post",
    );
    const specPath = join(dir, "quadrant.json");
    const pngPath = join(dir, "out", "quadrant.png");
    const svgPath = join(dir, "out", "quadrant.svg");
    writeFileSync(specPath, JSON.stringify(SAMPLE_QUADRANT_SPEC), "utf8");
    const rendered = await execCliJson(dir, [
      "chart",
      "render",
      "--spec",
      specPath,
      "--out",
      pngPath,
      "--svg-out",
      svgPath,
      "--post-id",
      postId,
      "--save",
    ]);
    expect(rendered).toMatchObject({ width: 2000, height: 2000 });
    expect(existsSync(pngPath)).toBe(true);
    expect(existsSync(svgPath)).toBe(true);
    expect(readFileSync(pngPath).byteLength).toBeGreaterThan(1000);
    const inline = await execCliJson(dir, [
      "chart",
      "render",
      "--spec-json",
      JSON.stringify(SAMPLE_QUADRANT_SPEC),
    ]);
    expect(inline["savedAsset"]).toBeNull();
  });
});

describe("@x-guru/cli CRM & replies", () => {
  it("logs CRM contacts, zero-pitch DMs, reply lint, reply cap & human replies", async () => {
    const dir = makeDir();
    expect(
      (await execCliJson(dir, ["crm", "log", "@carol", "--building", "CLI"]))["contact"],
    ).toMatchObject({ handle: "carol" });
    const alice = await execCliJson(dir, [
      "crm",
      "log",
      "@alice_dev",
      "--name",
      "Alice",
      "--mutual",
      "--daily-target",
      "--building",
      "SQLite",
      "--zero-pitch-dm",
    ]);
    expect(alice["contact"]).toMatchObject({ handle: "alice_dev", isMutual: true });
    expect(
      getArrayLength(await execCliJson(dir, ["crm", "regulars"]), "regulars"),
    ).toBeGreaterThanOrEqual(0);
    expect(getArrayLength(await execCliJson(dir, ["reply", "targets"]), "targets")).toBe(1);
    expect((await execCliJson(dir, ["reply", "lint", "Great post, bro!"]))["intentUrl"]).toBeNull();
    expect(
      (await execCliJson(dir, ["reply", "lint", "What broke?", "--x-post-id", "123"]))["intentUrl"],
    ).toContain("x.com/intent");
    expect((await execCliJson(dir, ["reply", "log", "carol", "Why?"]))["intentUrl"]).toBeNull();
    const replyArgs = [
      "reply",
      "log",
      "alice_dev",
      "What did you switch from?",
      "--scaffold",
      "question",
      "--mutual",
      "--dwell",
      "35",
      "--x-post-id",
      "123",
    ];
    expect((await execCliJson(dir, replyArgs))["dailyCount"]).toBe(2);
    expect((await execCliJson(dir, ["reply", "cap"]))["count"]).toBe(2);
  });
});

describe("@x-guru/cli triage, quote coach & radar", () => {
  it("classifies critics, coaches quotes & runs credit-safe moving-train radar", async () => {
    const dir = makeDir();
    expect(typeof (await execCliJson(dir, ["triage", "You missed WAL!"]))["bucket"]).toBe("string");
    expect(getArrayLength(await execCliJson(dir, ["triage", "--list"]), "items")).toBe(0);
    expect(
      (await execCliJson(dir, ["quote", "coach", "SQLite WAL is fast."]))["intentUrl"],
    ).toBeNull();
    const quoteArgs = [
      "quote",
      "coach",
      "SQLite WAL handles 50K reads/sec.",
      "--age",
      "25",
      "--url",
      "https://x.com/alice/status/999",
    ];
    expect((await execCliJson(dir, quoteArgs))["intentUrl"]).toContain("x.com/intent/tweet");
    expect((await execCliJson(dir, ["radar", "trains", "--dry-run"]))["dryRun"]).toBe(true);
    expect(
      (await execCliJson(dir, ["radar", "trains", "--query", "sqlite"]))["searchUrl"],
    ).toContain("x.com/search");
  });
});
