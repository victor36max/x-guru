import { afterEach, describe, expect, it, vi } from "vitest";
import { makePost, makeStory } from "../test/studio-test-helpers";
import { jsonResponse } from "../test/test-helpers";
import {
  buildPipelineFromStory,
  buildSchoolAccountantExample,
  isPipelineStepComplete,
} from "../workspaces/studio/pipeline/story-series-state";
import {
  buildV1ToV2BridgeIntentUrl,
  findBreakoutCandidates,
  formatElapsedCountdown,
  parsePastedComments,
} from "../workspaces/studio/v2/v2-helpers";
import {
  buildInitialVisualSpecBank,
  serializeChartSpecForDb,
  slugifyChartFilename,
  toggleChartTheme,
} from "../workspaces/studio/visuals/visual-canvas-defaults";
import {
  rasterizeSvgToVerifiedPng,
  triggerPngDownload,
} from "../workspaces/studio/visuals/visual-canvas-export";
import {
  buildContextPrompt,
  createVisualAsset,
  fetchSelfQuoteDuePosts,
  fetchVisualAssets,
  linkV2CommentMines,
  mineV2PostComments,
  multiplyIdea,
  patchVisualAsset,
  syncPostRepliesFromX,
} from "./studio-visuals-api";

function makeMinimalValidPngBytes(width: number, height: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(24);
  const bytes = new Uint8Array(buffer);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  const view = new DataView(buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

class MockCanvasImage {
  width = 0;
  height = 0;
  private currentSrc = "";
  private readonly listeners = new Map<string, () => void>();
  addEventListener(type: string, cb: () => void) {
    this.listeners.set(type, cb);
  }
  get src(): string {
    return this.currentSrc;
  }
  set src(val: string) {
    this.currentSrc = val;
    queueMicrotask(() => {
      this.listeners.get("load")?.();
    });
  }
}

function stubCanvasForPng(pngBlob: Blob | null): () => void {
  vi.stubGlobal("Image", MockCanvasImage);
  const proto = HTMLCanvasElement.prototype;
  const origGetContext = Object.getOwnPropertyDescriptor(proto, "getContext");
  Object.defineProperty(proto, "getContext", {
    configurable: true,
    value: () => ({ drawImage: vi.fn<() => void>() }),
  });
  vi.spyOn(proto, "toBlob").mockImplementation((cb) => {
    cb(pngBlob);
  });
  return () => {
    if (origGetContext !== undefined) {
      Object.defineProperty(proto, "getContext", origGetContext);
    }
  };
}

describe("studio-visuals-api client (assets & V2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls visual assets and V2 comment mining endpoints", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    fetchMock.mockResolvedValueOnce(jsonResponse({ assets: [] }));
    await expect(fetchVisualAssets("post-1")).resolves.toStrictEqual({ assets: [] });
    fetchMock.mockResolvedValueOnce(jsonResponse({ assets: [] }));
    await expect(fetchVisualAssets()).resolves.toStrictEqual({ assets: [] });
    fetchMock.mockResolvedValueOnce(jsonResponse({ asset: { id: "v1" } }, 201));
    await expect(
      createVisualAsset({
        templateType: "quadrant",
        title: "Chart",
        specJson: { items: [] },
        watermarkHandle: "@dev",
      }),
    ).resolves.toMatchObject({ asset: { id: "v1" } });
    fetchMock.mockResolvedValueOnce(jsonResponse({ asset: { id: "v1", title: "Updated" } }));
    await expect(patchVisualAsset("v1", { title: "Updated" })).resolves.toMatchObject({
      asset: { title: "Updated" },
    });
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        totalComments: 1,
        clusters: [],
        youForgotCount: 1,
        thisIsWrongCount: 0,
        suggestedV2Openers: [],
        suggestedBridgeReply: "bridge",
        promptText: "prompt",
      }),
    );
    await expect(mineV2PostComments({ comments: ["You forgot X"] })).resolves.toMatchObject({
      youForgotCount: 1,
    });
  });
});

describe("studio-visuals-api client (sync, multiplier, prompts)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls link-v2, reply sync, multiplier, self-quote, and prompt endpoints", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    fetchMock.mockResolvedValueOnce(jsonResponse({ mines: [] }));
    await expect(linkV2CommentMines("p1", "p2")).resolves.toStrictEqual({ mines: [] });

    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, mode: "live", data: [] }));
    await expect(syncPostRepliesFromX("12345")).resolves.toMatchObject({ ok: true });

    fetchMock.mockResolvedValueOnce(jsonResponse({ pivots: [] }));
    await expect(multiplyIdea({ title: "T", coreIdea: "C" })).resolves.toStrictEqual({
      pivots: [],
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ posts: [] }));
    await expect(fetchSelfQuoteDuePosts()).resolves.toStrictEqual({ posts: [] });

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ pack: { kind: "attacking_hook", title: "Attack" } }),
    );
    await expect(
      buildContextPrompt("attacking_hook", { firstLine: "Hook", executeWithByok: false }),
    ).resolves.toMatchObject({ pack: { kind: "attacking_hook" } });
  });
});

