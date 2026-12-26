import {
  type AiPromptId,
  POST_STARTERS,
  type PostStarterCategory,
  classifyStrangerPost,
  detectAiSlop,
  detectChairDirection,
  evaluateBookmarkableList,
  extractNumericClaims,
  getPostStartersByCategory,
  lintFailureMuseum,
  splitExternalLinks,
} from "@x-guru/core";
import {
  type ByokProviderId,
  buildContextInjectedAiPrompt,
  buildLifeInterviewPrompt,
  cleanBilingualText,
  isByokProviderId,
  mineV2Comments,
} from "@x-guru/core/ai";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  asStringArray,
  handleRouteError,
  isPlainRecord,
  readJsonRecord,
} from "../http-utils.js";

const STARTER_CATEGORIES = ["life", "work", "about_them", "argument"] as const;
const AI_PROMPT_IDS: readonly AiPromptId[] = [
  "finding_argument",
  "finding_angle",
  "attacking_hook",
  "reading_numbers",
];

function resolveByokProvider(
  body: Record<string, unknown>,
  ctx: ServerContext,
): { readonly provider?: ByokProviderId; readonly model?: string; readonly baseUrl?: string } {
  const rawProvider = asOptString(body, "provider");
  if (rawProvider !== undefined) {
    if (!isByokProviderId(rawProvider)) {
      throw new ValidationError(`Unsupported BYOK provider: ${rawProvider}`);
    }
    return {
      provider: rawProvider,
      model: asOptString(body, "model"),
      baseUrl: asOptString(body, "baseUrl"),
    };
  }
  const saved = ctx.getDb().repos.profile.getOrCreateProfile().byokLlmConfigJson;
  if (saved !== null && isByokProviderId(saved.provider)) {
    return { provider: saved.provider, model: saved.model, baseUrl: saved.baseUrl };
  }
  return {};
}

function parseV2Comments(
  raw: unknown,
): { readonly authorHandle?: string; readonly text: string }[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const list: { readonly authorHandle?: string; readonly text: string }[] = [];
  for (const item of raw as readonly unknown[]) {
    if (typeof item === "string") {
      list.push({ text: item });
    } else if (isPlainRecord(item)) {
      const text = asOptString(item, "text");
      if (text !== undefined) {
        list.push({ authorHandle: asOptString(item, "authorHandle"), text });
      }
    }
  }
  return list;
}

function runStudioLint(ctx: ServerContext, body: Record<string, unknown>) {
  const text = asRequiredString(body, "text");
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  return {
    stranger: classifyStrangerPost(text),
    chair: detectChairDirection(text),
    aiSlop: detectAiSlop(text, { parentPostText: asOptString(body, "parentPostText") }),
    failureMuseum: lintFailureMuseum({
      text,
      followerCount: asOptNumber(body, "followerCount") ?? profile.followerCount,
    }),
    numericQa: extractNumericClaims(text),
    links: splitExternalLinks(text),
    listCheck: evaluateBookmarkableList({ body: text }),
  };
}

function runV2Mining(ctx: ServerContext, body: Record<string, unknown>) {
  const comments = parseV2Comments(body["comments"]);
  const sourcePostId = asOptString(body, "sourcePostId");
  const sourcePost =
    sourcePostId === undefined ? undefined : ctx.getDb().repos.posts.getPost(sourcePostId);
  const mined = mineV2Comments(
    comments,
    asOptString(body, "sourcePostBody") ?? sourcePost?.body ?? "",
  );
  if (sourcePost !== undefined && asOptBoolean(body, "persist") === true) {
    for (const cluster of mined.clusters) {
      ctx.getDb().repos.posts.createCommentMine({
        sourcePostId: sourcePost.id,
        clusterType: cluster.clusterType,
        clusterLabel: cluster.clusterLabel,
        commentCount: cluster.commentCount,
        sampleComments: [...cluster.sampleComments],
      });
    }
    ctx.emitMutation("v2_comment_mines", "mine", sourcePost.id);
  }
  return mined;
}

async function runContextPrompt(ctx: ServerContext, kind: string, body: Record<string, unknown>) {
  const db = ctx.getDb();
  if (kind === "life_interview") {
    return buildLifeInterviewPrompt({
      topicPillars: db.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label),
      existingStoryTitles: db.repos.vault.listStories().map((s) => s.title),
      starterQuestionIndex: asOptNumber(body, "starterQuestionIndex"),
      sourceLanguage: asOptString(body, "sourceLanguage"),
    });
  }
  if (!(AI_PROMPT_IDS as readonly string[]).includes(kind)) {
    throw new ValidationError(`Unknown prompt kind: ${kind}`);
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated against AI_PROMPT_IDS
  const promptId = kind as AiPromptId;
  const pack = buildContextInjectedAiPrompt(db, promptId, {
    popularPostsAndReplies: asStringArray(body, "popularPostsAndReplies"),
    popularOpinions: asStringArray(body, "popularOpinions"),
    firstLine: asOptString(body, "firstLine"),
    interviewTranscriptOverride: asOptString(body, "interviewTranscriptOverride"),
    maxPosts: asOptNumber(body, "maxPosts"),
  });
  if (asOptBoolean(body, "executeWithByok") !== true) {
    return { pack };
  }
  const byokSpec = resolveByokProvider(body, ctx);
  const completion =
    byokSpec.provider === undefined
      ? { ok: false as const, mode: "unconfigured" as const, error: "No BYOK provider configured." }
      : await ctx.getByok().complete({
          provider: byokSpec.provider,
          model: byokSpec.model,
          baseUrl: byokSpec.baseUrl,
          messages: [
            { role: "system", content: pack.systemPrompt },
            { role: "user", content: pack.promptText },
          ],
        });
  return { pack, completion };
}

function runBilingualClean(ctx: ServerContext, body: Record<string, unknown>) {
  const useByok = asOptBoolean(body, "useByok") === true;
  const byokSpec = useByok ? resolveByokProvider(body, ctx) : {};
  return cleanBilingualText(
    {
      rawText: asRequiredString(body, "rawText"),
      sourceLanguage: asOptString(body, "sourceLanguage"),
      stripHashtags: asOptBoolean(body, "stripHashtags"),
      ...byokSpec,
    },
    useByok ? ctx.getByok() : undefined,
  );
}

function listStartersForCategory(cat: string | undefined) {
  if (cat === undefined || cat.length === 0) {
    return POST_STARTERS;
  }
  if (!(STARTER_CATEGORIES as readonly string[]).includes(cat)) {
    throw new ValidationError(`Invalid starter category: ${cat}`);
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated against STARTER_CATEGORIES
  return getPostStartersByCategory(cat as PostStarterCategory);
}

export function createStudioRoutes(ctx: ServerContext) {
  return new Hono()
    .post("/lint", async (c) => {
      try {
        return c.json(runStudioLint(ctx, await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .get("/starters", (c) => {
      try {
        return c.json({ starters: listStartersForCategory(c.req.query("category")) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/bilingual/clean", async (c) => {
      try {
        return c.json(await runBilingualClean(ctx, await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/v2/mine", async (c) => {
      try {
        return c.json(runV2Mining(ctx, await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/prompts/:kind", async (c) => {
      try {
        return c.json(
          await runContextPrompt(ctx, c.req.param("kind"), await readJsonRecord(c)),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
