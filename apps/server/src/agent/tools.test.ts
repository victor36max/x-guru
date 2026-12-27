import { afterEach, describe, expect, it } from "vitest";
import { createServerContext } from "../context.js";
import {
  XGURU_AGENT_TOOL_NAMES,
  XGURU_DOMAIN_TOOL_NAMES,
  XGURU_PLAYBOOK_TOOL_NAMES,
  XGURU_UI_TOOL_NAMES,
  XGURU_XAPI_TOOL_NAMES,
  type XguruAgentTool,
} from "./index.js";
import { FIXED_NOW, createTempDirTracker, execTool, getNestedId } from "./test-fixtures.js";

const tempDirs = createTempDirTracker("xguru-agent-tools-");

afterEach(() => {
  tempDirs.cleanup();
});

async function assertCockpitTools(tools: readonly XguruAgentTool[]) {
  expect((await execTool(tools, "xguru_status")).isError).toBe(false);
  expect((await execTool(tools, "xguru_today")).isError).toBe(false);
  expect(
    (await execTool(tools, "xguru_audit_sf", { texts: ["Excited to share my update!"] })).parsed,
  ).toMatchObject({ total: 1, friendCount: 1 });
  expect((await execTool(tools, "xguru_profile_audit", { bioText: "Fast tools." })).isError).toBe(
    false,
  );
  expect((await execTool(tools, "xguru_sync_preview", { handle: "demo" })).parsed).toMatchObject({
    dryRun: true,
  });
}

async function assertInterviewAndTopicsTools(tools: readonly XguruAgentTool[]): Promise<string> {
  const topicsRes = await execTool(tools, "xguru_topics_set", {
    topics: [
      { slot: 1, label: "Solo Engineering", category: "money" },
      { slot: 2, label: "Local-first Software", category: "arguing" },
    ],
  });
  expect(topicsRes.isError).toBe(false);
  const started = await execTool(tools, "xguru_interview", {
    action: "start",
    title: "Origin",
    starterQuestionIndex: 1,
  });
  const sessionId = getNestedId(started.parsed, "session");
  const turnRes = await execTool(tools, "xguru_interview", {
    action: "append_turn",
    sessionId,
    rawText: "Lost $12K.",
  });
  expect(turnRes.isError).toBe(false);
  expect(
    (await execTool(tools, "xguru_interview", { action: "complete", sessionId })).isError,
  ).toBe(false);
  expect((await execTool(tools, "xguru_interview", { action: "overview" })).isError).toBe(false);
  return sessionId;
}

async function assertStoriesAndIntroTools(tools: readonly XguruAgentTool[], sessionId: string) {
  const addStory = await execTool(tools, "xguru_stories", {
    action: "add",
    title: "$12K Mistake",
    rawNote: "Built 6 months.",
    sharpDetail: "$12,000 burned",
    onlyIKnowFact: "Zero signups.",
    interviewSessionId: sessionId,
  });
  expect(addStory.isError).toBe(false);
  expect((await execTool(tools, "xguru_stories", { action: "list" })).isError).toBe(false);
  const addIntro = await execTool(tools, "xguru_intro", {
    action: "create",
    line1Number: "Lost $12,000 before shipping.",
    line2Role: "Solo engineer.",
    line3Splinter: "Building tools while hating marketing.",
    line4Who: "Builders shipping real software.",
    isPinned: true,
  });
  expect(addIntro.isError).toBe(false);
  expect((await execTool(tools, "xguru_intro", { action: "history" })).isError).toBe(false);
}

async function assertStudioAndPostTools(tools: readonly XguruAgentTool[]): Promise<string> {
  expect((await execTool(tools, "xguru_starters", { action: "list" })).isError).toBe(false);
  expect((await execTool(tools, "xguru_starters", { action: "pick" })).isError).toBe(false);
  expect(
    (await execTool(tools, "xguru_lint_post", { text: "Your $5 VPS handles 10K." })).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_polish_human", { rawText: "Basically shipped #x" })).isError,
  ).toBe(false);
  const scratch = await execTool(tools, "xguru_post_workflow", {
    action: "create_scratch",
    body: "Your $5 VPS can replace a $200 database cluster.",
    shape: "list",
  });
  const postId = getNestedId(scratch.parsed, "post");
  const hooks = await execTool(tools, "xguru_hooks_lab", {
    lines: ["H1", "H2", "H3", "Your $5 VPS beats $200 RDS.", "H5"],
    line2: "Here are 4 SQLite WAL pragmas.",
    selectedSlot: 4,
    postId,
    includeAttackPrompt: true,
  });
  expect(hooks.isError).toBe(false);
  const gated = await execTool(tools, "xguru_post_workflow", {
    action: "five_checks_gate",
    postId,
    strangerLegible: true,
    stopForLineOne: true,
    clearSendability: true,
    onlyIKnowDetail: true,
    stayAndAnswerTwoHours: true,
    readAloudConfirmed: true,
  });
  expect(gated.parsed["humanConfirmationToken"]).toBeTruthy();
  expect(
    (await execTool(tools, "xguru_post_workflow", { action: "queue_spacing", postId })).isError,
  ).toBe(false);
  expect((await execTool(tools, "xguru_post_workflow", { action: "bogus" })).isError).toBe(true);
  return postId;
}

