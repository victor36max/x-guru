import { validateMovingTrainQuote } from "@x-guru/core";
import { buildQuoteIntentUrl } from "@x-guru/core/xapi";
import { Hono } from "hono";
import {
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  jsonValidator,
} from "../http-utils.js";

export interface QuoteCoachRequest {
  readonly quoteText: string;
  readonly quotePostUrl?: string;
  readonly sourceAgeMinutes?: number;
  readonly sourceIsClimbing?: boolean;
  readonly topic?: string;
  readonly topicHasPulse?: boolean;
  readonly canStayForFirst20Replies?: boolean;
  readonly sourceQuotesCount?: number;
  readonly sourceViews?: number;
}

export function createQuoteCoachRoutes() {
  return new Hono().post(
    "/quote-coach",
    jsonValidator<QuoteCoachRequest>((body) => ({
      quoteText: asRequiredString(body, "quoteText"),
      quotePostUrl: asOptString(body, "quotePostUrl"),
      sourceAgeMinutes: asOptNumber(body, "sourceAgeMinutes"),
      sourceIsClimbing: asOptBoolean(body, "sourceIsClimbing"),
      topic: asOptString(body, "topic"),
      topicHasPulse: asOptBoolean(body, "topicHasPulse"),
      canStayForFirst20Replies: asOptBoolean(body, "canStayForFirst20Replies"),
      sourceQuotesCount: asOptNumber(body, "sourceQuotesCount"),
      sourceViews: asOptNumber(body, "sourceViews"),
    })),
    (c) => {
      const input = c.req.valid("json");
      const validation = validateMovingTrainQuote({
        sourceAgeMinutes: input.sourceAgeMinutes ?? 30,
        sourceIsClimbing: input.sourceIsClimbing ?? true,
        topic: input.topic ?? "building",
        topicHasPulse: input.topicHasPulse,
        quoteText: input.quoteText,
        canStayForFirst20Replies: input.canStayForFirst20Replies ?? true,
        sourceQuotesCount: input.sourceQuotesCount,
        sourceViews: input.sourceViews,
      });
      return c.json(
        {
          validation,
          intentUrl:
            input.quotePostUrl === undefined
              ? null
              : buildQuoteIntentUrl({ quotePostUrl: input.quotePostUrl, text: input.quoteText }),
        },
        200,
      );
    },
  );
}
