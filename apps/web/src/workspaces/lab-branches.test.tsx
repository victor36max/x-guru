import { CANDIDATE_SHAPES } from "@x-guru/core";
import { fireEvent, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";
import {
  SAMPLE_REPAIR_ROWS,
  makeSampleBatches,
  makeSampleConversions,
  makeSampleExperiment,
  makeSampleHealthHistory,
  makeSampleIntro,
  makeSampleMatrix,
  makeSamplePost,
} from "../test/vault-lab-fixtures";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

const agent = createAgent();

function makeFlaggedHealthHistory() {
  const base = makeSampleHealthHistory("premium_plus");
  return {
    ...base,
    latest:
      base.latest === null
        ? null
        : {
            ...base.latest,
            shadowbanStepsJson: {
              postLabelsClean: true,
              loginNoticesClean: true,
              searchLatestVisible: true,
              suggestionVisible: true,
              replyVisibilityOk: true,
              nonFollowerImpressionsHealthy: true,
              flaggedTriggers: ["bulk_unsolicited_replies_mentions_dms"],
            },
          },
  };
}

function makeSampleExperimentsWithHistory() {
  return {
    active: makeSampleExperiment(),
    history: [
      makeSampleExperiment({
        id: "exp-done",
        status: "completed",
        postsCounted: 10,
        beforeMedian: 180,
        afterMedian: 640,
      }),
    ],
  };
}

function resolveByokLabGet(url: string): Response {
  if (url.includes("/api/lab/batches")) return jsonResponse(makeSampleBatches());
  if (url.includes("/api/lab/health")) return jsonResponse(makeFlaggedHealthHistory());
  if (url.includes("/api/lab/experiments")) return jsonResponse(makeSampleExperimentsWithHistory());
  if (url.includes("/api/lab/repair")) return jsonResponse({ rows: SAMPLE_REPAIR_ROWS });
  if (url.includes("/api/lab/matrix")) return jsonResponse(makeSampleMatrix(true));
  if (url.includes("/api/posts/resurrection")) return jsonResponse({ posts: [makeSamplePost()] });
  if (url.includes("/api/posts")) {
    return jsonResponse({
      posts: [makeSamplePost({ id: "p-link", body: "Check https://example.com in main body" })],
    });
  }
  if (url.includes("/api/lab/conversions")) return jsonResponse(makeSampleConversions());
  if (url.includes("/api/vault/intros")) {
    return jsonResponse({ pinned: makeSampleIntro(), versions: [] });
  }
  if (url.includes("/api/vault/stories")) {
    return jsonResponse({
      stories: Array.from({ length: 100 }, (_, i) => ({ id: `s-${String(i)}` })),
    });
  }
  if (url.includes("/api/radar/crm")) return jsonResponse({ regulars: [], dailyTargets: [] });
  if (url.includes("/api/profile")) {
    return jsonResponse(
      makeProfileResponse(
        { currentStage: "1k_10k", verifiedFollowerCount: 600, planTier: "premium_plus" },
        { byokProvidersConfigured: ["grok"] },
      ),
    );
  }
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus());
  if (url.includes("/api/events/snapshot")) return jsonResponse(makeLiveSnapshot());
  return jsonResponse(
    makeTodayResponse({
      questSummary: { ...makeTodayResponse().questSummary, completedCount: 30, isComplete: true },
    }),
  );
}

function mockByokAndErrorLabFetch(failMutations: boolean) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (method !== "GET" && failMutations) {
      return Promise.resolve(jsonResponse({ error: "Mutation failed" }, 500));
    }
    if (url.includes("/api/studio/prompts/reading_numbers") && method === "POST") {
      return Promise.resolve(
        jsonResponse({
          pack: { promptId: "reading_numbers", title: "R", promptText: "raw prompt" },
          completion: { ok: true, content: "BYOK analyst summary: top 3 outliers." },
        }),
      );
    }
    return Promise.resolve(resolveByokLabGet(url));
  });
}

