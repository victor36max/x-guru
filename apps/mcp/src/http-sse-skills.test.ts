import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type ServerSseEvent, createServerRuntime } from "@x-guru/server";
import { afterEach, describe, expect, it } from "vitest";
import { XGURU_MCP_TOOL_NAMES, startHttpMcpServer } from "./index.js";
import {
  FIXED_NOW,
  cleanupTempDir,
  createTempDir,
  waitForExternalDbEvent,
} from "./test-helpers.js";

const REPO_ROOT = resolve(import.meta.dirname, "../../..");
const TEN_ROBOTS = [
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

const cleanups: (() => void)[] = [];

function makeDir(): string {
  const dir = createTempDir("xguru-mcp-http-");
  cleanups.push(() => {
    cleanupTempDir(dir);
  });
  return dir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

function validateSkillMcpRefs(robot: string, registeredTools: ReadonlySet<string>): number {
  const content = readFileSync(join(REPO_ROOT, "skills", robot, "SKILL.md"), "utf8");
  const matches = [...content.matchAll(/`(xguru_[a-z0-9_]+)`/gu)];
  for (const match of matches) {
    const toolName = match[1] ?? "";
    expect(registeredTools.has(toolName), `Unknown MCP tool "${toolName}" in ${robot}`).toBe(true);
  }
  return matches.length;
}

describe("@x-guru/mcp Streamable HTTP & live SSE", () => {
  it("serves MCP over Streamable HTTP and triggers live SSE db.changed events in apps/server", async () => {
    const dir = makeDir();
    const runtime = createServerRuntime({ dataDir: dir, ssePollIntervalMs: 30 });
    runtime.ctx.getDb().repos.profile.getOrCreateProfile();
    const events: ServerSseEvent[] = [];
    const unsubscribe = runtime.ctx.eventBus.subscribe((evt: ServerSseEvent) => {
      events.push(evt);
    });
    const httpMcp = await startHttpMcpServer({ dataDir: dir, port: 0, now: FIXED_NOW });
    const httpClient = new Client({ name: "http-test-client", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(httpMcp.url));

    try {
      expect((await fetch(`http://${httpMcp.host}:${String(httpMcp.port)}/health`)).status).toBe(
        200,
      );
      expect((await fetch(`http://${httpMcp.host}:${String(httpMcp.port)}/nope`)).status).toBe(404);
      await httpClient.connect(transport);
      const res = await httpClient.callTool({
        name: "xguru_stories",
        arguments: {
          action: "add",
          title: "HTTP MCP SSE trigger",
          rawNote: "Saved via HTTP MCP",
          sharpDetail: "WAL commit",
          onlyIKnowFact: "Port 0",
        },
      });
      expect(res.isError).not.toBe(true);
      expect(await waitForExternalDbEvent(events)).toBe(true);
    } finally {
      await httpClient.close();
      await httpMcp.close();
      unsubscribe();
      runtime.close();
    }
  });
});

describe("@x-guru/mcp 10-Robot SKILL.md contracts", () => {
  it("verifies every MCP tool referenced across all 10 skills/xguru-*/SKILL.md files", () => {
    const registeredTools = new Set<string>(XGURU_MCP_TOOL_NAMES);
    for (const robot of TEN_ROBOTS) {
      expect(validateSkillMcpRefs(robot, registeredTools)).toBeGreaterThan(0);
    }
  });
});
