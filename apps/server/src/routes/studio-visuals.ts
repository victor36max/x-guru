import { VISUAL_ASSET_TEMPLATES, type VisualAssetSpec } from "@x-guru/core";
import type { CreateVisualAssetInput, UpdateVisualAssetInput } from "@x-guru/core/db";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asQueryString,
  asRequiredString,
  handleRouteError,
  isPlainRecord,
  jsonValidator,
  parseEnum,
  parseRequiredEnum,
  queryValidator,
} from "../http-utils.js";

const VISUAL_THEMES = ["midnight_enamel", "porcelain_white"] as const;

function parseVisualAssetSpec(raw: unknown): VisualAssetSpec {
  if (!isPlainRecord(raw)) {
    throw new ValidationError("specJson must be an object with an items array.");
  }
  const itemsRaw = raw["items"];
  if (!Array.isArray(itemsRaw)) {
    throw new ValidationError("specJson.items must be an array.");
  }
  const items: Array<Record<string, string | number | boolean | null>> = [];
  for (const entry of itemsRaw as readonly unknown[]) {
    if (!isPlainRecord(entry)) {
      continue;
    }
    const clean: Record<string, string | number | boolean | null> = {};
    for (const [k, v] of Object.entries(entry)) {
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean" || v === null) {
        clean[k] = v;
      }
    }
    items.push(clean);
  }
  return {
    subtitle: asOptString(raw, "subtitle"),
    axisXLabel: asOptString(raw, "axisXLabel"),
    axisYLabel: asOptString(raw, "axisYLabel"),
    items,
    theme: parseEnum(asOptString(raw, "theme"), VISUAL_THEMES, "visual theme"),
  };
}

function parseCreateVisualAsset(body: Record<string, unknown>): CreateVisualAssetInput {
  return {
    postId: asNullableString(body, "postId"),
    templateType: parseRequiredEnum(
      asRequiredString(body, "templateType"),
      VISUAL_ASSET_TEMPLATES,
      "visual templateType",
    ),
    title: asRequiredString(body, "title"),
    specJson: parseVisualAssetSpec(body["specJson"]),
    watermarkHandle: asRequiredString(body, "watermarkHandle"),
    disclaimerText: asOptString(body, "disclaimerText"),
    widthPx: asOptNumber(body, "widthPx"),
    heightPx: asOptNumber(body, "heightPx"),
    renderedPngPath: asNullableString(body, "renderedPngPath"),
    carouselSlideOrder: asOptNumber(body, "carouselSlideOrder"),
    numericQaVerified: asOptBoolean(body, "numericQaVerified"),
  };
}

function parseUpdateVisualAsset(body: Record<string, unknown>): UpdateVisualAssetInput {
  return {
    postId: asNullableString(body, "postId"),
    title: asOptString(body, "title"),
    specJson: body["specJson"] === undefined ? undefined : parseVisualAssetSpec(body["specJson"]),
    watermarkHandle: asOptString(body, "watermarkHandle"),
    disclaimerText: asOptString(body, "disclaimerText"),
    renderedPngPath: asNullableString(body, "renderedPngPath"),
    carouselSlideOrder: asOptNumber(body, "carouselSlideOrder"),
    numericQaVerified: asOptBoolean(body, "numericQaVerified"),
  };
}

export function createVisualAssetsRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/visual-assets",
      queryValidator((q): { readonly postId?: string } => ({
        postId: asQueryString(q, "postId"),
      })),
      (c) =>
        c.json(
          { assets: ctx.getDb().repos.posts.listVisualAssets(c.req.valid("query").postId) },
          200,
        ),
    )
    .post("/visual-assets", jsonValidator<CreateVisualAssetInput>(parseCreateVisualAsset), (c) => {
      try {
        const asset = ctx.getDb().repos.posts.createVisualAsset(c.req.valid("json"));
        ctx.emitMutation("visual_assets", "create", asset.id);
        return c.json({ asset }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .patch(
      "/visual-assets/:id",
      jsonValidator<UpdateVisualAssetInput>(parseUpdateVisualAsset),
      (c) => {
        try {
          const asset = ctx
            .getDb()
            .repos.posts.updateVisualAsset(c.req.param("id"), c.req.valid("json"));
          ctx.emitMutation("visual_assets", "update", asset.id);
          return c.json({ asset }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
}