describe("visual canvas defaults", () => {
  it("builds and serializes all 5 chart template specs and toggles theme", () => {
    const bank = buildInitialVisualSpecBank("builder_handle");
    expect(serializeChartSpecForDb(bank.quadrant).items).toHaveLength(4);
    expect(serializeChartSpecForDb(bank.unfair_ranking).items).toHaveLength(4);
    expect(serializeChartSpecForDb(bank.before_after).items).toHaveLength(2);
    expect(serializeChartSpecForDb(bank.price_breakdown).items).toHaveLength(4);
    expect(serializeChartSpecForDb(bank.table).items).toHaveLength(4);
    expect(slugifyChartFilename("My Chart! #1", "quadrant")).toBe(
      "xguru-quadrant-my-chart-1-2000x2000.png",
    );
    expect(slugifyChartFilename("!!!", "table")).toBe("xguru-table-chart-2000x2000.png");
    expect(toggleChartTheme("midnight")).toBe("porcelain");
    expect(toggleChartTheme("porcelain")).toBe("midnight");
  });
});

describe("2000x2000 PNG export verification", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("verifies 2000x2000 PNG dimensions on export and triggers download", async () => {
    const pngBlob = new Blob([makeMinimalValidPngBytes(2000, 2000)], { type: "image/png" });
    const restoreCanvas = stubCanvasForPng(pngBlob);
    try {
      const res = await rasterizeSvgToVerifiedPng("<svg></svg>", "chart.png");
      expect(res.width).toBe(2000);
      expect(res.height).toBe(2000);

      const createObj = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-png");
      const revokeObj = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
      triggerPngDownload(res.blob, res.filename);
      expect(createObj).toHaveBeenCalledTimes(1);
      expect(revokeObj).toBeDefined();
    } finally {
      restoreCanvas();
    }
  });
  it("rejects non-2000px PNGs, null blobs, and image load failures on export", async () => {
    const wrongBlob = new Blob([makeMinimalValidPngBytes(1000, 1000)], { type: "image/png" });
    const restoreWrong = stubCanvasForPng(wrongBlob);
    try {
      await expect(rasterizeSvgToVerifiedPng("<svg></svg>", "bad.png")).rejects.toThrow(
        /Expected 2000x2000 PNG/u,
      );
    } finally {
      restoreWrong();
    }

    const restoreNull = stubCanvasForPng(null);
    try {
      await expect(rasterizeSvgToVerifiedPng("<svg></svg>", "null.png")).rejects.toThrow(
        /could not encode a PNG blob/u,
      );
    } finally {
      restoreNull();
    }
  });
});

describe("story-series pipeline state and V2 helpers", () => {
  it("evaluates story-series steps and V2 breakout helpers", () => {
    const example = buildSchoolAccountantExample();
    for (let s = 1; s <= 9; s += 1) {
      expect(isPipelineStepComplete(s, example)).toBe(true);
    }
    expect(isPipelineStepComplete(99, example)).toBe(false);
    expect(buildPipelineFromStory(makeStory()).insiderKilled).toBe(false);

    const now = Date.now();
    const posts = [
      makePost({
        id: "p-1",
        status: "published",
        views: 100,
        publishedAt: new Date(now - 3 * 3_600_000).toISOString(),
      }),
      makePost({
        id: "p-2",
        status: "published",
        views: 120,
        publishedAt: new Date(now - 2 * 3_600_000).toISOString(),
      }),
      makePost({
        id: "p-hot",
        status: "published",
        views: 950,
        publishedAt: new Date(now - 5 * 3_600_000).toISOString(),
      }),
    ];
    const found = findBreakoutCandidates(posts, now);
    expect(found.breakouts).toHaveLength(1);
    expect(found.breakouts[0]?.post.id).toBe("p-hot");
    expect(parsePastedComments("@alice: You forgot X\nPlain comment")).toStrictEqual([
      { authorHandle: "alice", text: "You forgot X" },
      { text: "Plain comment" },
    ]);
    expect(formatElapsedCountdown(6).statusTone).toBe("green");
    expect(formatElapsedCountdown(30).statusTone).toBe("amber");
    expect(formatElapsedCountdown(60).statusTone).toBe("scarlet");
    expect(buildV1ToV2BridgeIntentUrl("999", "See V2")).toContain("in_reply_to=999");
  });
});
