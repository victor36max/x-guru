import {
  LIFE_INTERVIEW_PROMPT,
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  evaluateProfileMatch,
} from "@x-guru/core";
import { vi } from "vitest";
import type {
  AccountProfileDto,
  ExperimentDto,
  HealthHistoryResponseDto,
  InterviewSessionDto,
  OffPlatformConversionDto,
  StoryDto,
  TopicPillarDto,
  VaultLabPostDto,
} from "../lib";
import {
  handleExperimentMutations,
  handleHealthAndConversionMutations,
  handleLabDiagnosticMutations,
  handlePromptAndCleanerMutations,
} from "./lab-mock-handlers";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";
import {
  SAMPLE_REPAIR_ROWS,
  SAMPLE_TOPICS,
  makeSampleBatches,
  makeSampleConversions,
  makeSampleHealthHistory,
  makeSampleInterview,
  makeSampleIntro,
  makeSampleMatrix,
  makeSamplePost,
  makeSampleStory,
} from "./vault-lab-fixtures";

export interface VaultLabMockOptions {
  readonly profileOverrides?: Partial<AccountProfileDto>;
  readonly matrixWinner?: boolean;
  readonly activeExperiment?: ExperimentDto | null;
  readonly failVaultOnce?: boolean;
  readonly failLabOnce?: boolean;
}

interface MockState {
  profileResp: ReturnType<typeof makeProfileResponse>;
  topics: TopicPillarDto[];
  stories: StoryDto[];
  sessions: InterviewSessionDto[];
  posts: VaultLabPostDto[];
  activeExperiment: ExperimentDto | null;
  conversions: OffPlatformConversionDto[];
  healthHistory: HealthHistoryResponseDto;
  failVaultOnce: boolean;
  failLabOnce: boolean;
  matrixWinner: boolean;
}

function createInitialState(opts?: VaultLabMockOptions): MockState {
  const profileResp = makeProfileResponse(opts?.profileOverrides);
  const topics = [...SAMPLE_TOPICS];
  return {
    profileResp: { ...profileResp, topics },
    topics,
    stories: [makeSampleStory()],
    sessions: [makeSampleInterview()],
    posts: [
      makeSamplePost({ id: "post-1", views: 1_200, followsAttributed: 6 }),
      makeSamplePost({ id: "post-2", kind: "intro", views: 4_000, followsAttributed: 38 }),
    ],
    activeExperiment: opts?.activeExperiment ?? null,
    conversions: [...makeSampleConversions().conversions],
    healthHistory: makeSampleHealthHistory(profileResp.profile.planTier),
    failVaultOnce: opts?.failVaultOnce === true,
    failLabOnce: opts?.failLabOnce === true,
    matrixWinner: opts?.matrixWinner === true,
  };
}

function toTopicPillarDto(item: unknown, idx: number): TopicPillarDto {
  const slot: 1 | 2 | 3 = idx === 0 ? 1 : idx === 1 ? 2 : 3;
  const entries: Record<string, unknown> =
    typeof item === "object" && item !== null ? Object.fromEntries(Object.entries(item)) : {};
  const rawCat = entries["category"];
  const category =
    rawCat === "money" || rawCat === "love" || rawCat === "arguing" ? rawCat : "custom";
  const rawLabel = entries["label"];
  return {
    id: `tp-${String(slot)}`,
    slot,
    label: typeof rawLabel === "string" ? rawLabel : `Pillar ${String(slot)}`,
    category,
    isActive: true,
  };
}

function handleInterviewMutations(
  state: MockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  const first = state.sessions[0];
  if (
    url.includes("/api/vault/interviews/") &&
    url.endsWith("/turns") &&
    method === "POST" &&
    first !== undefined
  ) {
    const updated: InterviewSessionDto = {
      ...first,
      turnsJson: [
        ...first.turnsJson,
        {
          id: `turn-${String(first.turnsJson.length + 1)}`,
          role: body["role"] === "interviewer" ? "interviewer" : "creator",
          rawText: typeof body["rawText"] === "string" ? body["rawText"] : "",
          sharpenedEnglish:
            typeof body["sharpenedEnglish"] === "string" ? body["sharpenedEnglish"] : undefined,
          createdAt: "2026-12-26T12:00:00.000Z",
        },
      ],
    };
    state.sessions = [updated, ...state.sessions.slice(1)];
    return jsonResponse({ session: updated });
  }
  if (
    url.includes("/api/vault/interviews/") &&
    url.endsWith("/complete") &&
    method === "POST" &&
    first !== undefined
  ) {
    const updated: InterviewSessionDto = { ...first, status: "completed" };
    state.sessions = [updated, ...state.sessions.slice(1)];
    return jsonResponse({ session: updated });
  }
  if (url.includes("/api/vault/interviews") && method === "POST") {
    const created = makeSampleInterview({
      id: `iv-${String(state.sessions.length + 1)}`,
      title: typeof body["title"] === "string" ? body["title"] : "New Session",
    });
    state.sessions = [created, ...state.sessions];
    return jsonResponse({ session: created }, 201);
  }
  return null;
}

