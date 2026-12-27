import {
  type PostStatus,
  classifyStrangerPost,
  extractNumericClaims,
  lintFailureMuseum,
  selectResurrectionCandidates,
  selectWeeklyTopBookmarkedPosts,
  splitExternalLinks,
} from "@x-guru/core";
import type { CreateScratchPostInput, HookCandidateInput, UpdatePostInput } from "@x-guru/core/db";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parsePositiveIntQuery,
  queryValidator,
} from "../http-utils.js";
import {
  type CreatePostRequest,
  type LinkCommentMinesV2Request,
  type UpsertHooksRequest,
  buildCreatePostInput,
  buildUpdatePostInput,
  parseHookCandidatesInput,
  parsePostStatusFilter,
} from "./posts-helpers.js";
import { createPostLifecycleRoutes } from "./posts-lifecycle.js";

function getPostDetails(ctx: ServerContext, postId: string) {
  const db = ctx.getDb();
  const post = db.repos.posts.getPost(postId);
  if (post === undefined) {
    return null;
  }
  const profile = db.repos.profile.getOrCreateProfile();
  return {
    post,
    hooks: db.repos.posts.listHookCandidates(postId),
    visualAssets: db.repos.posts.listVisualAssets(postId),
    commentMines: db.repos.posts.listCommentMines(postId),
    diagnostics: {
      stranger: classifyStrangerPost(post.body),
      links: splitExternalLinks(post.body),
      failureMuseum: lintFailureMuseum({ text: post.body, followerCount: profile.followerCount }),
      numericQa: extractNumericClaims(post.body),
    },
  };
}

function buildResurrectionListPayload(ctx: ServerContext) {
  const candidates = ctx.getDb().repos.posts.listResurrectionCandidates();
  const evaluations = selectResurrectionCandidates(
    candidates.map((post) => ({
      id: post.id,
      publishedAtMs: Date.parse(post.publishedAt ?? post.createdAt),
      views: post.views,
      gatePassed: post.gatePassed,
      retryCount: post.retryCount,
      nextRetryAtMs: post.nextRetryAt === null ? null : Date.parse(post.nextRetryAt),
    })),
    ctx.now().getTime(),
  );
  return { posts: candidates, evaluations };
}

function createPostListRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/",
      queryValidator(
        (
          q,
        ): {
          readonly status?: PostStatus;
          readonly batchNumber?: number;
          readonly topicPillarId?: string;
        } => ({
          status: parsePostStatusFilter(asQueryString(q, "status")),
          batchNumber: parsePositiveIntQuery(asQueryString(q, "batchNumber"), "batchNumber", 1),
          topicPillarId: asQueryString(q, "topicPillarId"),
        }),
      ),
      (c) => c.json({ posts: ctx.getDb().repos.posts.listPosts(c.req.valid("query")) }, 200),
    )
    .get("/expired-scratch", (c) =>
      c.json(
        { posts: ctx.getDb().repos.posts.listExpiredScratchPosts(ctx.now().toISOString()) },
        200,
      ),
    )
    .get("/self-quote-due", (c) =>
      c.json(
        { posts: ctx.getDb().repos.posts.listSelfQuoteDuePosts(ctx.now().toISOString()) },
        200,
      ),
    )
    .get("/resurrection", (c) => c.json(buildResurrectionListPayload(ctx), 200))
    .get("/top-bookmarks", (c) => {
      const published = ctx.getDb().repos.posts.listPosts({ status: "published" });
      return c.json(selectWeeklyTopBookmarkedPosts(published, ctx.now().getTime()), 200);
    });
}

function createPostItemRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/",
      jsonValidator<CreatePostRequest, CreateScratchPostInput>(buildCreatePostInput),
      (c) => {
        try {
          const post = ctx.getDb().repos.posts.createScratchPost(c.req.valid("json"));
          ctx.emitMutation("posts", "create", post.id);
          return c.json({ post }, 201);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .get("/:id", (c) => {
      const details = getPostDetails(ctx, c.req.param("id"));
      return details === null
        ? c.json({ error: `Post ${c.req.param("id")} not found.`, code: "NOT_FOUND" }, 404)
        : c.json(details, 200);
    })
    .patch("/:id", jsonValidator<UpdatePostInput>(buildUpdatePostInput), (c) => {
      try {
        const post = ctx.getDb().repos.posts.updatePost(c.req.param("id"), c.req.valid("json"));
        ctx.emitMutation("posts", "update", post.id);
        return c.json({ post }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .delete("/:id", (c) => {
      const id = c.req.param("id");
      if (!ctx.getDb().repos.posts.deletePost(id)) {
        return c.json({ error: `Post ${id} not found.`, code: "NOT_FOUND" }, 404);
      }
      ctx.emitMutation("posts", "delete", id);
      return c.json({ deleted: true, id }, 200);
    });
}

function selectHookSlot(ctx: ServerContext, postId: string, rawSlot: string) {
  const slot = Number(rawSlot);
  if (slot !== 1 && slot !== 2 && slot !== 3 && slot !== 4 && slot !== 5) {
    throw new ValidationError("Hook slot must be 1..5.");
  }
  const hook = ctx.getDb().repos.posts.selectHookCandidate(postId, slot);
  ctx.emitMutation("hook_candidates", "select", postId);
  return hook;
}

function createPostArtifactRoutes(ctx: ServerContext) {
  return new Hono()
    .put(
      "/:id/hooks",
      jsonValidator<UpsertHooksRequest, HookCandidateInput[]>((body) =>
        parseHookCandidatesInput(body["candidates"]),
      ),
      (c) => {
        try {
          const postId = c.req.param("id");
          const hooks = ctx.getDb().repos.posts.upsertHookCandidates(postId, c.req.valid("json"));
          ctx.emitMutation("hook_candidates", "upsert", postId);
          return c.json({ hooks }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post("/:id/hooks/:slot/select", (c) => {
      try {
        return c.json({ hook: selectHookSlot(ctx, c.req.param("id"), c.req.param("slot")) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post(
      "/:id/comment-mines/link-v2",
      jsonValidator<LinkCommentMinesV2Request>((body) => ({
        v2PostId: asRequiredString(body, "v2PostId"),
      })),
      (c) => {
        try {
          const sourcePostId = c.req.param("id");
          const mines = ctx
            .getDb()
            .repos.posts.linkCommentMinesToV2(sourcePostId, c.req.valid("json").v2PostId);
          ctx.emitMutation("v2_comment_mines", "link_v2", sourcePostId);
          return c.json({ mines }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

export function createPostsRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createPostListRoutes(ctx))
    .route("/", createPostItemRoutes(ctx))
    .route("/", createPostArtifactRoutes(ctx))
    .route("/", createPostLifecycleRoutes(ctx));
}
