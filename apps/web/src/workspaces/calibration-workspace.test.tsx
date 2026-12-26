import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractUrl,
  getActiveAgentEntries,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";

const agent = createAgent();

const MOCK_ESTIMATE = {
  estimatedCalls: 2,
  billableUnits: 2,
  cacheHits: 0,
  withinBudget: true,
  remainingBudget: 25,
  blockedReason: null,
  endpoints: [
    {
      method: "GET",
      endpoint: "/2/users/by/username/builder_demo",
      cached: false,
      estimatedUnits: 1,
    },
    { method: "GET", endpoint: "/2/users/u1/tweets", cached: false, estimatedUnits: 1 },
  ],
};

const MOCK_SYNC_RESPONSE = {
  ok: true,
  mode: "live",
  data: {
    profile: {
      id: "u1",
      username: "builder_demo",
      name: "Builder",
      description: "Building tools in public with real numbers.",
      followersCount: 310,
      pinnedTweetId: "pin-1",
    },
    importedPosts: {
      posts: [
        {
          id: "t1",
          body: "My $12 coffee experiment taught me why 70% of posts stay quiet.",
          views: 420,
        },
        { id: "t2", body: "Excited to share our v2 launch today!", views: 80 },
      ],
    },
  },
};

const MOCK_HEALTH_RESPONSE = {
  audit: { id: "audit-1" },
  healthReport: {
    overallHealthy: false,
    firstFailingStep: {
      order: 2,
      id: "median_views",
      label: "Median Views per Post",
      outcome: "fail",
      fixAction: "Upgrade or switch to Stranger-legible hooks.",
    },
    steps: [
      { order: 1, id: "account_standing", label: "Account Standing", outcome: "pass" },
      { order: 2, id: "median_views", label: "Median Views per Post", outcome: "fail" },
      { order: 3, id: "engagement", label: "Engagement Rate", outcome: "skipped" },
    ],
  },
};

function resolveCalibrationPost(url: string, method: string): Response | null {
  if (url.includes("/api/xapi/estimate") && method === "POST") {
    return jsonResponse(MOCK_ESTIMATE);
  }
  if (url.includes("/api/xapi/sync/profile") && method === "POST") {
    return jsonResponse(MOCK_SYNC_RESPONSE);
  }
  if (url.includes("/api/vault/profile-audit") && method === "POST") {
    return jsonResponse({
      passed: false,
      score: 3,
      total: 4,
      checks: [],
      bioLint: { passes: false, issues: ["Add a concrete reader benefit to your bio."] },
    });
  }
  if (url.includes("/api/lab/health") && method === "POST") {
    return jsonResponse(MOCK_HEALTH_RESPONSE);
  }
  if (url.includes("/api/today/quest/") && method === "PATCH") {
    return jsonResponse({ day: { dayNumber: 1, status: "in_progress" } });
  }
  return null;
}

function setupCalibrationFetch(options?: {
  failProfileOnce?: boolean;
  planTier?: "free" | "premium" | "premium_plus";
  xApiEnabled?: boolean;
}) {
  let failOnce = options?.failProfileOnce === true;
  let xApiEnabled = options?.xApiEnabled === true;
  const planTier = options?.planTier ?? "premium_plus";

  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const postResp = resolveCalibrationPost(url, method);
    if (postResp !== null) {
      return Promise.resolve(postResp);
    }
    if (url.includes("/api/xapi/toggle") && method === "PUT") {
      xApiEnabled = true;
      return Promise.resolve(
        jsonResponse({ xApiEnabled: true, status: makeXApiStatus({ xApiEnabled: true }) }),
      );
    }
    if (url.includes("/api/profile") && method === "PATCH") {
      return Promise.resolve(
        jsonResponse({ profile: makeProfileResponse({ planTier, xApiEnabled }).profile }),
      );
    }
    if (url.includes("/api/profile")) {
      if (failOnce) {
        failOnce = false;
        return Promise.resolve(jsonResponse({ error: "offline" }, 500));
      }
      return Promise.resolve(jsonResponse(makeProfileResponse({ planTier, xApiEnabled })));
    }
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(jsonResponse(makeXApiStatus({ xApiEnabled })));
    }
    if (url.includes("/api/events/snapshot")) {
      return Promise.resolve(jsonResponse(makeLiveSnapshot()));
    }
    return Promise.resolve(jsonResponse(makeTodayResponse()));
  });
}

async function completeStep4AndVerifyEdit(
  fetchSpy: ReturnType<typeof setupCalibrationFetch>,
  router: ReturnType<typeof renderAppAtRoute>["router"],
) {
  setFieldValue(await screen.findByLabelText(/2\. Median Views per Post/iu), "120");
  fireEvent.click(screen.getByRole("checkbox", { name: /Receiving replies from non-followers/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Run 5-Number Health Check/iu }));
  expect(await screen.findByTestId("health-report-box")).toBeTruthy();
  expect(screen.getByText(/First Failing Step: #2/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText(/2\. Median Views per Post/iu), "340");
  expect(screen.queryByTestId("health-report-box")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /Complete Calibration & Start Day 1/iu }));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/");
  });
  const healthPosts = fetchSpy.mock.calls.filter(
    ([input, init]) => extractUrl(input).includes("/api/lab/health") && init?.method === "POST",
  );
  expect(healthPosts).toHaveLength(2);
  expect(parseJsonBody(healthPosts[1]?.[1]?.body)["medianViewsPerPost"]).toBe(340);
}

