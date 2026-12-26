import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CONTENT_SHAPES, type ContentShapeId, generateOneToFivePivots } from "@x-guru/core";
import { mineV2Comments } from "@x-guru/core/ai";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

const CONTENT_SHAPE_IDS: readonly ContentShapeId[] = CONTENT_SHAPES.map((s) => s.id);

function normalizeContentShape(raw: string | undefined | null): ContentShapeId | undefined {
  if (raw === undefined || raw === null || raw.trim().length === 0) {
    return undefined;
  }
  const mapped = raw === "before_after" ? "before_and_after" : raw;
  return CONTENT_SHAPE_IDS.find((id) => id === mapped);
}

function registerV2MineTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_v2_mine",
    {
      description: 'Mine "you forgot" gaps and "this is wrong because" objections for same-day V2.',
      inputSchema: {
        comments: z.array(z.string()).min(1),
        sourcePostId: z.string().optional(),
        sourcePostBody: z.string().optional(),
        persist: z.boolean().optional(),
      },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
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
          }
          return { sourcePostId: sourcePost?.id ?? null, mined };
        }),
      ),
  );
}

function registerMultiplyTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_multiply_idea",
    {
      description: "Ch 12 1-to-5 Idea Multiplier generating 5 structured human-writable briefs.",
      inputSchema: {
        sourcePostId: z.string().optional(),
        title: z.string().optional(),
        coreIdea: z.string().optional(),
        currentPerson: z.string().optional(),
        currentShape: z.string().optional(),
        bestComment: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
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
                normalizeContentShape(
                  sourcePost?.shape === "other" ? undefined : sourcePost?.shape,
                ),
              bestComment: args.bestComment,
            }),
          };
        }),
      ),
  );
}

export function registerIterationTools(server: McpServer, ctx: McpContext): void {
  registerV2MineTool(server, ctx);
  registerMultiplyTool(server, ctx);
}
