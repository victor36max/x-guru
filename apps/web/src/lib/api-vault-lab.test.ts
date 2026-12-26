import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../test/test-helpers";
import {
  SAMPLE_REPAIR_ROWS,
  SAMPLE_TOPICS,
  makeSampleBatches,
  makeSampleConversions,
  makeSampleExperiment,
  makeSampleInterview,
  makeSampleIntro,
  makeSampleMatrix,
  makeSamplePost,
  makeSampleStory,
} from "../test/vault-lab-fixtures";
import {
  abortExperiment,
  appendInterviewTurn,
  buildLifeInterviewContextPrompt,
  cleanBilingualNote,
  completeExperiment,
  completeInterviewSession,
  createInterviewSession,
  createScratchPost,
  createStory,
  deleteStory,
  diagnoseRepair,
  fetchConversions,
  fetchCrmSummary,
  fetchExperiments,
  fetchInterviews,
  fetchIntros,
  fetchLabBatches,
  fetchPublishedPosts,
  fetchRepairRows,
  fetchResurrectionCandidates,
  fetchTopicShapeMatrix,
  importXAnalyticsCsv,
  logConversion,
  recordExperimentPost,
  runReadingNumbersPrompt,
  runStallDiagnosis,
  saveTopicPillars,
  startExperiment,
  updateStory,
} from "./api-vault-lab";

async function testVaultEndpoints() {
  const mock = vi.spyOn(globalThis, "fetch");
  const iv = makeSampleInterview();
  mock.mockResolvedValueOnce(
    jsonResponse({ verbatimPrompt: "p", starterQuestions: [], sessions: [iv] }),
  );
  await expect(fetchInterviews()).resolves.toMatchObject({ sessions: [{ id: "iv-1" }] });

  mock.mockResolvedValueOnce(jsonResponse({ session: iv }, 201));
  await expect(
    createInterviewSession({ title: "T", sourceLanguage: "mixed" }),
  ).resolves.toMatchObject({ session: { id: "iv-1" } });

  mock.mockResolvedValueOnce(jsonResponse({ session: iv }));
  await expect(
    appendInterviewTurn("iv-1", { role: "creator", rawText: "raw note" }),
  ).resolves.toMatchObject({ session: { id: "iv-1" } });

  mock.mockResolvedValueOnce(jsonResponse({ session: iv }));
  await expect(completeInterviewSession("iv-1")).resolves.toMatchObject({
    session: { id: "iv-1" },
  });

  mock.mockResolvedValueOnce(jsonResponse({ rawText: "a", cleanedText: "b", wordDiff: [] }));
  await expect(cleanBilingualNote({ rawText: "a" })).resolves.toMatchObject({ cleanedText: "b" });

  mock.mockResolvedValueOnce(
    jsonResponse({ verbatimPrompt: "v", systemPrompt: "s", userPrompt: "u" }),
  );
  await expect(buildLifeInterviewContextPrompt({ starterQuestionIndex: 1 })).resolves.toMatchObject(
    { systemPrompt: "s" },
  );
}

async function testVaultStoryAndMatrixEndpoints() {
  const mock = vi.spyOn(globalThis, "fetch");
  const story = makeSampleStory();
  mock.mockResolvedValueOnce(jsonResponse({ story }, 201));
  await expect(
    createStory({ title: "T", rawNote: "r", sharpDetail: "s", onlyIKnowFact: "f" }),
  ).resolves.toMatchObject({ story: { id: "story-1" } });

  mock.mockResolvedValueOnce(jsonResponse({ story }));
  await expect(updateStory("story-1", { title: "Updated" })).resolves.toMatchObject({
    story: { id: "story-1" },
  });

  mock.mockResolvedValueOnce(jsonResponse({ deleted: true, id: "story-1" }));
  await expect(deleteStory("story-1")).resolves.toMatchObject({ deleted: true });

  mock.mockResolvedValueOnce(jsonResponse({ topics: SAMPLE_TOPICS }));
  const topicRes = await saveTopicPillars([{ slot: 1, label: "Local-first", category: "money" }]);
  expect(topicRes.topics).toHaveLength(3);

  mock.mockResolvedValueOnce(
    jsonResponse({ pinned: makeSampleIntro(), versions: [makeSampleIntro()] }),
  );
  await expect(fetchIntros()).resolves.toMatchObject({ pinned: { id: "intro-1" } });

  mock.mockResolvedValueOnce(jsonResponse({ posts: [makeSamplePost()] }));
  await expect(fetchPublishedPosts()).resolves.toMatchObject({ posts: [{ id: "post-1" }] });

  mock.mockResolvedValueOnce(jsonResponse({ post: makeSamplePost() }, 201));
  await expect(createScratchPost({ body: "New scratch" })).resolves.toMatchObject({
    post: { id: "post-1" },
  });

  mock.mockResolvedValueOnce(jsonResponse(makeSampleMatrix()));
  await expect(fetchTopicShapeMatrix(10)).resolves.toHaveProperty("winner");
}

