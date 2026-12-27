import { evaluateProfileMatch } from "@x-guru/core";
import { Hono } from "hono";
import { type ServerContext, resolvePinnedPostText } from "../context.js";
import { asOptBoolean, asOptNumber, asOptString, jsonValidator } from "../http-utils.js";

export interface ProfileAuditRequest {
  readonly faceBiggerThanBackground?: boolean;
  readonly readerBenefitBio?: boolean;
  readonly pinnedFourLines?: boolean;
  readonly topFivePostsMatch?: boolean;
  readonly bioText?: string;
  readonly pinnedPostText?: string;
  readonly followingCount?: number;
  readonly mutualCount?: number;
}

function parseProfileAudit(body: Record<string, unknown>): ProfileAuditRequest {
  return {
    faceBiggerThanBackground: asOptBoolean(body, "faceBiggerThanBackground"),
    readerBenefitBio: asOptBoolean(body, "readerBenefitBio"),
    pinnedFourLines: asOptBoolean(body, "pinnedFourLines"),
    topFivePostsMatch: asOptBoolean(body, "topFivePostsMatch"),
    bioText: asOptString(body, "bioText"),
    pinnedPostText: asOptString(body, "pinnedPostText"),
    followingCount: asOptNumber(body, "followingCount"),
    mutualCount: asOptNumber(body, "mutualCount"),
  };
}

export function createProfileAuditRoutes(ctx: ServerContext) {
  return new Hono().post(
    "/profile-audit",
    jsonValidator<ProfileAuditRequest>(parseProfileAudit),
    (c) => {
      const input = c.req.valid("json");
      const db = ctx.getDb();
      const profile = db.repos.profile.getOrCreateProfile();
      const bioText = input.bioText ?? profile.bio;
      const mutualStats = db.repos.engagement.getMutualCircleStats(ctx.now().toISOString());
      const hasPinned =
        db.repos.vault.getPinnedIntro() !== undefined || profile.pinnedPostId !== null;
      return c.json(
        evaluateProfileMatch({
          faceBiggerThanBackground: input.faceBiggerThanBackground ?? profile.avatarPath !== null,
          readerBenefitBio: input.readerBenefitBio ?? bioText.trim().length > 0,
          pinnedFourLines: input.pinnedFourLines ?? hasPinned,
          topFivePostsMatch: input.topFivePostsMatch ?? true,
          bioText,
          pinnedPostText: input.pinnedPostText ?? resolvePinnedPostText(db) ?? undefined,
          followingCount: input.followingCount ?? profile.followingCount,
          mutualCount: input.mutualCount ?? mutualStats.mutualCount,
        }),
        200,
      );
    },
  );
}