async function runOfflineCalibrationSteps() {
  const fetchSpy = setupCalibrationFetch({ failProfileOnce: true });
  const { router } = renderAppAtRoute("/calibration");

  expect(await screen.findByText(/Could not load account baseline/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  setFieldValue(
    await screen.findByLabelText(/Paste up to 10 recent original posts/iu),
    "Excited to share our v2 launch today!\n\nMy $12 coffee experiment taught me why 70% of posts stay quiet.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Continue to S vs F Audit/iu }));
  expect(await screen.findByTestId("sf-audit-list")).toBeTruthy();
  expect(screen.getByTestId("sf-s-count").textContent).toBe("1");
  expect(screen.getByTestId("sf-f-count").textContent).toBe("1");

  fireEvent.click(screen.getByRole("button", { name: /Continue to Profile Match/iu }));
  expect(await screen.findByTestId("premium-readiness-box")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: /4-line intro pinned/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Top 5 posts match/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Verify with Profile Scanner/iu }));
  expect(await screen.findByText(/Add a concrete reader benefit/iu)).toBeTruthy();

  setFieldValue(
    screen.getByLabelText("Profile Bio Text"),
    "Sharing daily engineering experiments and real metrics for indie builders.",
  );
  await waitFor(() => {
    expect(screen.queryByText(/Add a concrete reader benefit/iu)).toBeNull();
  });

  fireEvent.click(screen.getByRole("button", { name: /Continue to 5-Number Health Check/iu }));
  await completeStep4AndVerifyEdit(fetchSpy, router);
}

describe("CalibrationWorkspace offline and skip paths", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("completes the 4-step Day-Zero Calibration offline via manual paste and hands off to Day 1", async () => {
    await runOfflineCalibrationSteps();
    expect(screen.getByRole("heading", { name: "Today" })).toBeTruthy();
  });

  it("supports Skip Import (Starting Fresh) and Free-plan readiness warning", async () => {
    setupCalibrationFetch({ planTier: "free" });
    renderAppAtRoute("/calibration");

    fireEvent.click(
      await screen.findByRole("button", { name: /Skip Import \(Starting Fresh\)/iu }),
    );
    expect(await screen.findByText(/Starting fresh with 0 imported posts/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Continue to Profile Match/iu }));
    expect(await screen.findByText(/~15-view typical ceiling/iu)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Back to S vs F Audit/iu }));
    fireEvent.click(screen.getByRole("button", { name: /Back to Import/iu }));
    expect(await screen.findByText(/Step 1 · Account Baseline/iu)).toBeTruthy();
  });
});

async function runXApiPreviewAndImportFlow() {
  setupCalibrationFetch({ xApiEnabled: false });
  renderAppAtRoute("/calibration");

  fireEvent.click(await screen.findByRole("button", { name: /Enable X API Manual Sync/iu }));
  expect(await screen.findByRole("button", { name: /Preview 2-Call Estimate/iu })).toBeTruthy();

  setFieldValue(screen.getByLabelText("X Handle"), "");
  fireEvent.click(screen.getByRole("button", { name: /Preview 2-Call Estimate/iu }));
  expect(await screen.findByText(/Enter your X handle before previewing/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("X Handle"), "builder_demo");
  fireEvent.click(screen.getByRole("button", { name: /Preview 2-Call Estimate/iu }));
  expect(await screen.findByTestId("xapi-estimate-preview")).toBeTruthy();
  expect(screen.getByTestId("xapi-estimate-preview").textContent).toContain("2 calls");

  setFieldValue(screen.getByLabelText("X Handle"), "other_handle");
  expect(screen.queryByTestId("xapi-estimate-preview")).toBeNull();
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: /Confirm & Import \(2 Calls\)/iu })
      .disabled,
  ).toBe(true);

  setFieldValue(screen.getByLabelText("X Handle"), "builder_demo");
  expect(await screen.findByTestId("xapi-estimate-preview")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Confirm & Import \(2 Calls\)/iu }));
  expect(await screen.findByTestId("sf-audit-list")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Continue to Profile Match/iu }));
  fireEvent.click(
    await screen.findByRole("button", { name: /Continue to 5-Number Health Check/iu }),
  );
  expect(
    (await screen.findByLabelText<HTMLInputElement>(/2\. Median Views per Post/iu)).value,
  ).toBe("250");
}

describe("CalibrationWorkspace X API import and agent readiness", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("runs the 2-call X API estimate preview and confirmed import path", async () => {
    await runXApiPreviewAndImportFlow();
    expect(screen.getByLabelText<HTMLInputElement>(/2\. Median Views per Post/iu).value).toBe(
      "250",
    );
  });

  it("exposes named controls in Calibration for createAgent()", async () => {
    setupCalibrationFetch();
    renderAppAtRoute("/calibration");
    expect(await screen.findByLabelText("X Handle")).toBeTruthy();

    const entries = getActiveAgentEntries(agent);
    expect(entries.every((entry) => Boolean(entry.label))).toBe(true);
    const result = await agent.act({
      steps: [
        { ref: "X Handle", action: "setValue", args: ["calibrated_dev"] },
        { ref: "Current X Plan", action: "setValue", args: ["Premium"] },
      ],
    });
    expect(result.ok).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("X Handle").value).toBe("calibrated_dev");
  });
});
