import { afterEach, describe, expect, it, vi } from "vitest";
import {
  jsonResponse,
  makeCredentials,
  makeLiveSnapshot,
  makeProfile,
  makeProfileResponse,
  makeSprint,
  makeTodayResponse,
  makeXApiStatus,
} from "../test/test-helpers";
import {
  ApiRequestError,
  addTomorrowLine,
  clearXApiCache,
  deletePost,
  estimateXApiSync,
  fetchHealthHistory,
  fetchLiveSnapshot,
  fetchProfile,
  fetchStarters,
  fetchStories,
  fetchToday,
  fetchTodayQuest,
  fetchXApiStatus,
  logQuickReply,
  patchProfile,
  patchQuestDay,
  patchTodaySprint,
  runProfileAudit,
  saveCredentials,
  saveHealthAudit,
  syncXApiProfile,
  toggleXApi,
  updatePostMetrics,
} from "./api-client";

async function testProfileAndXApiEndpoints() {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(jsonResponse(makeProfileResponse()));
  await expect(fetchProfile()).resolves.toMatchObject({ profile: { handle: "builder_demo" } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ profile: makeProfile({ handle: "updated" }) }));
  await expect(patchProfile({ handle: "updated" })).resolves.toMatchObject({
    profile: { handle: "updated" },
  });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ credentials: makeCredentials({ maskedBearerToken: "••••9999" }) }),
  );
  await expect(saveCredentials({ xapi: { bearerToken: "secret" } })).resolves.toMatchObject({
    credentials: { maskedBearerToken: "••••9999" },
  });

  fetchMock.mockResolvedValueOnce(jsonResponse(makeXApiStatus()));
  await expect(fetchXApiStatus()).resolves.toMatchObject({ xApiEnabled: false });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ xApiEnabled: true, status: makeXApiStatus({ xApiEnabled: true }) }),
  );
  await expect(toggleXApi(true)).resolves.toMatchObject({ xApiEnabled: true });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ estimatedCalls: 2, billableUnits: 2, endpoints: [] }),
  );
  await expect(estimateXApiSync("demo", 10)).resolves.toMatchObject({ estimatedCalls: 2 });

  fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, mode: "live" }));
  await expect(syncXApiProfile("demo", 10)).resolves.toMatchObject({ ok: true });

  fetchMock.mockResolvedValueOnce(jsonResponse({ removed: 3, mode: "all" }));
  await expect(clearXApiCache("all")).resolves.toMatchObject({ removed: 3 });
}

async function testTodayEndpoints() {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(jsonResponse(makeTodayResponse()));
  await expect(fetchToday()).resolves.toMatchObject({ sprint: { id: "sprint-1" } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ sprint: makeSprint({ block1Completed: true }) }));
  await expect(patchTodaySprint({ block1Completed: true })).resolves.toMatchObject({
    sprint: { block1Completed: true },
  });

  fetchMock.mockResolvedValueOnce(jsonResponse({ sprint: makeSprint() }, 201));
  await expect(addTomorrowLine("Test line")).resolves.toMatchObject({ sprint: { id: "sprint-1" } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ day: { dayNumber: 1, status: "in_progress" } }));
  await expect(patchQuestDay(1, { status: "in_progress" })).resolves.toMatchObject({
    day: { dayNumber: 1 },
  });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ summary: makeTodayResponse().questSummary, days: [] }),
  );
  await expect(fetchTodayQuest()).resolves.toMatchObject({ days: [] });

  fetchMock.mockResolvedValueOnce(jsonResponse({ dailyCount: 15, capStatus: "ok" }, 201));
  await expect(
    logQuickReply({ targetHandle: "peer", replyBody: "What are you building?" }),
  ).resolves.toMatchObject({ dailyCount: 15 });

  fetchMock.mockResolvedValueOnce(jsonResponse({ post: { id: "p1" } }));
  await expect(updatePostMetrics("p1", { views: 190 })).resolves.toMatchObject({
    post: { id: "p1" },
  });

  fetchMock.mockResolvedValueOnce(jsonResponse({ deleted: true, id: "p1" }));
  await expect(deletePost("p1")).resolves.toMatchObject({ deleted: true, id: "p1" });

  fetchMock.mockResolvedValueOnce(jsonResponse(makeLiveSnapshot()));
  return fetchLiveSnapshot();
}

async function testWorkspaceEndpoints() {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(jsonResponse({ starters: [] }));
  await expect(fetchStarters()).resolves.toStrictEqual({ starters: [] });

  fetchMock.mockResolvedValueOnce(jsonResponse({ stories: [] }));
  await expect(fetchStories()).resolves.toStrictEqual({ stories: [] });

  fetchMock.mockResolvedValueOnce(jsonResponse({ passed: true, score: 4, checks: [] }));
  await expect(
    runProfileAudit({
      faceBiggerThanBackground: true,
      readerBenefitBio: true,
      pinnedFourLines: true,
      topFivePostsMatch: true,
      bioText: "Sharing charts daily",
    }),
  ).resolves.toMatchObject({ score: 4 });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ audit: { id: "h1" }, healthReport: { overallHealthy: true } }, 201),
  );
  await expect(
    saveHealthAudit({
      hasLabelsOrNotices: false,
      medianViewsPerPost: 2000,
      engagementRatePct: 1,
      nonFollowerRepliesPresent: true,
      profileVisitsWeekly: 50,
      profileVisitsGrowing: true,
      newFollowersWeekly: 10,
      followersRisingWeekly: true,
    }),
  ).resolves.toMatchObject({ audit: { id: "h1" } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ latest: null, history: [] }));
  return fetchHealthHistory();
}

describe("api-client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls profile and X API endpoints cleanly", async () => {
    await testProfileAndXApiEndpoints();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(8);
  });

  it("calls today, studio, vault, and lab endpoints cleanly", async () => {
    await expect(testTodayEndpoints()).resolves.toMatchObject({ xApiEnabled: false });
    await expect(testWorkspaceEndpoints()).resolves.toStrictEqual({ latest: null, history: [] });
  });

  it("throws ApiRequestError on HTTP errors and unexpected payload shapes", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Budget exceeded" }, 400));
    await expect(fetchProfile()).rejects.toThrow(new ApiRequestError("Budget exceeded", 400));

    fetchMock.mockResolvedValueOnce(new Response("not-json", { status: 500 }));
    await expect(fetchProfile()).rejects.toThrow("Request failed with status 500");

    fetchMock.mockResolvedValueOnce(jsonResponse({ unexpected: true }, 200));
    await expect(fetchProfile()).rejects.toThrow("Unexpected server response shape.");
  });
});
