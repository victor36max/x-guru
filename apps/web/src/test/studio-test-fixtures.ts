import { validateFourLineIntro } from "@x-guru/core";
import { vi } from "vitest";
import type { IntroVersionDto, PostDto, StoryDto, TopicPillarDto } from "../lib";
import { jsonResponse } from "./test-helpers";

export interface StudioMockState {
  failOnce: boolean;
  xApiEnabled: boolean;
  hasByokConfigured: boolean;
  posts: PostDto[];
  intros: IntroVersionDto[];
  stories: StoryDto[];
  topics: TopicPillarDto[];
  counter: number;
}

export function mockClipboard() {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

export function strField(body: Record<string, unknown>, key: string): string {
  const val = body[key];
  return typeof val === "string" ? val : "";
}

export function makeTopic(overrides: Partial<TopicPillarDto> = {}): TopicPillarDto {
  return {
    id: "topic-1",
    slot: 1,
    label: "SQLite Engineering",
    category: "money",
    isActive: true,
    ...overrides,
  };
}

export function makeStory(overrides: Partial<StoryDto> = {}): StoryDto {
  return {
    id: "story-1",
    topicPillarId: "topic-1",
    title: "The 3am SQLite WAL Bug",
    rawNote: "WAL file hit 12GB overnight.",
    sharpDetail: "Left an uncommitted write transaction open for 4 hours on a 12GB WAL file.",
    onlyIKnowFact: "Disk hit 99.8% at 3:14 am while my kettle was boiling.",
    usedCount: 1,
    ...overrides,
  };
}

export function makePost(overrides: Partial<PostDto> = {}): PostDto {
  return {
    id: "post-1",
    status: "scratch_24h",
    kind: "original",
    shape: null,
    topicPillarId: "topic-1",
    storyId: null,
    starterId: null,
    hookArchetype: null,
    parentPostId: null,
    rawDraft: "",
    body: "You spent 4 hours debugging a 12GB WAL file because nobody told you about passive checkpoints.",
    seededFirstComment: null,
    splitLinkReply: null,
    deliberateOmission: null,
    readAloudConfirmed: false,
    sendabilityWho: "their backend teammate",
    sendabilityWhy: "they hit this exact SQLite lock last month",
    fiveChecksJson: null,
    gatePassed: false,
    sfGrade: null,
    numericQaVerified: false,
    sequenceNumber: null,
    batchNumber: null,
    scratchExpiresAt: new Date(Date.now() + 20 * 3_600_000).toISOString(),
    scheduledFor: null,
    publishedAt: null,
    auditionEndsAt: null,
    xPostId: null,
    views: 0,
    likes: 0,
    replies: 0,
    bookmarks: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function makeIntroVersion(overrides: Partial<IntroVersionDto> = {}): IntroVersionDto {
  return {
    id: "intro-1",
    versionNumber: 1,
    line1Number: "I'm 29",
    line2Role: "Solo founder",
    line3Splinter: "Learning SQLite between 3 and 5 am while keeping my day job",
    line4Who: "Looking for indie builders shipping offline-first tools",
    durationSec: 410,
    xPostId: null,
    isPinned: false,
    views: 1200,
    replies: 42,
    bookmarks: 31,
    followsGained: 19,
    createdAt: "2026-12-25T10:00:00.000Z",
    ...overrides,
  };
}

export function handleIntroRoutes(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.endsWith("/api/vault/intros") && method === "GET") {
    return jsonResponse({
      pinned: state.intros.find((v) => v.isPinned) ?? null,
      versions: state.intros,
    });
  }
  if (url.endsWith("/api/vault/intros") && method === "POST") {
    state.counter += 1;
    const line1 = strField(body, "line1Number");
    const line2 = strField(body, "line2Role");
    const line3 = strField(body, "line3Splinter");
    const line4 = strField(body, "line4Who");
    const intro = makeIntroVersion({
      id: `intro-${String(state.counter)}`,
      versionNumber: state.intros.length + 1,
      line1Number: line1,
      line2Role: line2,
      line3Splinter: line3,
      line4Who: line4,
    });
    state.intros = [intro, ...state.intros];
    return jsonResponse(
      { intro, validation: validateFourLineIntro({ line1, line2, line3, line4 }) },
      201,
    );
  }
  return handleIntroPinOrMetrics(state, url, method, body);
}

function handleIntroPinOrMetrics(
  state: StudioMockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  const pinMatch = /\/api\/vault\/intros\/([^/]+)\/pin$/u.exec(url);
  if (pinMatch !== null && method === "POST") {
    const id = pinMatch[1] ?? "intro-1";
    state.intros = state.intros.map((v) => ({ ...v, isPinned: v.id === id }));
    return jsonResponse({
      intro: state.intros.find((v) => v.id === id) ?? makeIntroVersion({ id, isPinned: true }),
    });
  }
  const metricsMatch = /\/api\/vault\/intros\/([^/]+)\/metrics$/u.exec(url);
  if (metricsMatch !== null && method === "PATCH") {
    const id = metricsMatch[1] ?? "intro-1";
    state.intros = state.intros.map((v) =>
      v.id === id
        ? {
            ...v,
            views: typeof body["views"] === "number" ? body["views"] : v.views,
            replies: typeof body["replies"] === "number" ? body["replies"] : v.replies,
            bookmarks: typeof body["bookmarks"] === "number" ? body["bookmarks"] : v.bookmarks,
            followsGained:
              typeof body["followsGained"] === "number" ? body["followsGained"] : v.followsGained,
          }
        : v,
    );
    return jsonResponse({
      intro: state.intros.find((v) => v.id === id) ?? makeIntroVersion({ id }),
    });
  }
  return null;
}

export function handleBilingualRoute(
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (!url.includes("/api/studio/bilingual/clean") || method !== "POST") {
    return null;
  }
  const rawText = strField(body, "rawText");
  const cleanedText = rawText
    .replace(/In today's fast-paced world, let's dive into /iu, "")
    .replaceAll("#growth", "")
    .replaceAll("🚀", "")
    .trim();
  return jsonResponse({
    mode: "deterministic_offline",
    rawText,
    cleanedText,
    sourceLanguage: "auto",
    detectedNonAscii: false,
    wordDiff: [
      { kind: "removed", text: "In today's fast-paced world, let's dive into" },
      { kind: "equal", text: cleanedText },
    ],
    changesCount: 2,
    preservedHumanMarkers: ["$12"],
    notes: ["Stripped corporate cliché and #growth hashtag."],
    slopAudit: { score: 0, flaggedPhrases: [], hasSlop: false },
  });
}
