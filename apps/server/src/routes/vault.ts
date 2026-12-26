import { evaluateProfileMatch, validateFourLineIntro } from "@x-guru/core";
import { LIFE_INTERVIEW_STARTER_QUESTIONS, LIFE_INTERVIEW_VERBATIM_PROMPT } from "@x-guru/core/ai";
import type {
  CreateInterviewSessionInput,
  CreateIntroVersionInput,
  CreateStoryInput,
  UpdateIntroMetricsInput,
  UpdateStoryInput,
} from "@x-guru/core/db";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parseRequiredEnum,
  queryValidator,
} from "../http-utils.js";

const INTERVIEW_ROLES = ["interviewer", "creator"] as const;

export interface AppendInterviewTurnRequest {
  readonly role: "interviewer" | "creator";
  readonly rawText: string;
  readonly sharpenedEnglish?: string;
  readonly languageHint?: string;
}

export interface ProfileAuditRequest {
  readonly faceBiggerThanBackground?: boolean;
  readonly readerBenefitBio?: boolean;
  readonly pinnedFourLines?: boolean;
  readonly topFivePostsMatch?: boolean;
  readonly bioText?: string;
}

function parseCreateInterview(body: Record<string, unknown>): CreateInterviewSessionInput {
  return {
    title: asRequiredString(body, "title"),
    sourceLanguage: asOptString(body, "sourceLanguage"),
    starterQuestionIndex: asOptNumber(body, "starterQuestionIndex") ?? null,
  };
}

function parseInterviewTurn(body: Record<string, unknown>): AppendInterviewTurnRequest {
  return {
    role: parseRequiredEnum(asRequiredString(body, "role"), INTERVIEW_ROLES, "role"),
    rawText: asRequiredString(body, "rawText"),
    sharpenedEnglish: asOptString(body, "sharpenedEnglish"),
    languageHint: asOptString(body, "languageHint"),
  };
}

function parseCreateStory(body: Record<string, unknown>): CreateStoryInput {
  return {
    interviewSessionId: asNullableString(body, "interviewSessionId"),
    topicPillarId: asNullableString(body, "topicPillarId"),
    title: asRequiredString(body, "title"),
    rawNote: asRequiredString(body, "rawNote"),
    sharpDetail: asRequiredString(body, "sharpDetail"),
    onlyIKnowFact: asRequiredString(body, "onlyIKnowFact"),
  };
}

function parseUpdateStory(body: Record<string, unknown>): UpdateStoryInput {
  return {
    topicPillarId: asNullableString(body, "topicPillarId"),
    title: asOptString(body, "title"),
    rawNote: asOptString(body, "rawNote"),
    sharpDetail: asOptString(body, "sharpDetail"),
    onlyIKnowFact: asOptString(body, "onlyIKnowFact"),
  };
}

function parseCreateIntro(body: Record<string, unknown>): CreateIntroVersionInput {
  return {
    line1Number: asRequiredString(body, "line1Number"),
    line2Role: asRequiredString(body, "line2Role"),
    line3Splinter: asRequiredString(body, "line3Splinter"),
    line4Who: asRequiredString(body, "line4Who"),
    durationSec: asOptNumber(body, "durationSec") ?? 0,
    xPostId: asNullableString(body, "xPostId"),
    isPinned: asOptBoolean(body, "isPinned"),
  };
}

function parseIntroMetrics(body: Record<string, unknown>): UpdateIntroMetricsInput {
  return {
    xPostId: asNullableString(body, "xPostId"),
    views: asOptNumber(body, "views"),
    replies: asOptNumber(body, "replies"),
    bookmarks: asOptNumber(body, "bookmarks"),
    followsGained: asOptNumber(body, "followsGained"),
  };
}

