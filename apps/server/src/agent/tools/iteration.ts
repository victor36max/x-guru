import { arr, bool, obj, opt, str } from "@earendil-works/pi-schema";
import { CONTENT_SHAPES, type ContentShapeId, generateOneToFivePivots } from "@x-guru/core";
import { mineV2Comments } from "@x-guru/core/ai";
import type { ServerContext } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

const CONTENT_SHAPE_IDS: readonly ContentShapeId[] = CONTENT_SHAPES.map((s) => s.id);

function normalizeContentShape(raw: string | undefined | null): ContentShapeId | undefined {
  if (raw === undefined || raw === null || raw.trim().length === 0) {
    return undefined;
  }
  const mapped = raw === "before_after" ? "before_and_after" : raw;
  return CONTENT_SHAPE_IDS.find((id) => id === mapped);
}

function makeV2MineTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_v2_mine",
    label: "V2 Comment Miner",
    description: 'Mine "you forgot" gaps and "this is wrong because" objections for same-day V2.',
    parameters: obj({
      comments: arr(str(), { minItems: 1 }),
      sourcePostId: opt(str()),
      sourcePostBody: opt(str()),
      persist: opt(bool()),
    }),
    run: (args) => {
      const db = ctx.getDb();
      const sourcePost =
        args.sourcePostId === undefined ? undefined : db.repos.posts.getPost(args.sourcePostId);
      const mined = mineV2Comments(
        args.comments.map((text) => ({ text })),
        args.sourcePostBody ?? sourcePost?.body ?? "",
      );
      if (sourcePost !== undefined && args.persist === true) {
        for (const cluster of mined.clusters) {
          db.repos.posts.createCommentMine({
            sourcePostId: sourcePost.id,
            clusterType: cluster.clusterType,
            clusterLabel: cluster.clusterLabel,
            commentCount: cluster.commentCount,
            sampleComments: [...cluster.sampleComments],
          });
        }
        ctx.emitMutation("v2_comment_mines", "create", sourcePost.id);
      }
      return { sourcePostId: sourcePost?.id ?? null, mined };
    },
  });
}

function makeMultiplyTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_multiply_idea",
    label: "1-to-5 Idea Multiplier",
    description: "Ch 12 1-to-5 Idea Multiplier generating 5 structured human-writable briefs.",
    parameters: obj({
      sourcePostId: opt(str()),
      title: opt(str()),
      coreIdea: opt(str()),
      currentPerson: opt(str()),
      currentShape: opt(str()),
      bestComment: opt(str()),
    }),
    run: (args) => {
      const db = ctx.getDb();
      const sourcePost =
        args.sourcePostId === undefined ? undefined : db.repos.posts.getPost(args.sourcePostId);
      const coreIdea = args.coreIdea ?? sourcePost?.body ?? "";
      const title = args.title ?? coreIdea.split("\n")[0]?.trim() ?? "";
      if (coreIdea.trim().length === 0 || title.length === 0) {
        throw new Error("Provide coreIdea/title or a valid sourcePostId.");
      }
      return {
        pivots: generateOneToFivePivots({
          title,
          coreIdea,
          currentPerson: args.currentPerson,
          currentShape:
            normalizeContentShape(args.currentShape) ??
            normalizeContentShape(sourcePost?.shape === "other" ? undefined : sourcePost?.shape),
          bestComment: args.bestComment,
        }),
      };
    },
  });
}

export function createIterationTools(deps: AgentToolDeps): XguruAgentTool[] {
  return [makeV2MineTool(deps.ctx), makeMultiplyTool(deps.ctx)];
}
