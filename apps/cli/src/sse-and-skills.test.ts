import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { HITL_RULE_TEXT } from "@x-guru/core";
import { type ServerSseEvent, createServerRuntime } from "@x-guru/server";
import { afterEach, describe, expect, it } from "vitest";
import { listRegisteredCliCommands, runCli } from "./index.js";
import { cleanupTempDataDir, createTempDataDir, waitForExternalDbEvent } from "./test-helpers.js";

const EXPECTED_TEN_ROBOTS = [
  "xguru-life-interviewer",
  "xguru-hook-lab",
  "xguru-human-editor",
  "xguru-argument-angle",
  "xguru-v2-miner",
  "xguru-reply-radar",
  "xguru-chart-builder",
  "xguru-batch-coach",
  "xguru-stall-doctor",
  "xguru-stranger-auditor",
] as const;

const TEXT_ONLY_ROBOTS = new Set<string>(["xguru-life-interviewer", "xguru-human-editor"]);
const REPO_ROOT = resolve(import.meta.dirname, "../../..");

const cleanups: (() => void)[] = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

function isRegisteredCliInvocation(
  validCommands: ReadonlySet<string>,
  validTopLevel: ReadonlySet<string>,
  first: string,
  second: string | undefined,
): boolean {
  const twoWord = second === undefined ? first : `${first} ${second}`;
  return (
    validCommands.has(twoWord) ||
    validCommands.has(first) ||
    (first === "lint" && second === "antipatterns") ||
    (first === "prompt" && second !== undefined && /^[1-4]$/u.test(second)) ||
    validTopLevel.has(first)
  );
}

function validateSkillFile(
  robot: string,
  validCommands: ReadonlySet<string>,
  validTopLevel: ReadonlySet<string>,
): { checkedCommands: number; textOnlyValid: boolean } {
  const skillPath = join(REPO_ROOT, "skills", robot, "SKILL.md");
  expect(existsSync(skillPath), `Missing skill file: ${skillPath}`).toBe(true);
  const content = readFileSync(skillPath, "utf8");

  expect(content.startsWith("---\n")).toBe(true);
  expect(content).toContain(`name: ${robot}`);
  expect(content).toMatch(/^description:\s+\S+/mu);
  expect(content).toContain(HITL_RULE_TEXT);
  expect(content).toContain("X API OFF");

  const textOnlyValid = TEXT_ONLY_ROBOTS.has(robot)
    ? content.toLowerCase().includes("bilingual") &&
      /zero audio|never ask for voice|zero voice/u.test(content.toLowerCase())
    : true;

  const matches = [...content.matchAll(/`xguru\s+([a-z0-9-]+)(?:\s+([a-z0-9-]+))?/gu)];
  for (const match of matches) {
    const first = match[1] ?? "";
    const second = match[2];
    const ok = isRegisteredCliInvocation(validCommands, validTopLevel, first, second);
    expect(ok, `Unregistered CLI command "xguru ${first} ${second ?? ""}" in ${robot}`).toBe(true);
  }
  return { checkedCommands: matches.length, textOnlyValid };
}

function collectValidCommandSets() {
  const validCommands = new Set(listRegisteredCliCommands());
  const validTopLevel = new Set([...validCommands].map((cmd) => cmd.split(" ")[0] ?? cmd));
  return { validCommands, validTopLevel };
}

describe("CLI <-> apps/server live SSE integration", () => {
  it("triggers live SSE db.changed events in apps/server when xguru CLI mutates SQLite WAL", async () => {
    const tempDir = createTempDataDir("xguru-cli-sse-");
    cleanups.push(() => {
      cleanupTempDataDir(tempDir);
    });
    const runtime = createServerRuntime({ dataDir: tempDir, ssePollIntervalMs: 30 });
    runtime.ctx.getDb().repos.profile.getOrCreateProfile();
    const received: ServerSseEvent[] = [];
    const unsubscribe = runtime.ctx.eventBus.subscribe((evt: ServerSseEvent) => {
      received.push(evt);
    });

    try {
      const cliResult = await runCli([
        "--json",
        "--data-dir",
        tempDir,
        "stories",
        "add",
        "--title",
        "SSE cross-process test",
        "--raw",
        "CLI wrote directly to WAL",
        "--detail",
        "Detected via PRAGMA data_version",
        "--only-i-know",
        "Zero polling of X API",
      ]);
      expect(cliResult.exitCode).toBe(0);
      expect(await waitForExternalDbEvent(received)).toBe(true);
    } finally {
      unsubscribe();
      runtime.close();
    }
  });
});

describe("10-Robot skills/xguru-*/SKILL.md CLI validation", () => {
  it("validates frontmatter, CLI contracts, HITL & text-only rules across all 10 robots", () => {
    const { validCommands, validTopLevel } = collectValidCommandSets();
    for (const robot of EXPECTED_TEN_ROBOTS) {
      const report = validateSkillFile(robot, validCommands, validTopLevel);
      expect(report.checkedCommands).toBeGreaterThan(0);
      expect(report.textOnlyValid).toBe(true);
    }
  });
});