function parseProfileAudit(body: Record<string, unknown>): ProfileAuditRequest {
  return {
    faceBiggerThanBackground: asOptBoolean(body, "faceBiggerThanBackground"),
    readerBenefitBio: asOptBoolean(body, "readerBenefitBio"),
    pinnedFourLines: asOptBoolean(body, "pinnedFourLines"),
    topFivePostsMatch: asOptBoolean(body, "topFivePostsMatch"),
    bioText: asOptString(body, "bioText"),
  };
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
    .post("/interviews", jsonValidator<CreateInterviewSessionInput>(parseCreateInterview), (c) => {
      try {
        const session = ctx.getDb().repos.vault.createInterviewSession(c.req.valid("json"));
        ctx.emitMutation("interview_sessions", "create", session.id);
        return c.json({ session }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post(
      "/interviews/:id/turns",
      jsonValidator<AppendInterviewTurnRequest>(parseInterviewTurn),
      (c) => {
        try {
          const session = ctx
            .getDb()
            .repos.vault.appendInterviewTurn(c.req.param("id"), c.req.valid("json"));
          ctx.emitMutation("interview_sessions", "turn", session.id);
          return c.json({ session }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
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
    .get(
      "/stories",
      queryValidator((q): { readonly topicPillarId?: string } => ({
        topicPillarId: asQueryString(q, "topicPillarId"),
      })),
      (c) =>
        c.json(
          {
            stories: ctx
              .getDb()
              .repos.vault.listStories({ topicPillarId: c.req.valid("query").topicPillarId }),
          },
          200,
        ),
    )
    .post("/stories", jsonValidator<CreateStoryInput>(parseCreateStory), (c) => {
      try {
        const story = ctx.getDb().repos.vault.createStory(c.req.valid("json"));
        ctx.emitMutation("story_bank", "create", story.id);
        return c.json({ story }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .patch("/stories/:id", jsonValidator<UpdateStoryInput>(parseUpdateStory), (c) => {
      try {
        const story = ctx.getDb().repos.vault.updateStory(c.req.param("id"), c.req.valid("json"));
        ctx.emitMutation("story_bank", "update", story.id);
        return c.json({ story }, 200);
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

function createIntroVersionWithValidation(ctx: ServerContext, input: CreateIntroVersionInput) {
  const validation = validateFourLineIntro({
    line1: input.line1Number,
    line2: input.line2Role,
    line3: input.line3Splinter,
    line4: input.line4Who,
  });
  const intro = ctx.getDb().repos.vault.createIntroVersion(input);
  ctx.emitMutation("intro_versions", "create", intro.id);
  return { intro, validation };
}

function createIntroRoutes(ctx: ServerContext) {
  return new Hono()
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
    .post("/intros", jsonValidator<CreateIntroVersionInput>(parseCreateIntro), (c) => {
      try {
        return c.json(createIntroVersionWithValidation(ctx, c.req.valid("json")), 201);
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
    .patch(
      "/intros/:id/metrics",
      jsonValidator<UpdateIntroMetricsInput>(parseIntroMetrics),
      (c) => {
        try {
          const intro = ctx
            .getDb()
            .repos.vault.updateIntroMetrics(c.req.param("id"), c.req.valid("json"));
          ctx.emitMutation("intro_versions", "metrics", intro.id);
          return c.json({ intro }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}

function createProfileAuditRoutes(ctx: ServerContext) {
  return new Hono().post(
    "/profile-audit",
    jsonValidator<ProfileAuditRequest>(parseProfileAudit),
    (c) => {
      const input = c.req.valid("json");
      const profile = ctx.getDb().repos.profile.getOrCreateProfile();
      const pinned = ctx.getDb().repos.vault.getPinnedIntro();
      const bioText = input.bioText ?? profile.bio;
      return c.json(
        evaluateProfileMatch({
          faceBiggerThanBackground: input.faceBiggerThanBackground ?? profile.avatarPath !== null,
          readerBenefitBio: input.readerBenefitBio ?? bioText.trim().length > 0,
          pinnedFourLines:
            input.pinnedFourLines ?? (pinned !== undefined || profile.pinnedPostId !== null),
          topFivePostsMatch: input.topFivePostsMatch ?? true,
          bioText,
        }),
        200,
      );
    },
  );
}

export function createVaultRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createInterviewRoutes(ctx))
    .route("/", createStoryRoutes(ctx))
    .route("/", createIntroRoutes(ctx))
    .route("/", createProfileAuditRoutes(ctx));
}
