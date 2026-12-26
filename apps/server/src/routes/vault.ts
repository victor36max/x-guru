import { evaluateProfileMatch, validateFourLineIntro } from "@x-guru/core";
import { LIFE_INTERVIEW_STARTER_QUESTIONS, LIFE_INTERVIEW_VERBATIM_PROMPT } from "@x-guru/core/ai";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  handleRouteError,
  readJsonRecord,
} from "../http-utils.js";

function appendInterviewTurnFromBody(
  ctx: ServerContext,
  id: string,
  body: Record<string, unknown>,
) {
  const role = asRequiredString(body, "role");
  if (role !== "interviewer" && role !== "creator") {
    throw new ValidationError('role must be "interviewer" or "creator".');
  }
  const session = ctx.getDb().repos.vault.appendInterviewTurn(id, {
    role,
    rawText: asRequiredString(body, "rawText"),
    sharpenedEnglish: asOptString(body, "sharpenedEnglish"),
    languageHint: asOptString(body, "languageHint"),
  });
  ctx.emitMutation("interview_sessions", "turn", session.id);
  return session;
}

function createIntroFromBody(ctx: ServerContext, body: Record<string, unknown>) {
  const line1Number = asRequiredString(body, "line1Number");
  const line2Role = asRequiredString(body, "line2Role");
  const line3Splinter = asRequiredString(body, "line3Splinter");
  const line4Who = asRequiredString(body, "line4Who");
  const validation = validateFourLineIntro({
    line1: line1Number,
    line2: line2Role,
    line3: line3Splinter,
    line4: line4Who,
  });
  const intro = ctx.getDb().repos.vault.createIntroVersion({
    line1Number,
    line2Role,
    line3Splinter,
    line4Who,
    durationSec: asOptNumber(body, "durationSec") ?? 0,
    xPostId: asNullableString(body, "xPostId"),
    isPinned: asOptBoolean(body, "isPinned"),
  });
  ctx.emitMutation("intro_versions", "create", intro.id);
  return { intro, validation };
}

function runProfileAudit(ctx: ServerContext, body: Record<string, unknown>) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  const pinned = ctx.getDb().repos.vault.getPinnedIntro();
  const bioText = asOptString(body, "bioText") ?? profile.bio;
  return evaluateProfileMatch({
    faceBiggerThanBackground:
      asOptBoolean(body, "faceBiggerThanBackground") ?? profile.avatarPath !== null,
    readerBenefitBio: asOptBoolean(body, "readerBenefitBio") ?? bioText.trim().length > 0,
    pinnedFourLines:
      asOptBoolean(body, "pinnedFourLines") ??
      (pinned !== undefined || profile.pinnedPostId !== null),
    topFivePostsMatch: asOptBoolean(body, "topFivePostsMatch") ?? true,
    bioText,
  });
}

function createInterviewRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/interviews", (c) =>
      c.json(
        {
          verbatimPrompt: LIFE_INTERVIEW_VERBATIM_PROMPT,
          starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
          sessions: ctx.getDb().repos.vault.listInterviewSessions(),
        },
        200,
      ),
    )
    .post("/interviews", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const session = ctx.getDb().repos.vault.createInterviewSession({
          title: asRequiredString(body, "title"),
          sourceLanguage: asOptString(body, "sourceLanguage"),
          starterQuestionIndex: asOptNumber(body, "starterQuestionIndex") ?? null,
        });
        ctx.emitMutation("interview_sessions", "create", session.id);
        return c.json({ session }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/interviews/:id/turns", async (c) => {
      try {
        return c.json(
          { session: appendInterviewTurnFromBody(ctx, c.req.param("id"), await readJsonRecord(c)) },
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/interviews/:id/complete", (c) => {
      try {
        const session = ctx.getDb().repos.vault.completeInterviewSession(c.req.param("id"));
        ctx.emitMutation("interview_sessions", "complete", session.id);
        return c.json({ session }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function createStoryRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/stories", (c) =>
      c.json(
        {
          stories: ctx
            .getDb()
            .repos.vault.listStories({ topicPillarId: c.req.query("topicPillarId") }),
        },
        200,
      ),
    )
    .post("/stories", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const story = ctx.getDb().repos.vault.createStory({
          interviewSessionId: asNullableString(body, "interviewSessionId"),
          topicPillarId: asNullableString(body, "topicPillarId"),
          title: asRequiredString(body, "title"),
          rawNote: asRequiredString(body, "rawNote"),
          sharpDetail: asRequiredString(body, "sharpDetail"),
          onlyIKnowFact: asRequiredString(body, "onlyIKnowFact"),
        });
        ctx.emitMutation("story_bank", "create", story.id);
        return c.json({ story }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .delete("/stories/:id", (c) => {
      const id = c.req.param("id");
      if (!ctx.getDb().repos.vault.deleteStory(id)) {
        return c.json({ error: `Story ${id} not found.`, code: "NOT_FOUND" }, 404);
      }
      ctx.emitMutation("story_bank", "delete", id);
      return c.json({ deleted: true, id }, 200);
    });
}

export function createVaultRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createInterviewRoutes(ctx))
    .route("/", createStoryRoutes(ctx))
    .get("/intros", (c) => {
      const db = ctx.getDb();
      return c.json(
        {
          pinned: db.repos.vault.getPinnedIntro() ?? null,
          versions: db.repos.vault.listIntroVersions(),
        },
        200,
      );
    })
    .post("/intros", async (c) => {
      try {
        return c.json(createIntroFromBody(ctx, await readJsonRecord(c)), 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/intros/:id/pin", (c) => {
      try {
        const intro = ctx.getDb().repos.vault.pinIntroVersion(c.req.param("id"));
        ctx.emitMutation("intro_versions", "pin", intro.id);
        return c.json({ intro }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/profile-audit", async (c) => {
      try {
        return c.json(runProfileAudit(ctx, await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
