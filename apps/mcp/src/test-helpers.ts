import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { openDatabase } from "@x-guru/core/db";
import type { ServerSseEvent } from "@x-guru/server";
import { createXguruMcpServer } from "./index.js";

export const FIXED_NOW = (): Date => new Date("2026-12-27T10:00:00.000Z");

export function createTempDir(prefix = "xguru-mcp-test-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function cleanupTempDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractJsonText(result: unknown): Record<string, unknown> {
  const rawContent: unknown = isPlainObject(result) ? result["content"] : undefined;
  const blocks = Array.isArray(rawContent) ? rawContent : [];
  const first: unknown = blocks[0];
  const typeVal: unknown = isPlainObject(first) ? first["type"] : undefined;
  const textVal: unknown = isPlainObject(first) ? first["text"] : undefined;
  if (typeVal !== "text" || typeof textVal !== "string") {
    throw new TypeError("Expected MCP text content block.");
  }
  const parsed: unknown = JSON.parse(textVal);
  if (!isPlainObject(parsed)) {
    throw new TypeError(`Expected JSON object in MCP tool text: ${textVal}`);
  }
  return parsed;
}

export function getArrayLength(obj: Record<string, unknown>, key: string): number {
  const val = obj[key];
  return Array.isArray(val) ? val.length : -1;
}

export function getNestedId(obj: Record<string, unknown>, key: string): string {
  const nested = obj[key];
  if (!isPlainObject(nested)) {
    throw new TypeError(`Expected object at "${key}"`);
  }
  const id = nested["id"];
  if (typeof id !== "string") {
    throw new TypeError(`Expected string id at "${key}.id"`);
  }
  return id;
}

export async function createLinkedMcpClient(dataDir: string) {
  const server = createXguruMcpServer({ dataDir, now: FIXED_NOW });
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  const callTool = async (name: string, args: Record<string, unknown> = {}) => {
    const res = await client.callTool({ name, arguments: args });
    return { isError: res.isError === true, data: extractJsonText(res) };
  };

  return {
    server,
    client,
    callTool,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

export function seedPublishedPost(dataDir: string): string {
  const db = openDatabase({ env: { XGURU_DATA_DIR: dataDir } });
  try {
    const pillars = db.repos.profile.setTopicPillars([
      { slot: 1, label: "Local-First", category: "arguing" },
    ]);
    const pub = db.repos.posts.createScratchPost({
      kind: "original",
      shape: "list",
      topicPillarId: pillars[0]?.id ?? null,
      body: "Published MCP test post with $49 savings.",
    });
    db.repos.posts.recordFiveChecksGate(
      pub.id,
      {
        strangerLegible: true,
        stopForLineOne: true,
        clearSendability: true,
        onlyIKnowDetail: true,
        stayAndAnswerTwoHours: true,
      },
      true,
    );
    db.repos.posts.publishPost(pub.id, { publishedAt: "2026-12-27T09:00:00.000Z" });
    db.repos.posts.updatePostMetrics(pub.id, { views: 800, bookmarks: 30, followsAttributed: 4 });
    return pub.id;
  } finally {
    db.close();
  }
}

export function waitForExternalDbEvent(
  events: readonly ServerSseEvent[],
  timeoutMs = 1000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  return new Promise<boolean>((resolve) => {
    const poll = (): void => {
      const found = events.some(
        (evt) => evt.event === "db.changed" && evt.data["source"] === "external_sqlite_process",
      );
      if (found || Date.now() >= deadline) {
        resolve(found);
        return;
      }
      setTimeout(poll, 25);
    };
    poll();
  });
}
