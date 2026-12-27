import { existsSync } from "node:fs";
import { join } from "node:path";
import { readPngDimensions } from "@x-guru/charts";
import { afterEach, describe, expect, it } from "vitest";
import { createTempDirTracker } from "../agent/test-fixtures.js";
import { createAppWithContext } from "../app.js";
import { createServerContext } from "../context.js";

const tempDirs = createTempDirTracker("xguru-charts-route-");

afterEach(() => {
  tempDirs.cleanup();
});

const FIELD_GUIDE_COVER = {
  kind: "field_guide_slide",
  variant: "cover",
  aspectRatio: "1:1",
  eyebrow: "X-GURU / FIELD GUIDE",
  editionTag: "DEC 2026 EDITION",
  title: "Break Out Without Pods",
  accentPhrase: "five deterministic rules",
  watermarkHandle: "@builder",
  disclaimer: "Lived receipts.",
  slideNumber: 1,
  totalSlides: 5,
  pipelineSteps: [
    { label: "Draft 5 Hooks", detail: "Pick #4 or #5", highlight: true },
    { label: "Stay 2 Hours", detail: "Answer replies" },
    { label: "Grade Batch 30", detail: "Track outliers" },
  ],
  summaryParagraphs: ["Write for strangers first and ship original posts before opening replies."],
  tocItems: [
    { number: "01", label: "Posts before replies" },
    { number: "02", label: "Circle of 50 mutuals" },
  ],
};

const FIELD_GUIDE_RULE_PORTRAIT = {
  kind: "field_guide_slide",
  variant: "rule",
  aspectRatio: "4:5",
  eyebrow: "X-GURU / FIELD GUIDE",
  title: "Ship Original Posts First",
  accentPhrase: "before opening replies",
  watermarkHandle: "@builder",
  disclaimer: "Dec 2026 field notes.",
  slideNumber: 2,
  totalSlides: 5,
  ruleNumber: "01",
  problemQuote: '"I replied for 2 hours every day and still sat at 80 views."',
  visual: {
    kind: "callout",
    callout: { badge: "MUTUAL WEIGHT", stat: "4x", caption: "20 pts vs 5 pts" },
  },
  mistakeBody: "Burning writing energy on cold replies filtered out of For You.",
  dataRows: [{ label: "Mutual reply", value: "20 pts", highlight: true }],
  proofNote: "3.4x median lift across Batch 1.",
  fixThesis: "Publish Line 1 first, then open replies for 20 minutes.",
  fixSteps: [
    { title: "Write 5 hooks", detail: "Ship #4 or #5" },
    { title: "Stay 2 hours", detail: "Ask Why?" },
    { title: "Promote reply", detail: "Turn best reply into post" },
  ],
};

function postRender(app: ReturnType<typeof createAppWithContext>, body: unknown) {
  return app.request("/api/charts/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function runSuccessFormats() {
  const dataDir = tempDirs.make();
  const ctx = createServerContext({ dataDir, env: {} });
  const app = createAppWithContext(ctx);
  try {
    const jsonRes = await postRender(app, {
      spec: FIELD_GUIDE_COVER,
      outPath: "charts/fg-cover.png",
      saveAsset: true,
    });
    expect(jsonRes.status).toBe(200);
    const payload: unknown = await jsonRes.json();
    expect(payload).toMatchObject({
      kind: "field_guide_slide",
      width: 2000,
      height: 2000,
      savedAsset: { templateType: "field_guide_slide", widthPx: 2000 },
    });
    expect(existsSync(join(dataDir, "charts", "fg-cover.png"))).toBe(true);

    const pngRes = await postRender(app, { spec: FIELD_GUIDE_RULE_PORTRAIT, format: "png" });
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get("content-type")).toBe("image/png");
    const dims = readPngDimensions(new Uint8Array(await pngRes.arrayBuffer()));
    const svgRes = await postRender(app, { spec: FIELD_GUIDE_RULE_PORTRAIT, format: "svg" });
    return { dims, svgStatus: svgRes.status, svgText: await svgRes.text() };
  } finally {
    ctx.close();
  }
}

async function runErrorResponses() {
  const ctx = createServerContext({ dataDir: tempDirs.make(), env: {} });
  const app = createAppWithContext(ctx);
  try {
    return [
      (await postRender(app, { spec: "not-an-object" })).status,
      (await postRender(app, { spec: { kind: "field_guide_slide", title: "Bad" } })).status,
      (
        await postRender(app, {
          spec: { ...FIELD_GUIDE_COVER, eyebrow: "", slideNumber: 9, totalSlides: 2 },
        })
      ).status,
      (await postRender(app, { spec: FIELD_GUIDE_COVER, outPath: "../outside.png" })).status,
    ];
  } finally {
    ctx.close();
  }
}

describe("POST /api/charts/render", () => {
  it("renders field_guide_slide in json, png (1600x2000 & 2000x2000), and svg formats", async () => {
    const res = await runSuccessFormats();
    expect(res.dims).toEqual({ width: 1600, height: 2000 });
    expect(res.svgStatus).toBe(200);
    expect(res.svgText).toContain("2 OF 5");
  }, 20_000);

  it("rejects invalid specs, QA failures, and path traversal outPaths with 400", async () => {
    expect(await runErrorResponses()).toEqual([400, 400, 400, 400]);
  });
});
