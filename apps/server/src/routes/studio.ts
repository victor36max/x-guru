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
  validateByokBaseUrl,
} from "@x-guru/core/ai";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parseEnum,
  parseRequiredEnum,
  queryValidator,
} from "../http-utils.js";
import {
  type BilingualCleanRequest,
  type ContextPromptRequest,
  type ParsedV2MineRequest,
  type StudioLintRequest,
  type V2MineRequest,
  parseBilingualCleanBody,
  parseContextPromptBody,
  parseV2Comments,
} from "./studio-parsers.js";
import { createStudioToolsRoutes } from "./studio-tools.js";

const STARTER_CATEGORIES: readonly PostStarterCategory[] = [
  "from_your_life",
  "from_your_work",
  "about_them",
  "to_start_an_argument",
];
const AI_PROMPT_IDS: readonly AiPromptId[] = [
  "finding_argument",
  "finding_angle",
  "attacking_hook",
  "reading_numbers",
];

function resolveSavedBaseUrl(
  provider: ByokProviderId,
  savedBaseUrl: string | undefined,
): string | undefined {
  if (savedBaseUrl === undefined || savedBaseUrl.trim().length === 0) {
    return undefined;
  }
  const checked = validateByokBaseUrl(provider, savedBaseUrl);
  if (!checked.ok) {
    throw new ValidationError(checked.error);
  }
  return checked.baseUrl;
}

function resolveByokProvider(
  provider: ByokProviderId | undefined,
  model: string | undefined,
  ctx: ServerContext,
): { readonly provider?: ByokProviderId; readonly model?: string; readonly baseUrl?: string } {
  const saved = ctx.getDb().repos.profile.getOrCreateProfile().byokLlmConfigJson;
  if (provider !== undefined) {
    const savedBase = saved !== null && saved.provider === provider ? saved.baseUrl : undefined;
    return { provider, model, baseUrl: resolveSavedBaseUrl(provider, savedBase) };
  }
  if (saved !== null && isByokProviderId(saved.provider)) {
    return {
      provider: saved.provider,
      model: model ?? saved.model,
      baseUrl: resolveSavedBaseUrl(saved.provider, saved.baseUrl),
    };
  }
  return {};
}

function runStudioLint(ctx: ServerContext, input: StudioLintRequest) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  return {
    stranger: classifyStrangerPost(input.text),
    chair: detectChairDirection(input.text),
    aiSlop: detectAiSlop(input.text, { parentPostText: input.parentPostText }),
    failureMuseum: lintFailureMuseum({
      text: input.text,
      followerCount: input.followerCount ?? profile.followerCount,
    }),
    numericQa: extractNumericClaims(input.text),
    links: splitExternalLinks(input.text),
    listCheck: evaluateBookmarkableList({ body: input.text }),
  };
}

function runV2Mining(ctx: ServerContext, input: ParsedV2MineRequest) {
  const sourcePost =
    input.sourcePostId === undefined
      ? undefined
      : ctx.getDb().repos.posts.getPost(input.sourcePostId);
  const mined = mineV2Comments(input.comments, input.sourcePostBody ?? sourcePost?.body ?? "");
  if (sourcePost !== undefined && input.persist === true) {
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

async function runContextPrompt(ctx: ServerContext, kind: string, input: ContextPromptRequest) {
  const db = ctx.getDb();
  if (kind === "life_interview") {
    return buildLifeInterviewPrompt({
      topicPillars: db.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label),
      existingStoryTitles: db.repos.vault.listStories().map((s) => s.title),
      starterQuestionIndex: input.starterQuestionIndex,
      sourceLanguage: input.sourceLanguage,
    });
  }
  const promptId = parseRequiredEnum(kind, AI_PROMPT_IDS, "prompt kind");
  const pack = buildContextInjectedAiPrompt(db, promptId, {
    popularPostsAndReplies: input.popularPostsAndReplies,
    popularOpinions: input.popularOpinions,
    firstLine: input.firstLine,
    interviewTranscriptOverride: input.interviewTranscriptOverride,
    maxPosts: input.maxPosts,
  });
  if (input.executeWithByok !== true) {
    return { pack };
  }
  const byokSpec = resolveByokProvider(input.provider, input.model, ctx);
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

function createStudioCoreRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/lint",
      jsonValidator<StudioLintRequest>((body) => ({
        text: asRequiredString(body, "text"),
        parentPostText: asOptString(body, "parentPostText"),
        followerCount: asOptNumber(body, "followerCount"),
      })),
      (c) => c.json(runStudioLint(ctx, c.req.valid("json")), 200),
    )
    .get(
      "/starters",
      queryValidator((q): { readonly category?: PostStarterCategory } => ({
        category: parseEnum(asQueryString(q, "category"), STARTER_CATEGORIES, "starter category"),
      })),
      (c) => {
        const { category } = c.req.valid("query");
        const starters =
          category === undefined ? POST_STARTERS : getPostStartersByCategory(category);
        return c.json({ starters }, 200);
      },
    )
    .post(
      "/bilingual/clean",
      jsonValidator<BilingualCleanRequest>(parseBilingualCleanBody),
      async (c) => {
        try {
          const input = c.req.valid("json");
          const useByok = input.useByok === true;
          const byokSpec = useByok ? resolveByokProvider(input.provider, input.model, ctx) : {};
          return c.json(
            await cleanBilingualText(
              {
                rawText: input.rawText,
                sourceLanguage: input.sourceLanguage,
                stripHashtags: input.stripHashtags,
                ...byokSpec,
              },
              useByok ? ctx.getByok() : undefined,
            ),
            200,
          );
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

function createStudioAiRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/v2/mine",
      jsonValidator<V2MineRequest, ParsedV2MineRequest>((body) => ({
        comments: parseV2Comments(body["comments"]),
        sourcePostId: asOptString(body, "sourcePostId"),
        sourcePostBody: asOptString(body, "sourcePostBody"),
        persist: asOptBoolean(body, "persist"),
      })),
      (c) => {
        try {
          return c.json(runV2Mining(ctx, c.req.valid("json")), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/prompts/:kind",
      jsonValidator<ContextPromptRequest>(parseContextPromptBody),
      async (c) => {
        try {
          return c.json(await runContextPrompt(ctx, c.req.param("kind"), c.req.valid("json")), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

export function createStudioRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createStudioCoreRoutes(ctx))
    .route("/", createStudioAiRoutes(ctx))
    .route("/", createStudioToolsRoutes(ctx));
}
