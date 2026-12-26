import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  HOOK_ARCHETYPES,
  HOOK_ARCHETYPE_IDS,
  POST_STARTERS,
  type PostStarterCategory,
  checkDishwasherClarity,
  checkHookPayoff,
  classifyStrangerPost,
  detectAiSlop,
  detectChairDirection,
  detectUnimpressedPersonMilestone,
  evaluateBookmarkableList,
  evaluateFiveLineHooks,
  extractNumericClaims,
  fillHookFrame,
  getPostStartersByCategory,
  getStarterTestingProgress,
  lintFailureMuseum,
  splitExternalLinks,
} from "@x-guru/core";
import { buildContextInjectedAiPrompt, cleanRoughNoteToPlainEnglish } from "@x-guru/core/ai";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

const STARTER_CATEGORIES = [
  "from_your_life",
  "from_your_work",
  "about_them",
  "to_start_an_argument",
] as const satisfies readonly PostStarterCategory[];

function registerStartersTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_starters",
    {
      description: "List or pick from all 40 Ch 21 Post Starters with Story Bank suggestions.",
      inputSchema: {
        action: z.enum(["list", "pick"]).default("list"),
        category: z.enum(STARTER_CATEGORIES).optional(),
        starterId: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          const testedIds = db.repos.posts
            .listPosts()
            .map((p) => p.starterId)
            .filter((id): id is string => id !== null);
          const pool =
            args.category === undefined ? POST_STARTERS : getPostStartersByCategory(args.category);
          if (args.action === "pick") {
            const testedSet = new Set(testedIds);
            const picked =
              args.starterId === undefined
                ? (pool.find((s) => !testedSet.has(s.id)) ?? pool[0])
                : pool.find((s) => s.id === args.starterId);
            if (picked === undefined) {
              throw new Error(`Starter "${args.starterId ?? ""}" not found.`);
            }
            return {
              starter: picked,
              topics: db.repos.profile.listTopicPillars({ activeOnly: true }),
              suggestedStories: db.repos.vault.listStories().slice(0, 3),
            };
          }
          return { starters: pool, progress: getStarterTestingProgress(testedIds) };
        }),
      ),
  );
}

function evaluateHooksForTool(
  db: XguruDatabaseHandle,
  args: {
    lines: string[];
    line2?: string;
    archetypeId?: (typeof HOOK_ARCHETYPE_IDS)[number];
    frameValues?: string[];
    selectedSlot?: number;
    postId?: string;
    includeAttackPrompt?: boolean;
  },
) {
  const firstLine = args.lines[0] ?? "";
  const slots: readonly (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
  const persisted =
    args.postId !== undefined && args.lines.length > 0
      ? db.repos.posts.upsertHookCandidates(
          args.postId,
          args.lines.slice(0, 5).map((text, idx) => ({
            slot: slots[idx] ?? 5,
            text,
            archetype: args.archetypeId ?? null,
            selected: args.selectedSlot === idx + 1,
          })),
        )
      : null;
  return {
    archetypes: HOOK_ARCHETYPES,
    fiveLine: args.lines.length > 0 ? evaluateFiveLineHooks(args.lines, args.selectedSlot) : null,
    dishwasher: firstLine.length > 0 ? checkDishwasherClarity(firstLine) : null,
    payoff:
      firstLine.length > 0 && args.line2 !== undefined
        ? checkHookPayoff(firstLine, args.line2)
        : null,
    milestone:
      firstLine.length > 0 ? detectUnimpressedPersonMilestone(args.lines.join("\n")) : null,
    filledFrame:
      args.archetypeId === undefined
        ? null
        : fillHookFrame(args.archetypeId, args.frameValues ?? []),
    attackPrompt:
      args.includeAttackPrompt === true && firstLine.length > 0
        ? buildContextInjectedAiPrompt(db, "attacking_hook", { firstLine })
        : null,
    persisted,
  };
}

function registerHooksTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_hooks_lab",
    {
      description:
        "Run Ch 8 5-Line Hook Lab, 8 Archetypes, Dishwasher Clarity, Line-2 Payoff & Ch 16 Hook Attack.",
      inputSchema: {
        lines: z.array(z.string()).default([]),
        line2: z.string().optional(),
        archetypeId: z.enum(HOOK_ARCHETYPE_IDS).optional(),
        frameValues: z.array(z.string()).optional(),
        selectedSlot: z.number().int().min(1).max(5).optional(),
        postId: z.string().optional(),
        includeAttackPrompt: z.boolean().optional(),
      },
    },
    (args) => runSafeTool(() => ctx.withDb((db) => evaluateHooksForTool(db, args))),
  );
}

function registerLintTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_lint_post",
    {
      description:
        "Run full Studio lint: S/F, Turn-the-Chair, AI-slop, Failure Museum, Numeric QA, Links & List check.",
      inputSchema: {
        text: z.string(),
        parentPostText: z.string().optional(),
        postKind: z
          .enum(["original", "intro", "milestone", "quote", "v2", "self_quote", "lets_connect"])
          .optional(),
        deliberateOmissionNote: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          const followers = db.repos.profile.getOrCreateProfile().followerCount;
          return {
            stranger: classifyStrangerPost(args.text),
            chair: detectChairDirection(args.text, { postKind: args.postKind }),
            aiSlop: detectAiSlop(args.text, { parentPostText: args.parentPostText }),
            failureMuseum: lintFailureMuseum({ text: args.text, followerCount: followers }),
            numericQa: extractNumericClaims(args.text),
            links: splitExternalLinks(args.text),
            listCheck: evaluateBookmarkableList({
              body: args.text,
              deliberateOmission: args.deliberateOmissionNote,
            }),
          };
        }),
      ),
  );
}

function registerPolishTool(server: McpServer): void {
  server.registerTool(
    "xguru_polish_human",
    {
      description:
        "Clean rough or bilingual text notes into plain human English with word-level diff (text-only).",
      inputSchema: {
        rawText: z.string(),
        sourceLanguage: z.string().optional(),
        stripHashtags: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        cleanRoughNoteToPlainEnglish(args.rawText, {
          sourceLanguage: args.sourceLanguage,
          stripHashtags: args.stripHashtags ?? true,
        }),
      ),
  );
}

export function registerStudioTools(server: McpServer, ctx: McpContext): void {
  registerStartersTool(server, ctx);
  registerHooksTool(server, ctx);
  registerLintTool(server, ctx);
  registerPolishTool(server);
}
