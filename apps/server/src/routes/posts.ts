import {
  classifyStrangerPost,
  extractNumericClaims,
  lintFailureMuseum,
  splitExternalLinks,
} from "@x-guru/core";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import { ValidationError, handleRouteError, readJsonRecord } from "../http-utils.js";
import {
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

function createPostListRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/", (c) => {
      try {
        const status = parsePostStatusFilter(c.req.query("status"));
        const rawBatch = c.req.query("batchNumber");
        const batchNumber =
          rawBatch !== undefined && rawBatch.length > 0 ? Number(rawBatch) : undefined;
        const topicPillarId = c.req.query("topicPillarId");
        return c.json(
          { posts: ctx.getDb().repos.posts.listPosts({ status, batchNumber, topicPillarId }) },
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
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
    .get("/resurrection", (c) =>
      c.json({ posts: ctx.getDb().repos.posts.listResurrectionCandidates() }, 200),
    );
}

function createPostItemRoutes(ctx: ServerContext) {
  return new Hono()
    .post("/", async (c) => {
      try {
        const post = ctx
          .getDb()
          .repos.posts.createScratchPost(buildCreatePostInput(await readJsonRecord(c)));
        ctx.emitMutation("posts", "create", post.id);
        return c.json({ post }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .get("/:id", (c) => {
      const details = getPostDetails(ctx, c.req.param("id"));
      return details === null
        ? c.json({ error: `Post ${c.req.param("id")} not found.`, code: "NOT_FOUND" }, 404)
        : c.json(details, 200);
    })
    .patch("/:id", async (c) => {
      try {
        const post = ctx
          .getDb()
          .repos.posts.updatePost(c.req.param("id"), buildUpdatePostInput(await readJsonRecord(c)));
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

export function createPostsRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createPostListRoutes(ctx))
    .route("/", createPostItemRoutes(ctx))
    .put("/:id/hooks", async (c) => {
      try {
        const postId = c.req.param("id");
        const body = await readJsonRecord(c);
        const hooks = ctx
          .getDb()
          .repos.posts.upsertHookCandidates(postId, parseHookCandidatesInput(body["candidates"]));
        ctx.emitMutation("hook_candidates", "upsert", postId);
        return c.json({ hooks }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/:id/hooks/:slot/select", (c) => {
      try {
        const postId = c.req.param("id");
        const slot = Number(c.req.param("slot"));
        if (slot !== 1 && slot !== 2 && slot !== 3 && slot !== 4 && slot !== 5) {
          throw new ValidationError("Hook slot must be 1..5.");
        }
        const hook = ctx.getDb().repos.posts.selectHookCandidate(postId, slot);
        ctx.emitMutation("hook_candidates", "select", postId);
        return c.json({ hook }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .route("/", createPostLifecycleRoutes(ctx));
}