async function assertRadarTools(tools: readonly XguruAgentTool[]) {
  const quote = await execTool(tools, "xguru_quote_coach", {
    quoteText: "SQLite WAL wins.",
    quotePostUrl: "https://x.com/i/status/1",
  });
  expect(quote.isError).toBe(false);
  expect((await execTool(tools, "xguru_reply_tools", { action: "cap" })).isError).toBe(false);
  expect(
    (await execTool(tools, "xguru_reply_tools", { action: "lint", text: "Why?" })).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_reply_tools", { action: "triage", text: "Wrong because..." }))
      .isError,
  ).toBe(false);
  const logReply = await execTool(tools, "xguru_reply_tools", {
    action: "log_reply",
    targetHandle: "peer",
    text: "Why?",
    isMutual: true,
  });
  expect(logReply.isError).toBe(false);
  const crm = await execTool(tools, "xguru_reply_tools", {
    action: "crm_upsert",
    targetHandle: "peer",
    isDailyReplyTarget: true,
  });
  expect(crm.isError).toBe(false);
  expect(
    (
      await execTool(tools, "xguru_reply_tools", {
        action: "crm_zero_pitch_dm",
        targetHandle: "peer",
      })
    ).isError,
  ).toBe(false);
}

async function assertIterationTools(tools: readonly XguruAgentTool[], postId: string) {
  const mine = await execTool(tools, "xguru_v2_mine", {
    comments: ["You forgot busy_timeout"],
    sourcePostId: postId,
    persist: true,
  });
  expect(mine.isError).toBe(false);
  expect((await execTool(tools, "xguru_multiply_idea", { sourcePostId: postId })).isError).toBe(
    false,
  );
}

describe("Embedded Pi Agent 40-tool registry", () => {
  it("registers 27 domain + 4 X API + 3 Playbook + 6 UI tools with zero shell/fs tools", () => {
    const ctx = createServerContext({ dataDir: tempDirs.make(), env: {}, now: FIXED_NOW });
    try {
      const tools = ctx.getAgent().getTools();
      expect(XGURU_DOMAIN_TOOL_NAMES).toHaveLength(27);
      expect(XGURU_XAPI_TOOL_NAMES).toHaveLength(4);
      expect(XGURU_PLAYBOOK_TOOL_NAMES).toHaveLength(3);
      expect(XGURU_UI_TOOL_NAMES).toHaveLength(6);
      expect(XGURU_AGENT_TOOL_NAMES).toHaveLength(40);
      expect(tools.map((t) => t.name)).toEqual([...XGURU_AGENT_TOOL_NAMES]);
      expect(tools.some((t) => /^(?:bash|read|write|edit|exec|publish)/iu.test(t.name))).toBe(
        false,
      );
    } finally {
      ctx.close();
    }
  });
});

describe("Cockpit, Vault, Studio, Posts, Radar & Iteration domain tools", () => {
  it("executes all cockpit, vault, studio, post workflow, radar, and iteration tools", async () => {
    const ctx = createServerContext({ dataDir: tempDirs.make(), env: {}, now: FIXED_NOW });
    const tools = ctx.getAgent().getTools();
    try {
      await assertCockpitTools(tools);
      const sessionId = await assertInterviewAndTopicsTools(tools);
      await assertStoriesAndIntroTools(tools, sessionId);
      const postId = await assertStudioAndPostTools(tools);
      await assertRadarTools(tools);
      await assertIterationTools(tools, postId);
      expect(postId.length).toBeGreaterThan(0);
    } finally {
      ctx.close();
    }
  });
});