async function testLabCoreEndpoints() {
  const mock = vi.spyOn(globalThis, "fetch");
  mock.mockResolvedValueOnce(jsonResponse(makeSampleBatches()));
  await expect(fetchLabBatches()).resolves.toMatchObject({ totalPublished: 7 });

  mock.mockResolvedValueOnce(
    jsonResponse({ parsedCount: 5, importedCount: 5, updatedCount: 0, skippedRepliesCount: 0 }),
  );
  await expect(importXAnalyticsCsv("date,impressions\n2026-12-01,500")).resolves.toMatchObject({
    importedCount: 5,
  });

  mock.mockResolvedValueOnce(
    jsonResponse({ pack: { promptId: "reading_numbers", title: "R", promptText: "p" } }),
  );
  await expect(runReadingNumbersPrompt({ maxPosts: 30 })).resolves.toHaveProperty("pack");

  mock.mockResolvedValueOnce(
    jsonResponse({ state: "test_new_topics", lockedShape: "list", nextAction: "test" }),
  );
  await expect(
    runStallDiagnosis({
      lockedShape: "list",
      daysSinceStallDetected: 10,
      previousTwoWeekImpressions: 100_000,
      previousTwoWeekFollows: 150,
      currentTwoWeekImpressions: 100_000,
      currentTwoWeekFollows: 50,
      newTopicTests: [],
      viewsStalled: true,
    }),
  ).resolves.toMatchObject({ state: "test_new_topics" });

  mock.mockResolvedValueOnce(jsonResponse({ rows: SAMPLE_REPAIR_ROWS }));
  await expect(fetchRepairRows()).resolves.toMatchObject({ rows: SAMPLE_REPAIR_ROWS });

  mock.mockResolvedValueOnce(
    jsonResponse({ matchedRows: [], primaryMatch: SAMPLE_REPAIR_ROWS[0], oneVariableRule: "r" }),
  );
  await expect(diagnoseRepair({ medianViews: 120 })).resolves.toHaveProperty("oneVariableRule");
}

async function testLabExperimentsAndConversions() {
  const mock = vi.spyOn(globalThis, "fetch");
  const exp = makeSampleExperiment();
  mock.mockResolvedValueOnce(jsonResponse({ active: exp, history: [] }));
  await expect(fetchExperiments()).resolves.toMatchObject({ active: { id: "exp-1" } });

  mock.mockResolvedValueOnce(jsonResponse({ experiment: exp }, 201));
  await expect(
    startExperiment({
      repairRowKey: "under_200_views",
      hypothesis: "h",
      variableChanged: "v",
    }),
  ).resolves.toMatchObject({ experiment: { id: "exp-1" } });

  mock.mockResolvedValueOnce(jsonResponse({ experiment: { ...exp, postsCounted: 4 } }));
  await expect(recordExperimentPost("exp-1", "p-4")).resolves.toMatchObject({
    experiment: { postsCounted: 4 },
  });

  mock.mockResolvedValueOnce(jsonResponse({ experiment: { ...exp, status: "completed" } }));
  await expect(completeExperiment("exp-1", 400)).resolves.toMatchObject({
    experiment: { status: "completed" },
  });

  mock.mockResolvedValueOnce(jsonResponse({ experiment: { ...exp, status: "aborted" } }));
  await expect(abortExperiment("exp-1")).resolves.toMatchObject({
    experiment: { status: "aborted" },
  });

  mock.mockResolvedValueOnce(jsonResponse({ posts: [makeSamplePost()] }));
  await expect(fetchResurrectionCandidates()).resolves.toMatchObject({ posts: [{ id: "post-1" }] });

  mock.mockResolvedValueOnce(jsonResponse(makeSampleConversions()));
  await expect(fetchConversions()).resolves.toHaveProperty("conversions");

  mock.mockResolvedValueOnce(
    jsonResponse({ conversion: makeSampleConversions().conversions[0] }, 201),
  );
  await expect(
    logConversion({ destinationUrl: "https://example.com", utmCampaign: "c", clicks: 10 }),
  ).resolves.toHaveProperty("conversion");

  mock.mockResolvedValueOnce(jsonResponse({ regulars: [], dailyTargets: [] }));
  await expect(fetchCrmSummary()).resolves.toStrictEqual({ regulars: [], dailyTargets: [] });
}

describe("api-vault-lab endpoints", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls Vault interview, cleaner, stories, topics, intros, posts, and matrix endpoints", async () => {
    await testVaultEndpoints();
    await testVaultStoryAndMatrixEndpoints();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(14);
  });

  it("calls Lab batches, CSV, stall, repair, experiments, resurrection, and conversions", async () => {
    await testLabCoreEndpoints();
    await testLabExperimentsAndConversions();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(15);
  });
});
