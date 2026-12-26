import { POST_STARTERS } from "@x-guru/core";
import { vi } from "vitest";
import type { IntroVersionDto, PostDto, StoryDto, TopicPillarDto } from "../lib";
import {
  type StudioMockState,
  handleBilingualRoute,
  handleIntroRoutes,
  makeIntroVersion,
  makePost,
  makeStory,
  makeTopic,
  mockClipboard,
  strField,
} from "./studio-test-fixtures";
import { handleStudioVisualsAndV2Routes } from "./studio-visuals-mock";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";

export { makeIntroVersion, makePost, makeStory, makeTopic, mockClipboard };

export interface StudioMockOptions {
  readonly failProfileOnce?: boolean;
  readonly xApiEnabled?: boolean;
  readonly hasByokConfigured?: boolean;
  readonly initialPosts?: readonly PostDto[];
  readonly initialIntros?: readonly IntroVersionDto[];
  readonly stories?: readonly StoryDto[];
  readonly topics?: readonly TopicPillarDto[];
}

function handlePostHooksRoutes(
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  const hooksMatch = /\/api\/posts\/([^/]+)\/hooks$/u.exec(url);
  if (hooksMatch !== null && method === "PUT") {
    const postId = hooksMatch[1] ?? "post-1";
    const rawHooks = Array.isArray(body["candidates"]) ? body["candidates"] : [];
    const hooks = rawHooks.map((item: unknown, idx) => {
      const recMap: Record<string, unknown> =
        typeof item === "object" && item !== null ? { ...item } : {};
      return {
        id: `hook-${String(idx + 1)}`,
        postId,
        slot: idx + 1,
        text: strField(recMap, "text"),
        archetype: typeof recMap["archetype"] === "string" ? recMap["archetype"] : null,
        selected: idx === 3,
      };
    });
    return jsonResponse({ hooks });
  }
  const selectMatch = /\/api\/posts\/([^/]+)\/hooks\/(\d+)\/select$/u.exec(url);
  if (selectMatch !== null && method === "POST") {
    const postId = selectMatch[1] ?? "post-1";
    const slot = Number(selectMatch[2] ?? "1");
    return jsonResponse({
      hook: { id: "hook-sel", postId, slot, text: "Selected", archetype: null, selected: true },
    });
  }
  return null;
}

function handlePostCollection(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (/\/api\/posts(?:\?.*)?$/u.test(url) && method === "GET") {
    return jsonResponse({ posts: state.posts });
  }
  if (url.endsWith("/api/posts") && method === "POST") {
    state.counter += 1;
    const created = makePost({
      id: `post-${String(state.counter)}`,
      body: strField(body, "body"),
      sendabilityWho: typeof body["sendabilityWho"] === "string" ? body["sendabilityWho"] : null,
      sendabilityWhy: typeof body["sendabilityWhy"] === "string" ? body["sendabilityWhy"] : null,
      starterId: typeof body["starterId"] === "string" ? body["starterId"] : null,
      numericQaVerified:
        typeof body["numericQaVerified"] === "boolean" ? body["numericQaVerified"] : false,
    });
    state.posts = [created, ...state.posts];
    return jsonResponse({ post: created }, 201);
  }
  return handlePostHooksRoutes(url, method, body);
}

function handlePublishResponse(
  state: StudioMockState,
  postId: string,
  body: Record<string, unknown>,
): Response {
  const existing = state.posts.find((p) => p.id === postId) ?? makePost({ id: postId });
  const replyText = typeof body["replyText"] === "string" ? body["replyText"] : null;
  const updated: PostDto = {
    ...existing,
    status: "published",
    publishedAt: new Date().toISOString(),
    scratchExpiresAt: null,
    xPostId: state.xApiEnabled ? "tw-live-1001" : null,
  };
  state.posts = state.posts.map((p) => (p.id === postId ? updated : p));
  if (state.xApiEnabled) {
    return jsonResponse({
      mode: "live",
      post: updated,
      xPostId: "tw-live-1001",
      replyXPostId: replyText === null ? null : "tw-live-1002",
      replyError: null,
      auditionWindow: { id: "aud-1", postId },
    });
  }
  const mainIntentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(updated.body)}`;
  return jsonResponse({
    mode: "offline",
    post: updated,
    auditionWindow: { id: "aud-1", postId },
    fallback: {
      instructions: "Copy Main Post and open x.com/intent to publish locally.",
      intentUrl: mainIntentUrl,
      publishPack: {
        mainIntentUrl,
        copyMainText: updated.body,
        copyReplyText: replyText,
        replyIntentUrl:
          replyText === null
            ? null
            : `https://x.com/intent/tweet?text=${encodeURIComponent(replyText)}`,
      },
    },
  });
}

