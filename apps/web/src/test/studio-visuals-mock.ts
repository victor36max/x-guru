import { AI_PROMPT_TEMPLATES, HITL_RULE_TEXT, generateOneToFivePivots } from "@x-guru/core";
import { type StudioMockState, makePost, strField } from "./studio-test-fixtures";
import { jsonResponse } from "./test-helpers";

export function buildBreakoutAndSelfQuotePosts() {
  const now = Date.now();
  return [
    makePost({
      id: "p-med-1",
      status: "published",
      views: 100,
      publishedAt: new Date(now - 10 * 3_600_000).toISOString(),
    }),
    makePost({
      id: "p-med-2",
      status: "published",
      views: 110,
      publishedAt: new Date(now - 9 * 3_600_000).toISOString(),
    }),
    makePost({
      id: "p-breakout",
      status: "published",
      views: 1600,
      replies: 42,
      bookmarks: 88,
      xPostId: "x-v1-9001",
      body: "How cooked is your local dev setup? 2x2 matrix of tools.",
      publishedAt: new Date(now - 6 * 3_600_000).toISOString(),
    }),
    makePost({
      id: "p-selfquote-day5",
      status: "published",
      views: 420,
      bookmarks: 35,
      body: "Your SQLite WAL file grows to 12GB when one cursor stays open.",
      publishedAt: new Date(now - 5 * 86_400_000).toISOString(),
    }),
    makePost({
      id: "p-selfquote-day9",
      status: "published",
      views: 310,
      bookmarks: 20,
      body: "Single-binary Electron apps beat cloud SaaS on startup latency.",
      publishedAt: new Date(now - 9 * 86_400_000).toISOString(),
    }),
  ];
}

function handleV2MineRoute(
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (!url.endsWith("/api/studio/v2/mine") || method !== "POST") {
    return null;
  }
  const rawComments = Array.isArray(body["comments"]) ? body["comments"] : [];
  return jsonResponse({
    totalComments: rawComments.length,
    youForgotCount: 1,
    thisIsWrongCount: 1,
    clusters: [
      {
        clusterType: "you_forgot",
        clusterLabel: 'Missing items ("you forgot" gaps)',
        commentCount: 1,
        sampleComments: ["@alex_dev: You forgot to include SQLite WAL checkpoint size limits!"],
      },
      {
        clusterType: "this_is_wrong",
        clusterLabel: 'Precise objections ("this is wrong because")',
        commentCount: 1,
        sampleComments: ["@maya_ships: This is wrong because busy_timeout matters more."],
      },
    ],
    suggestedV2Openers: [
      "Read every comment. Added everything you said was missing.",
      "V2, full edition. Read every reply under the first one and fixed the gaps.",
    ],
    suggestedBridgeReply:
      "Read every comment here and built V2 with everything you said was missing -> [link V2 post]",
    promptText: "V2 Same-Day Comment Miner prompt",
  });
}

function handleSyncRepliesRoute(
  state: StudioMockState,
  url: string,
  method: string,
): Response | null {
  if (!url.endsWith("/api/xapi/sync/replies") || method !== "POST") {
    return null;
  }
  if (!state.xApiEnabled) {
    return jsonResponse({
      ok: false,
      mode: "offline",
      fallback: { reason: "X API is OFF", instructions: "Paste replies manually." },
    });
  }
  return jsonResponse({
    ok: true,
    mode: "live",
    data: [
      {
        id: "rep-1",
        authorUsername: "live_reader",
        text: "You forgot to mention WAL checkpoint intervals!",
      },
      {
        id: "rep-2",
        authorUsername: "skeptic_dev",
        text: "This is wrong because read transactions block checkpoints.",
      },
    ],
  });
}

function handleVisualAssetsRoute(
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (!/\/api\/studio\/visual-assets(?:\?.*)?$/u.test(url)) {
    return null;
  }
  if (method === "GET") {
    return jsonResponse({ assets: [] });
  }
  if (method === "POST") {
    return jsonResponse(
      {
        asset: {
          id: "vis-asset-001",
          postId: typeof body["postId"] === "string" ? body["postId"] : null,
          templateType: strField(body, "templateType") || "quadrant",
          title: strField(body, "title"),
          specJson: body["specJson"] ?? { items: [] },
          watermarkHandle: strField(body, "watermarkHandle"),
          disclaimerText: strField(body, "disclaimerText"),
          widthPx: 2000,
          heightPx: 2000,
          renderedPngPath: null,
          carouselSlideOrder: 1,
          numericQaVerified: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
      201,
    );
  }
  return null;
}

function handleMultiplierAndSelfQuoteRoutes(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.endsWith("/api/studio/multiply") && method === "POST") {
    const title = strField(body, "title") || "Untitled";
    const coreIdea = strField(body, "coreIdea") || "Core idea";
    const bestComment = typeof body["bestComment"] === "string" ? body["bestComment"] : undefined;
    const currentPerson =
      typeof body["currentPerson"] === "string" ? body["currentPerson"] : undefined;
    return jsonResponse({
      pivots: generateOneToFivePivots({ title, coreIdea, currentPerson, bestComment }),
    });
  }
  if (url.endsWith("/api/posts/self-quote-due") && method === "GET") {
    const now = Date.now();
    const due = state.posts.filter((p) => {
      if (p.status !== "published" || p.publishedAt === null) {
        return false;
      }
      const ageDays = (now - Date.parse(p.publishedAt)) / 86_400_000;
      return ageDays >= 4 && ageDays <= 7;
    });
    return jsonResponse({ posts: due });
  }
  return null;
}

function handlePromptDrawerRoute(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  const match = /\/api\/studio\/prompts\/([^/]+)$/u.exec(url);
  if (match === null || method !== "POST") {
    return null;
  }
  const requestedId = match[1] ?? "attacking_hook";
  const tpl = AI_PROMPT_TEMPLATES.find((t) => t.id === requestedId) ?? AI_PROMPT_TEMPLATES[0]!;
  const executeWithByok = body["executeWithByok"] === true;
  const pack = {
    kind: tpl.id,
    title: tpl.title,
    hitlRule: HITL_RULE_TEXT,
    systemPrompt: `Robot for ${tpl.title}`,
    promptText: `${tpl.verbatimPrompt}\n\n[Injected SQLite context for ${tpl.id}]`,
    contextSummary: { postsLoadedFromDb: state.posts.length },
  };
  if (!executeWithByok) {
    return jsonResponse({ pack });
  }
  if (!state.hasByokConfigured) {
    return jsonResponse({
      pack,
      completion: { ok: false, mode: "unconfigured", error: "No BYOK provider configured." },
    });
  }
  return jsonResponse({
    pack,
    completion: {
      ok: true,
      provider: "grok",
      model: "grok-3-mini",
      content: "1. Line 1 hides the concrete number.\n2. Replace jargon with plain English.",
    },
  });
}

export function handleStudioVisualsAndV2Routes(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  return (
    handleV2MineRoute(url, method, body) ??
    handleSyncRepliesRoute(state, url, method) ??
    handleVisualAssetsRoute(url, method, body) ??
    handleMultiplierAndSelfQuoteRoutes(state, url, method, body) ??
    handlePromptDrawerRoute(state, url, method, body)
  );
}
