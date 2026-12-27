import { arr, bool, int, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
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
import type { ServerContext } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

const STARTER_CATEGORIES = [
  "from_your_life",
  "from_your_work",
  "about_them",
  "to_start_an_argument",
] as const satisfies readonly PostStarterCategory[];

function evaluateHooksForTool(
  db: XguruDatabaseHandle,
  args: {
    readonly lines?: readonly string[];
    readonly line2?: string;
    readonly archetypeId?: (typeof HOOK_ARCHETYPE_IDS)[number];
    readonly frameValues?: readonly string[];
    readonly selectedSlot?: number;
    readonly postId?: string;
    readonly includeAttackPrompt?: boolean;
  },
) {
  const lines = args.lines ?? [];
  const firstLine = lines[0] ?? "";
  const slots: readonly (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];
  const persisted =
    args.postId !== undefined && lines.length > 0
      ? db.repos.posts.upsertHookCandidates(
          args.postId,
          lines.slice(0, 5).map((text, idx) => ({
            slot: slots[idx] ?? 5,
            text,
            archetype: args.archetypeId ?? null,
            selected: args.selectedSlot === idx + 1,
          })),
        )
      : null;
  return {
    archetypes: HOOK_ARCHETYPES,
    fiveLine: lines.length > 0 ? evaluateFiveLineHooks([...lines], args.selectedSlot) : null,
    dishwasher: firstLine.length > 0 ? checkDishwasherClarity(firstLine) : null,
    payoff:
      firstLine.length > 0 && args.line2 !== undefined
        ? checkHookPayoff(firstLine, args.line2)
        : null,
    milestone: firstLine.length > 0 ? detectUnimpressedPersonMilestone(lines.join("\n")) : null,
    filledFrame:
      args.archetypeId === undefined
        ? null
        : fillHookFrame(args.archetypeId, [...(args.frameValues ?? [])]),
    attackPrompt:
      args.includeAttackPrompt === true && firstLine.length > 0
        ? buildContextInjectedAiPrompt(db, "attacking_hook", { firstLine })
        : null,
    persisted,
  };
}

function makeStartersTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_starters",
    label: "40 Post Starters",
    description: "List or pick from all 40 Ch 21 Post Starters with Story Bank suggestions.",
    parameters: obj({
      action: opt(oneOf(["list", "pick"] as const)),
      category: opt(oneOf(STARTER_CATEGORIES)),
      starterId: opt(str()),
    }),
    run: (args) => {
      const db = ctx.getDb();
      const testedIds = db.repos.posts
        .listPosts()
        .map((p) => p.starterId)
        .filter((id): id is string => id !== null);
      const pool =
        args.category === undefined ? POST_STARTERS : getPostStartersByCategory(args.category);
      if ((args.action ?? "list") === "pick") {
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
    },
  });
}

function makeHooksTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_hooks_lab",
    label: "5-Line Hook Lab",
    description:
      "Run Ch 8 5-Line Hook Lab, 8 Archetypes, Dishwasher Clarity, Line-2 Payoff & Ch 16 Hook Attack.",
    parameters: obj({
      lines: opt(arr(str())),
      line2: opt(str()),
      archetypeId: opt(oneOf(HOOK_ARCHETYPE_IDS)),
      frameValues: opt(arr(str())),
      selectedSlot: opt(int({ minimum: 1, maximum: 5 })),
      postId: opt(str()),
      includeAttackPrompt: opt(bool()),
    }),
    run: (args) => {
      const res = evaluateHooksForTool(ctx.getDb(), args);
      if (res.persisted !== null && args.postId !== undefined) {
        ctx.emitMutation("hook_candidates", "upsert", args.postId);
      }
      return res;
    },
  });
}

function makeLintTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_lint_post",
    label: "Post Studio Linter",
    description:
      "Run full Studio lint: S/F, Turn-the-Chair, AI-slop, Failure Museum, Numeric QA, Links & List check.",
    parameters: obj({
      text: str(),
      parentPostText: opt(str()),
      postKind: opt(
        oneOf([
          "original",
          "intro",
          "milestone",
          "quote",
          "v2",
          "self_quote",
          "lets_connect",
        ] as const),
      ),
      deliberateOmissionNote: opt(str()),
    }),
    run: (args) => {
      const followers = ctx.getDb().repos.profile.getOrCreateProfile().followerCount;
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
    },
  });
}

function makePolishTool(): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_polish_human",
    label: "Plain Human English Cleaner",
    description:
      "Clean rough or bilingual text notes into plain human English with word-level diff (text-only).",
    parameters: obj({
      rawText: str(),
      sourceLanguage: opt(str()),
      stripHashtags: opt(bool()),
    }),
    run: (args) =>
      cleanRoughNoteToPlainEnglish(args.rawText, {
        sourceLanguage: args.sourceLanguage,
        stripHashtags: args.stripHashtags ?? true,
      }),
  });
}

export function createStudioTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;
  return [makeStartersTool(ctx), makeHooksTool(ctx), makeLintTool(ctx), makePolishTool()];
}
