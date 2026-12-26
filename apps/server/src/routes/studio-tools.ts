import {
  CONTENT_SHAPES,
  type ContentShapeId,
  FIVE_LINE_HOOK_SLOTS,
  FIVE_VIRAL_FORMAT_CRITERIA,
  HOOK_ARCHETYPES,
  HOOK_ARCHETYPE_IDS,
  type HookArchetypeId,
  type ViralFormatCriteriaInput,
  checkDishwasherClarity,
  checkHookPayoff,
  detectUnimpressedPersonMilestone,
  evaluateFiveLineHooks,
  fillHookFrame,
  generateOneToFivePivots,
  parseSendabilitySentence,
  scoreViralFormat,
  validateSendability,
} from "@x-guru/core";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asStringArray,
  handleRouteError,
  jsonValidator,
  parseEnum,
} from "../http-utils.js";
import { createVisualAssetsRoutes } from "./studio-visuals.js";

const CONTENT_SHAPE_IDS: readonly ContentShapeId[] = CONTENT_SHAPES.map((s) => s.id);

export interface CheckHooksRequest {
  readonly line1?: string;
  readonly line2?: string;
  readonly fullText?: string;
  readonly fiveLines?: readonly string[];
  readonly selectedSlot?: number;
  readonly archetypeId?: HookArchetypeId;
  readonly frameValues?: readonly string[];
}

export interface SendabilityRequest {
  readonly recipient?: string;
  readonly reason?: string;
  readonly sentence?: string;
}

export interface MultiplyIdeaRequest {
  readonly sourcePostId?: string;
  readonly title?: string;
  readonly coreIdea?: string;
  readonly currentPerson?: string;
  readonly currentShape?: string;
  readonly bestComment?: string;
}

function normalizeContentShape(raw: string | undefined | null): ContentShapeId | undefined {
  if (raw === undefined || raw === null || raw.trim().length === 0) {
    return undefined;
  }
  const mapped = raw === "before_after" ? "before_and_after" : raw;
  return parseEnum(mapped, CONTENT_SHAPE_IDS, "content shape");
}

function parseHooksCheckBody(body: Record<string, unknown>): CheckHooksRequest {
  return {
    line1: asOptString(body, "line1"),
    line2: asOptString(body, "line2"),
    fullText: asOptString(body, "fullText"),
    fiveLines: Array.isArray(body["fiveLines"]) ? asStringArray(body, "fiveLines") : undefined,
    selectedSlot: asOptNumber(body, "selectedSlot"),
    archetypeId: parseEnum(
      asOptString(body, "archetypeId"),
      HOOK_ARCHETYPE_IDS,
      "hook archetypeId",
    ),
    frameValues: Array.isArray(body["frameValues"])
      ? asStringArray(body, "frameValues")
      : undefined,
  };
}

function evaluateHooksCheck(input: CheckHooksRequest) {
  const firstLine = input.line1 ?? input.fiveLines?.at(0) ?? "";
  const secondLine = input.line2 ?? "";
  const fullText = input.fullText ?? [firstLine, secondLine].filter((s) => s.length > 0).join("\n");
  return {
    dishwasher: checkDishwasherClarity(firstLine),
    payoff: secondLine.length > 0 ? checkHookPayoff(firstLine, secondLine) : null,
    milestone: detectUnimpressedPersonMilestone(fullText),
    fiveLine:
      input.fiveLines === undefined
        ? null
        : evaluateFiveLineHooks(input.fiveLines, input.selectedSlot),
    filledFrame:
      input.archetypeId === undefined
        ? null
        : fillHookFrame(input.archetypeId, input.frameValues ?? []),
  };
}

function evaluateSendabilityBody(input: SendabilityRequest) {
  if (input.sentence !== undefined && input.sentence.trim().length > 0) {
    const parsed = parseSendabilitySentence(input.sentence);
    if (parsed !== null) {
      return validateSendability(parsed);
    }
  }
  return validateSendability({ recipient: input.recipient ?? "", reason: input.reason ?? "" });
}

function runMultiplyIdea(ctx: ServerContext, input: MultiplyIdeaRequest) {
  const sourcePost =
    input.sourcePostId === undefined
      ? undefined
      : ctx.getDb().repos.posts.getPost(input.sourcePostId);
  const title = input.title ?? sourcePost?.body.split("\n")[0]?.trim() ?? "";
  const coreIdea = input.coreIdea ?? sourcePost?.body ?? "";
  if (title.length === 0 || coreIdea.length === 0) {
    throw new ValidationError("Provide title & coreIdea, or a valid sourcePostId.");
  }
  const currentShape =
    normalizeContentShape(input.currentShape) ??
    normalizeContentShape(sourcePost?.shape === "other" ? undefined : sourcePost?.shape);
  return {
    pivots: generateOneToFivePivots({
      title,
      coreIdea,
      currentPerson: input.currentPerson,
      currentShape,
      bestComment: input.bestComment,
    }),
  };
}

function createHooksAndSendabilityRoutes() {
  return new Hono()
    .get("/hooks/archetypes", (c) =>
      c.json({ archetypes: HOOK_ARCHETYPES, fiveLineSlots: FIVE_LINE_HOOK_SLOTS }, 200),
    )
    .post("/hooks/check", jsonValidator<CheckHooksRequest>(parseHooksCheckBody), (c) =>
      c.json(evaluateHooksCheck(c.req.valid("json")), 200),
    )
    .post(
      "/sendability",
      jsonValidator<SendabilityRequest>((body) => ({
        recipient: asOptString(body, "recipient"),
        reason: asOptString(body, "reason"),
        sentence: asOptString(body, "sentence"),
      })),
      (c) => c.json(evaluateSendabilityBody(c.req.valid("json")), 200),
    );
}

function createFormatAndMultiplyRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/multiply",
      jsonValidator<MultiplyIdeaRequest>((body) => ({
        sourcePostId: asOptString(body, "sourcePostId"),
        title: asOptString(body, "title"),
        coreIdea: asOptString(body, "coreIdea"),
        currentPerson: asOptString(body, "currentPerson"),
        currentShape: asOptString(body, "currentShape"),
        bestComment: asOptString(body, "bestComment"),
      })),
      (c) => {
        try {
          return c.json(runMultiplyIdea(ctx, c.req.valid("json")), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/format-score",
      jsonValidator<ViralFormatCriteriaInput>((body) => ({
        oneSecondGrasp: asOptBoolean(body, "oneSecondGrasp") === true,
        selfLocation: asOptBoolean(body, "selfLocation") === true,
        slightlyWrong: asOptBoolean(body, "slightlyWrong") === true,
        oneToOneSendable: asOptBoolean(body, "oneToOneSendable") === true,
        tuesdayPotatoRepeatable: asOptBoolean(body, "tuesdayPotatoRepeatable") === true,
      })),
      (c) =>
        c.json(
          {
            scorecard: scoreViralFormat(c.req.valid("json")),
            criteria: FIVE_VIRAL_FORMAT_CRITERIA,
          },
          200,
        ),
    );
}

export function createStudioToolsRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createHooksAndSendabilityRoutes())
    .route("/", createFormatAndMultiplyRoutes(ctx))
    .route("/", createVisualAssetsRoutes(ctx));
}
