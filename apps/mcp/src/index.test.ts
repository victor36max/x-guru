import { afterEach, describe, expect, it } from "vitest";
import { parseMcpCliArgs } from "./bin.js";
import {
  MCP_SERVER_NAME,
  XGURU_MCP_PROMPT_NAMES,
  XGURU_MCP_TOOL_NAMES,
  getMcpServerMetadata,
} from "./index.js";
import {
  cleanupTempDir,
  createLinkedMcpClient,
  createTempDir,
  getArrayLength,
  getNestedId,
  seedPublishedPost,
} from "./test-helpers.js";

const cleanups: (() => void)[] = [];

function makeDir(): string {
  const dir = createTempDir();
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

describe("@x-guru/mcp metadata & HITL boundary", () => {
  it("exposes metadata, parses CLI args, and strictly omits auto-post/auto-reply tools", async () => {
    expect(MCP_SERVER_NAME).toBe("xguru-mcp");
    expect(getMcpServerMetadata().name).toBe("xguru-mcp");
    expect(parseMcpCliArgs([])).toMatchObject({ mode: "stdio", host: "127.0.0.1", port: 3031 });
    expect(parseMcpCliArgs(["--http", "--port", "4040", "--data-dir", "/tmp/x"])).toMatchObject({
      mode: "http",
      port: 4040,
      dataDir: "/tmp/x",
    });
    expect(parseMcpCliArgs(["--http", "--port", "invalid"])).toMatchObject({ port: 3031 });

    const harness = await createLinkedMcpClient(makeDir());
    try {
      const toolNames = (await harness.client.listTools()).tools.map((t) => t.name);
      for (const expected of XGURU_MCP_TOOL_NAMES) {
        expect(toolNames).toContain(expected);
      }
      for (const name of toolNames) {
        expect(name).not.toMatch(/publish|auto_post|auto_reply|send_dm|send_tweet/u);
      }
      const promptNames = (await harness.client.listPrompts()).prompts.map((p) => p.name);
      for (const expected of XGURU_MCP_PROMPT_NAMES) {
        expect(promptNames).toContain(expected);
      }
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp cockpit tools", () => {
  it("executes status, today, sync_preview & topics_set", async () => {
    const dir = makeDir();
    seedPublishedPost(dir);
    const harness = await createLinkedMcpClient(dir);
    try {
      expect((await harness.callTool("xguru_status")).data["profile"]).toMatchObject({
        xApiEnabled: false,
      });
      expect((await harness.callTool("xguru_today")).isError).toBe(false);
      expect(
        (await harness.callTool("xguru_sync_preview", { handle: "builder" })).data,
      ).toMatchObject({ dryRun: true, xApiEnabled: false });
      const topics = await harness.callTool("xguru_topics_set", {
        topics: [
          { slot: 1, label: "Local-First", category: "arguing" },
          { slot: 2, label: "Revenue", category: "money" },
          { slot: 3, label: "Writing", category: "love" },
        ],
      });
      expect(getArrayLength(topics.data, "topics")).toBe(3);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp text interview tools", () => {
  it("executes text/bilingual interview overview, start, append_turn & complete", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const overview = await harness.callTool("xguru_interview", { action: "overview" });
      expect(overview.data["verbatimPrompt"]).toBeDefined();
      const started = await harness.callTool("xguru_interview", {
        action: "start",
        title: "Flop",
        sourceLanguage: "mixed",
      });
      const sid = getNestedId(started.data, "session");
      const appended = await harness.callTool("xguru_interview", {
        action: "append_turn",
        sessionId: sid,
        rawText: "Built 8mo",
      });
      expect(appended.isError).toBe(false);
      const done = await harness.callTool("xguru_interview", {
        action: "complete",
        sessionId: sid,
      });
      expect(done.isError).toBe(false);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp stories & 4-line intro tools", () => {
  it("executes stories add/list & 4-line intro create/history", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const added = await harness.callTool("xguru_stories", {
        action: "add",
        title: "8 months",
        rawNote: "Zero users",
        sharpDetail: "14K lines",
        onlyIKnowFact: "Deleted repo",
      });
      expect(added.isError).toBe(false);
      const listed = await harness.callTool("xguru_stories", { action: "list" });
      expect(getArrayLength(listed.data, "stories")).toBe(1);
      const intro = await harness.callTool("xguru_intro", {
        action: "create",
        line1Number: "Wrote 14,000 lines in 8 months and made $0.",
        line2Role: "Solo builder",
        line3Splinter: "Shipping tiny local-first CLI apps while unlearning perfectionism.",
        line4Who: "Looking to meet indie engineers.",
        isPinned: true,
      });
      expect(intro.isError).toBe(false);
      const history = await harness.callTool("xguru_intro", { action: "history" });
      expect(getArrayLength(history.data, "versions")).toBe(1);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp starters & hooks lab tools", () => {
  it("executes starters list/pick & hooks lab with persistence", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const list = await harness.callTool("xguru_starters", { action: "list" });
      expect(getArrayLength(list.data, "starters")).toBe(40);
      const pick = await harness.callTool("xguru_starters", {
        action: "pick",
        category: "from_your_life",
      });
      expect(pick.data["starter"]).toBeDefined();
      const postId = getNestedId(
        (
          await harness.callTool("xguru_post_workflow", {
            action: "create_scratch",
            body: "Wrote 14K lines.\n3 rules.",
            shape: "list",
          })
        ).data,
        "post",
      );
      const hooks = await harness.callTool("xguru_hooks_lab", {
        lines: ["L1", "L2", "L3", "Wrote 14K lines.", "Ship earlier."],
        line2: "3 rules below.",
        archetypeId: "confession",
        frameValues: ["hid in stealth"],
        selectedSlot: 4,
        postId,
        includeAttackPrompt: true,
      });
      expect(getArrayLength(hooks.data, "persisted")).toBe(5);
      expect((await harness.callTool("xguru_hooks_lab", { lines: [] })).isError).toBe(false);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp lint, polish, V2 & multiply tools", () => {
  it("executes lint_post, polish_human, v2_mine & multiply_idea", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const postId = getNestedId(
        (
          await harness.callTool("xguru_post_workflow", {
            action: "create_scratch",
            body: "Wrote 14K lines.\n3 rules.",
            shape: "list",
          })
        ).data,
        "post",
      );
      const lint = await harness.callTool("xguru_lint_post", {
        text: "What I learned https://example.com #saas",
      });
      expect(lint.data["links"]).toMatchObject({ hasLinks: true });
      const polished = await harness.callTool("xguru_polish_human", { rawText: "Ship #saas" });
      expect(String(polished.data["cleanedText"])).not.toContain("#saas");
      const mined = await harness.callTool("xguru_v2_mine", {
        sourcePostId: postId,
        comments: ["You forgot pricing"],
        persist: true,
      });
      expect(mined.data["sourcePostId"]).toBe(postId);
      const multiplied = await harness.callTool("xguru_multiply_idea", { sourcePostId: postId });
      expect(getArrayLength(multiplied.data, "pivots")).toBe(5);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp prompts", () => {
  it("serves all 5 MCP prompts with default and custom arguments", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const prompts = await Promise.all([
        harness.client.getPrompt({ name: "life-interview", arguments: {} }),
        harness.client.getPrompt({
          name: "life-interview",
          arguments: { starterQuestionIndex: "2", sourceLanguage: "zh" },
        }),
        harness.client.getPrompt({ name: "finding-argument", arguments: {} }),
        harness.client.getPrompt({
          name: "finding-argument",
          arguments: { postsText: "Post A\nPost B" },
        }),
        harness.client.getPrompt({ name: "finding-angle", arguments: {} }),
        harness.client.getPrompt({
          name: "finding-angle",
          arguments: { opinionsText: "Opinion 1" },
        }),
        harness.client.getPrompt({ name: "attacking-hook", arguments: { firstLine: "My hook" } }),
        harness.client.getPrompt({ name: "reading-numbers", arguments: {} }),
        harness.client.getPrompt({ name: "reading-numbers", arguments: { maxPosts: "25" } }),
      ]);
      for (const p of prompts) {
        expect(p.messages).toHaveLength(1);
      }
    } finally {
      await harness.close();
    }
  });
});