async function runByokRetroAndHealthToggles() {
  window.localStorage.setItem(
    "xguru.19step.completed.v1",
    JSON.stringify(Array.from({ length: 19 }, (_, idx) => idx + 1)),
  );
  mockByokAndErrorLabFetch(false);
  renderAppAtRoute("/lab");

  fireEvent.click(await screen.findByRole("button", { name: /Open Batch #1 Retro/iu }));
  fireEvent.click(
    await screen.findByRole("button", { name: /Generate & Copy Reading Your Numbers Prompt/iu }),
  );
  expect(await screen.findByText(/raw prompt/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Close Batch 1 Retro/iu }));

  fireEvent.click(screen.getByRole("tab", { name: /Health & Shadowban/iu }));
  expect(await screen.findByText(/All 19 foundational steps checked/iu)).toBeTruthy();
  const rapidTrigger = screen.getByRole("checkbox", {
    name: /Bulk unsolicited replies, mentions, or DMs/iu,
  });
  expect(rapidTrigger.getAttribute("aria-checked")).toBe("true");

  for (const label of [
    /3b\. Getting replies from non-followers/iu,
    /4b\. Profile visits growing/iu,
    /5b\. New followers rising/iu,
    /Step 2 · Login notices/iu,
    /Step 3 · Search test/iu,
    /Step 4 · Suggestion test/iu,
    /Step 5 · Reply visibility/iu,
    /Step 6 · Analytics split/iu,
  ]) {
    fireEvent.click(screen.getByRole("checkbox", { name: label }));
  }
  const firstStep = screen.getAllByRole("checkbox", { name: /^1\./u }).at(-1);
  if (firstStep !== undefined) fireEvent.click(firstStep);
  expect(screen.getByText(/18 \/ 19/iu)).toBeTruthy();
}

async function runMonetizationAndExperimentValidation() {
  mockByokAndErrorLabFetch(true);
  renderAppAtRoute("/lab");

  fireEvent.click(await screen.findByRole("tab", { name: /Stall, Repair & Retry/iu }));
  expect(await screen.findByTestId("experiment-history-list")).toBeTruthy();
  expect(screen.getByText(/180 → 640/iu)).toBeTruthy();
  setFieldValue(screen.getByLabelText("Prior Median"), "1500");
  fireEvent.click(
    screen.getByRole("checkbox", { name: /One big hit without a repeatable format/iu }),
  );
  fireEvent.click(screen.getByRole("checkbox", { name: /Dreading opening the app lately/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Auto-Diagnose Symptom/iu }));
  const logForm = (await screen.findByLabelText("Count Post Toward Experiment")).closest("form");
  if (logForm !== null) fireEvent.submit(logForm);
  expect(await screen.findByText(/Enter a post ID or label first/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Count Post Toward Experiment"), "p-err");
  if (logForm !== null) fireEvent.submit(logForm);
  expect(await screen.findByText(/Mutation failed/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Complete Experiment/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Queue verbatim retry for post-1/iu }));

  fireEvent.click(screen.getByRole("tab", { name: /Monetization & Runway/iu }));
  expect(
    await screen.findByText(/1 published post\(s\) put links in the main body/iu),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: /Identity verification completed/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Payout account connected/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /18\+ & eligible country/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Save Creator Studio Readiness/iu }));

  const payoutUsd = screen.getByLabelText("Payout ($ USD)");
  setFieldValue(payoutUsd, "4000");
  setFieldValue(screen.getByLabelText("Impressions"), "70000000");
  const payoutForm = payoutUsd.closest("form");
  if (payoutForm !== null) fireEvent.submit(payoutForm);

  const convForm = screen.getByLabelText("Destination URL").closest("form");
  if (convForm !== null) fireEvent.submit(convForm);
  expect(await screen.findByText(/Destination URL is required/iu)).toBeTruthy();
}

async function runStallShapeUnlockAndRepairValidation() {
  window.localStorage.setItem("xguru.19step.completed.v1", "{invalid-json");
  setupVaultLabMockFetch();
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Stall, Repair & Retry/iu }));

  const freshTopicInput = await screen.findByLabelText("Fresh Topic Tested");
  for (const topic of ["Topic 1", "Topic 2", "Topic 3"]) {
    setFieldValue(freshTopicInput, topic);
    fireEvent.click(screen.getByRole("button", { name: /Add Topic Test/iu }));
  }
  fireEvent.click(screen.getByRole("checkbox", { name: /Topic worked/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Median views noticeably stalled/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Median views noticeably stalled/iu }));
  const shapeStep = await agent.act({
    steps: [{ ref: "Locked Shape", action: "setValue", args: [CANDIDATE_SHAPES[1]?.label ?? ""] }],
  });
  expect(shapeStep.ok).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Evaluate Stall Diagnosis/iu }));
  expect(await screen.findByText(/Shape Change Unlocked/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Single Variable Changed"), "");
  const expForm = screen.getByLabelText("Single Variable Changed").closest("form");
  if (expForm !== null) fireEvent.submit(expForm);
  expect(
    await screen.findByText(/Hypothesis and single variable changed are required/iu),
  ).toBeTruthy();
}

describe("LabWorkspace extended branch coverage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it("runs BYOK Retro Analyst and toggles all Health, Shadowban, and 19-Step checkboxes", async () => {
    await runByokRetroAndHealthToggles();
    expect(screen.getByText(/18 \/ 19/iu)).toBeTruthy();
  });

  it("covers Monetization toggles, payout form submit, and Experiment/Conversion errors", async () => {
    await runMonetizationAndExperimentValidation();
    expect(screen.getByText(/Destination URL is required/iu)).toBeTruthy();
  });

  it("unlocks Stall shape change after 3 failed topic tests and validates Repair experiment form", async () => {
    await runStallShapeUnlockAndRepairValidation();
    expect(screen.getByText(/Shape Change Unlocked/iu)).toBeTruthy();
  });
});
