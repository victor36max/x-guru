import { fireEvent, screen } from "@testing-library/react";
import { analyzeDualEngineFunnel, generateBinomialHitCurve } from "@x-guru/core";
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
  makeSampleExperiment,
  makeSampleMatrix,
} from "../test/vault-lab-fixtures";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

function resolveEmptyLabGet(url: string): Response {
  if (url.includes("/api/lab/batches")) {
    return jsonResponse({
      totalPublished: 0,
      batches: [],
      hitCurve: generateBinomialHitCurve(),
      dualEngine: analyzeDualEngineFunnel([
        { id: "spike-1", kind: "original", views: 80_000, followsGained: 5 },
      ]),
    });
  }
  if (url.includes("/api/lab/health")) return jsonResponse({ latest: null, history: [] });
  if (url.includes("/api/lab/experiments")) return jsonResponse({ active: null, history: [] });
  if (url.includes("/api/lab/repair")) return jsonResponse({ rows: SAMPLE_REPAIR_ROWS });
  if (url.includes("/api/lab/matrix")) {
    return jsonResponse({ ...makeSampleMatrix(false), topics: [] });
  }
  if (url.includes("/api/posts/resurrection") || url.includes("/api/posts")) {
    return jsonResponse({ posts: [] });
  }
  if (url.includes("/api/lab/conversions")) return jsonResponse({ conversions: [] });
  if (url.includes("/api/vault/intros")) return jsonResponse({ pinned: null, versions: [] });
  if (url.includes("/api/vault/stories")) return jsonResponse({ stories: [] });
  if (url.includes("/api/radar/crm")) return jsonResponse({ regulars: [], dailyTargets: [] });
  if (url.includes("/api/profile")) {
    return jsonResponse(
      makeProfileResponse(
        { planTier: "free", currentStage: "pre_1k", bio: "VP of growth" },
        { byokProvidersConfigured: ["grok"] },
      ),
    );
  }
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus());
  if (url.includes("/api/events/snapshot")) {
    return jsonResponse(
      makeLiveSnapshot({
        dailyReplyCap: { replyDate: "2026-12-26", count: 85, capStatus: "friction" },
      }),
    );
  }
  return jsonResponse(makeTodayResponse());
}

function mockEmptyFreePlanLabFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    if ((init?.method ?? "GET") !== "GET") {
      return Promise.resolve(jsonResponse({ error: "Simulated Lab mutation error" }, 500));
    }
    return Promise.resolve(resolveEmptyLabGet(url));
  });
}

async function runEmptyAndFreePlanLabFlow() {
  mockEmptyFreePlanLabFetch();
  renderAppAtRoute("/lab");

  expect(await screen.findByText(/Batch #1 starts as soon as you publish/iu)).toBeTruthy();
  expect(screen.getByText(/No posts available yet/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Import CSV to Lab/iu }));
  expect(await screen.findByText(/Paste X Analytics CSV rows before importing/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Funnels & Split/iu }));
  expect(await screen.findByText(/Spike-with-Low-Conversion Alert/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Stall, Repair & Retry/iu }));
  expect(await screen.findByText(/Lock your 3 Topic Pillars in Vault to populate/iu)).toBeTruthy();
  expect(screen.getByText(/No 48h-expired <2,000-view resurrection candidates yet/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Select repair row Views are fine/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Evaluate Stall Diagnosis/iu }));
  expect(await screen.findByText(/Simulated Lab mutation error/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Health & Shadowban/iu }));
  expect(await screen.findByText(/No saved weekly audits yet/iu)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("checkbox", { name: /1\. Active X post labels or account notices/iu }),
  );
  expect(screen.getByTestId("lab-health-verdict").textContent).toContain("Stop at #1");

  fireEvent.click(screen.getByRole("checkbox", { name: /Step 1 · Post labels/iu }));
  expect(screen.getByTestId("shadowban-status-badge").textContent).toContain(
    "Confirmed Visibility Limit",
  );
  expect(screen.getByText(/Recovery Protocol/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Updates in Last 30m"), "200");
  expect(screen.getByText(/Unverified:/iu)).toBeTruthy();
}

async function runCompleteExperimentAndPayoutVolatilityFlow() {
  setupVaultLabMockFetch({
    activeExperiment: makeSampleExperiment({ postsCounted: 10 }),
    profileOverrides: { currentStage: "10k_plus", followerCount: 14_000 },
  });
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Stall, Repair & Retry/iu }));

  expect(await screen.findByTestId("active-experiment-lock")).toBeTruthy();
  setFieldValue(screen.getByLabelText("After Median Views"), "820");
  fireEvent.click(screen.getByRole("button", { name: /Complete Experiment/iu }));
  expect(await screen.findByText(/Experiment completed and archived/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Fresh Topic Tested"), "Topic A");
  fireEvent.click(screen.getByRole("button", { name: /Add Topic Test/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Remove topic test Topic A/iu }));
  expect(screen.queryByText(/Test #1: Topic A/iu)).toBeNull();

  setFieldValue(screen.getByLabelText("Unique Repliers (10p)"), "6");
  fireEvent.click(screen.getByRole("button", { name: /Auto-Diagnose Symptom/iu }));
  expect(await screen.findByText(/Same ten people every time/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Monetization & Runway/iu }));
  expect(await screen.findByTestId("payout-periods-empty")).toBeTruthy();
  const payoutInput = screen.getByLabelText("Payout ($ USD)");
  const payoutForm = payoutInput.closest("form");
  expect(payoutForm).toBeTruthy();
  setFieldValue(payoutInput, "9000");
  setFieldValue(screen.getByLabelText("Impressions"), "40000000");
  if (payoutForm !== null) fireEvent.submit(payoutForm);
  setFieldValue(payoutInput, "6200");
  setFieldValue(screen.getByLabelText("Impressions"), "60000000");
  if (payoutForm !== null) fireEvent.submit(payoutForm);
  expect(await screen.findByTestId("payout-periods-list")).toBeTruthy();
  expect(screen.getByText(/Divergent drop detected/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Remove payout Period 2/iu }));
  expect(screen.queryByText(/Divergent drop detected/iu)).toBeNull();

  fireEvent.click(screen.getByRole("checkbox", { name: /Original posts only/iu }));
  expect(screen.getByText(/Only original posts qualify/iu)).toBeTruthy();
  setFieldValue(screen.getByLabelText(/Last Rejection Date/iu), "2026-12-20");
  fireEvent.click(screen.getByRole("checkbox", { name: /1 appeal already used/iu }));
  expect(screen.getByTestId("creator-studio-retry-status").textContent).toMatch(
    /Appeal already used/iu,
  );
}

describe("LabWorkspace edge, empty, free-plan, and completion flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it("handles empty Lab, free-plan rate ceilings, spike alerts, confirmed shadowban, and errors", async () => {
    await runEmptyAndFreePlanLabFlow();
    expect(screen.getByText(/Recovery Protocol/iu)).toBeTruthy();
  });

  it("completes a 10-post experiment, removes stall tests, and logs payout volatility periods", async () => {
    await runCompleteExperimentAndPayoutVolatilityFlow();
    expect(screen.getByTestId("creator-studio-retry-status")).toBeTruthy();
  });
});