function handleStoryAndTopicMutations(
  state: MockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/vault/stories/") && method === "PATCH") {
    const id = url.split("/").at(-1) ?? "";
    state.stories = state.stories.map((s) =>
      s.id === id
        ? { ...s, title: typeof body["title"] === "string" ? body["title"] : s.title }
        : s,
    );
    return jsonResponse({ story: state.stories.find((s) => s.id === id) ?? state.stories[0] });
  }
  if (url.includes("/api/vault/stories/") && method === "DELETE") {
    const id = url.split("/").at(-1) ?? "";
    state.stories = state.stories.filter((s) => s.id !== id);
    return jsonResponse({ deleted: true, id });
  }
  if (url.includes("/api/vault/stories") && method === "POST") {
    const created = makeSampleStory({
      id: `story-${String(state.stories.length + 1)}`,
      title: typeof body["title"] === "string" ? body["title"] : "Untitled",
      sharpDetail: typeof body["sharpDetail"] === "string" ? body["sharpDetail"] : "",
      onlyIKnowFact: typeof body["onlyIKnowFact"] === "string" ? body["onlyIKnowFact"] : "",
    });
    state.stories = [created, ...state.stories];
    return jsonResponse({ story: created }, 201);
  }
  if (url.includes("/api/profile/topics") && method === "PUT") {
    const rawTopics: readonly unknown[] = Array.isArray(body["topics"]) ? body["topics"] : [];
    const next = rawTopics.map((item, idx) => toTopicPillarDto(item, idx));
    state.topics = next;
    state.profileResp = { ...state.profileResp, topics: next };
    return jsonResponse({ topics: next });
  }
  return null;
}

function handleProfileAndPostMutations(
  state: MockState,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/vault/profile-audit") && method === "POST") {
    return jsonResponse(
      evaluateProfileMatch({
        faceBiggerThanBackground: body["faceBiggerThanBackground"] === true,
        readerBenefitBio: body["readerBenefitBio"] === true,
        pinnedFourLines: body["pinnedFourLines"] === true,
        topFivePostsMatch: body["topFivePostsMatch"] === true,
        bioText: typeof body["bioText"] === "string" ? body["bioText"] : "",
      }),
    );
  }
  if (url.includes("/api/profile") && method === "PATCH") {
    state.profileResp = {
      ...state.profileResp,
      profile: {
        ...state.profileResp.profile,
        bio: typeof body["bio"] === "string" ? body["bio"] : state.profileResp.profile.bio,
      },
    };
    return jsonResponse({ profile: state.profileResp.profile });
  }
  if (url.includes("/api/posts") && method === "POST") {
    const created = makeSamplePost({
      id: `post-${String(state.posts.length + 1)}`,
      status: "scratch_24h",
      seriesName: typeof body["seriesName"] === "string" ? body["seriesName"] : null,
      seriesPart: typeof body["seriesPart"] === "number" ? body["seriesPart"] : null,
      body: typeof body["body"] === "string" ? body["body"] : "Scratch",
    });
    state.posts = [created, ...state.posts];
    return jsonResponse({ post: created }, 201);
  }
  return null;
}

function handleGetRequests(state: MockState, url: string): Response {
  if (url.includes("/api/vault/interviews")) {
    if (state.failVaultOnce) {
      state.failVaultOnce = false;
      return jsonResponse({ error: "vault offline" }, 500);
    }
    return jsonResponse({
      verbatimPrompt: LIFE_INTERVIEW_PROMPT,
      starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
      sessions: state.sessions,
    });
  }
  if (url.includes("/api/vault/stories")) return jsonResponse({ stories: state.stories });
  if (url.includes("/api/vault/intros"))
    return jsonResponse({ pinned: makeSampleIntro(), versions: [makeSampleIntro()] });
  if (url.includes("/api/lab/matrix")) return jsonResponse(makeSampleMatrix(state.matrixWinner));
  if (url.includes("/api/posts/resurrection"))
    return jsonResponse({ posts: state.posts.filter((p) => p.status === "published").slice(0, 1) });
  if (url.includes("/api/posts"))
    return jsonResponse({
      posts: url.includes("status=published")
        ? state.posts.filter((p) => p.status === "published")
        : state.posts,
    });
  if (url.includes("/api/lab/batches")) {
    if (state.failLabOnce) {
      state.failLabOnce = false;
      return jsonResponse({ error: "lab offline" }, 500);
    }
    return jsonResponse(makeSampleBatches());
  }
  if (url.includes("/api/lab/repair")) return jsonResponse({ rows: SAMPLE_REPAIR_ROWS });
  if (url.includes("/api/lab/experiments"))
    return jsonResponse({ active: state.activeExperiment, history: [] });
  if (url.includes("/api/lab/health")) return jsonResponse(state.healthHistory);
  if (url.includes("/api/lab/conversions")) return jsonResponse({ conversions: state.conversions });
  if (url.includes("/api/radar/crm")) return jsonResponse({ regulars: [], dailyTargets: [] });
  if (url.includes("/api/profile")) return jsonResponse(state.profileResp);
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus());
  if (url.includes("/api/events/snapshot")) return jsonResponse(makeLiveSnapshot());
  return jsonResponse(makeTodayResponse());
}

export function setupVaultLabMockFetch(options?: VaultLabMockOptions) {
  const state = createInitialState(options);
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const body = parseJsonBody(init?.body);
    const res =
      handleInterviewMutations(state, url, method, body) ??
      handleStoryAndTopicMutations(state, url, method, body) ??
      handlePromptAndCleanerMutations(url, method, body) ??
      handleLabDiagnosticMutations(url, method, body) ??
      handleExperimentMutations(state, url, method, body) ??
      handleHealthAndConversionMutations(state, url, method, body) ??
      handleProfileAndPostMutations(state, url, method, body) ??
      handleGetRequests(state, url);
    return Promise.resolve(res);
  });
  return { spy, state };
}