function handlePostGateAndQueue(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  const gateMatch = /\/api\/posts\/([^/]+)\/gate$/u.exec(url);
  if (gateMatch !== null && method === "POST") {
    const postId = gateMatch[1] ?? "post-1";
    const existing = state.posts.find((p) => p.id === postId) ?? makePost({ id: postId });
    const updated: PostDto = { ...existing, gatePassed: true, readAloudConfirmed: true };
    state.posts = state.posts.map((p) => (p.id === postId ? updated : p));
    return jsonResponse({
      post: updated,
      gateResult: { score: 5, total: 5, decision: "pass", gatePassed: true, message: "Passed 5/5" },
      humanConfirmationToken: "tok-human-verified",
    });
  }
  const queueMatch = /\/api\/posts\/([^/]+)\/queue$/u.exec(url);
  if (queueMatch !== null && method === "POST") {
    const postId = queueMatch[1] ?? "post-1";
    const scheduledFor =
      typeof body["scheduledFor"] === "string" ? body["scheduledFor"] : new Date().toISOString();
    const existing = state.posts.find((p) => p.id === postId) ?? makePost({ id: postId });
    const updated: PostDto = {
      ...existing,
      status: "spaced_queue",
      scheduledFor,
      scratchExpiresAt: null,
    };
    state.posts = state.posts.map((p) => (p.id === postId ? updated : p));
    return jsonResponse({
      post: updated,
      spacing: { effectiveScorePercent: 100, warning: null, competingPostsCount: 0, slots: [] },
      xApiEnabled: state.xApiEnabled,
      offlinePack: { instructions: "Copy when ready.", xIntentUrl: "https://x.com/intent/tweet" },
    });
  }
  const publishMatch = /\/api\/posts\/([^/]+)\/publish$/u.exec(url);
  return publishMatch !== null && method === "POST"
    ? handlePublishResponse(state, publishMatch[1] ?? "post-1", body)
    : null;
}

function handleSinglePostCrud(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  const singleMatch = /\/api\/posts\/([^/]+)$/u.exec(url);
  if (singleMatch === null) {
    return null;
  }
  const postId = singleMatch[1] ?? "post-1";
  const existing = state.posts.find((p) => p.id === postId) ?? makePost({ id: postId });
  if (method === "GET") {
    return jsonResponse({ post: existing, hooks: [] });
  }
  if (method === "PATCH") {
    const updated: PostDto = {
      ...existing,
      body: typeof body["body"] === "string" ? body["body"] : existing.body,
      sendabilityWho:
        typeof body["sendabilityWho"] === "string"
          ? body["sendabilityWho"]
          : existing.sendabilityWho,
      sendabilityWhy:
        typeof body["sendabilityWhy"] === "string"
          ? body["sendabilityWhy"]
          : existing.sendabilityWhy,
      numericQaVerified:
        typeof body["numericQaVerified"] === "boolean"
          ? body["numericQaVerified"]
          : existing.numericQaVerified,
    };
    state.posts = state.posts.map((p) => (p.id === postId ? updated : p));
    return jsonResponse({ post: updated });
  }
  if (method === "DELETE") {
    state.posts = state.posts.filter((p) => p.id !== postId);
    return jsonResponse({ deleted: true, id: postId });
  }
  return null;
}

function resolveStudioFallback(state: StudioMockState, url: string): Response {
  if (url.includes("/api/profile")) {
    if (state.failOnce) {
      state.failOnce = false;
      return jsonResponse({ error: "Studio DB locked" }, 500);
    }
    return jsonResponse({
      ...makeProfileResponse(
        { xApiEnabled: state.xApiEnabled },
        { byokProvidersConfigured: state.hasByokConfigured ? ["grok"] : [] },
      ),
      topics: state.topics,
    });
  }
  if (url.includes("/api/xapi/status")) {
    return jsonResponse(makeXApiStatus({ xApiEnabled: state.xApiEnabled }));
  }
  if (url.includes("/api/studio/starters")) {
    return jsonResponse({ starters: POST_STARTERS });
  }
  if (url.includes("/api/vault/stories")) {
    return jsonResponse({ stories: state.stories });
  }
  return jsonResponse(makeLiveSnapshot({ xApiEnabled: state.xApiEnabled }));
}

export function setupStudioFetch(options?: StudioMockOptions) {
  const state: StudioMockState = {
    failOnce: options?.failProfileOnce === true,
    xApiEnabled: options?.xApiEnabled === true,
    hasByokConfigured: options?.hasByokConfigured === true,
    posts: [...(options?.initialPosts ?? [])],
    intros: [...(options?.initialIntros ?? [])],
    stories: [...(options?.stories ?? [makeStory()])],
    topics: [...(options?.topics ?? [makeTopic()])],
    counter: 10,
  };
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const body = parseJsonBody(init?.body);
    const hit =
      handleStudioVisualsAndV2Routes(state, url, method, body) ??
      handlePostCollection(state, url, method, body) ??
      handlePostGateAndQueue(state, url, method, body) ??
      handleSinglePostCrud(state, url, method, body) ??
      handleIntroRoutes(state, url, method, body) ??
      handleBilingualRoute(url, method, body);
    return Promise.resolve(hit ?? resolveStudioFallback(state, url));
  });
  return { spy, state };
}
