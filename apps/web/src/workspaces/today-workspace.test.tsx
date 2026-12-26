import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeSprint,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";

interface TodayMockOpts {
  handle?: string;
  offlineAnchor?: string;
  todayFails?: boolean;
  addLineFails?: boolean;
  questComplete?: boolean;
  lines?: readonly string[];
}

function makeQuestSummary(complete: boolean) {
  if (!complete) {
    return makeTodayResponse().questSummary;
  }
  return {
    completedCount: 30,
    totalDays: 30 as const,
    completionPercent: 100,
    isComplete: true,
    nextDay: undefined,
    currentPhase: "ride_it" as const,
  };
}

function applySprintPatch(sprint: ReturnType<typeof makeSprint>, body: Record<string, unknown>) {
  return {
    ...sprint,
    block1Completed:
      typeof body["block1Completed"] === "boolean"
        ? body["block1Completed"]
        : sprint.block1Completed,
    block2Completed:
      typeof body["block2Completed"] === "boolean"
        ? body["block2Completed"]
        : sprint.block2Completed,
    block3Completed:
      typeof body["block3Completed"] === "boolean"
        ? body["block3Completed"]
        : sprint.block3Completed,
    offlineAnchorCompleted:
      typeof body["offlineAnchorCompleted"] === "boolean"
        ? body["offlineAnchorCompleted"]
        : sprint.offlineAnchorCompleted,
  };
}

function resolveTodayStaticResponse(url: string, options?: TodayMockOpts): Response | null {
  if (url.includes("/api/profile")) {
    return jsonResponse(
      makeProfileResponse({
        handle: options?.handle ?? "builder_demo",
        offlineAnchor: options?.offlineAnchor ?? "Close X after 60m.",
      }),
    );
  }
  if (url.includes("/api/xapi/status")) {
    return jsonResponse(makeXApiStatus());
  }
  if (url.includes("/api/events/snapshot")) {
    return jsonResponse(makeLiveSnapshot());
  }
  return null;
}

function setupTodayFetch(options?: TodayMockOpts) {
  let todayFailOnce = options?.todayFails === true;
  let sprint = makeSprint({
    tomorrowThreeLinesJson: options?.lines ?? ["Why $12 coffee beat $200 ads"],
  });

  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const staticResp = resolveTodayStaticResponse(url, options);
    if (staticResp !== null) {
      return Promise.resolve(staticResp);
    }
    if (url.includes("/api/today/tomorrow-lines") && method === "POST") {
      if (options?.addLineFails === true) {
        return Promise.resolve(jsonResponse({ error: "Line limit reached" }, 400));
      }
      const rawLine = parseJsonBody(init?.body)["line"];
      const line = typeof rawLine === "string" ? rawLine : "";
      sprint = { ...sprint, tomorrowThreeLinesJson: [...sprint.tomorrowThreeLinesJson, line] };
      return Promise.resolve(jsonResponse({ sprint }));
    }
    if (url.includes("/api/today/sprint") && method === "PATCH") {
      sprint = applySprintPatch(sprint, parseJsonBody(init?.body));
      return Promise.resolve(jsonResponse({ sprint }));
    }
    if (todayFailOnce) {
      todayFailOnce = false;
      return Promise.resolve(jsonResponse({ error: "db busy" }, 500));
    }
    return Promise.resolve(
      jsonResponse(
        makeTodayResponse({
          sprint,
          questSummary: makeQuestSummary(options?.questComplete === true),
        }),
      ),
    );
  });
}

async function runUncalibratedSprintFlow() {
  const fetchSpy = setupTodayFetch({ handle: "", offlineAnchor: "", lines: [] });
  renderAppAtRoute("/");

  expect(await screen.findByText(/Run your 3-minute Day-Zero Calibration first/iu)).toBeTruthy();
  expect(screen.getByText(/No offline anchor configured yet/iu)).toBeTruthy();
  expect(screen.getByText(/Capture 3 raw lines from real life today/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("checkbox", { name: /Block 1/iu }));
  await waitFor(() => {
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/today/sprint",
      expect.objectContaining({ method: "PATCH" }),
    );
  });
  fireEvent.click(screen.getByRole("checkbox", { name: /Block 2/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Block 3/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /60 minutes done/iu }));

  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText(/Write one concrete line before saving/iu)).toBeTruthy();

  setFieldValue(
    screen.getByLabelText("Line for tomorrow"),
    "Measured 68% higher replies on concrete screenshots",
  );
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(
    await screen.findByText(/Measured 68% higher replies on concrete screenshots/iu),
  ).toBeTruthy();
}

describe("TodayWorkspace and stub workspaces", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows uncalibrated callout, toggles sprint blocks & anchor, and saves tomorrow lines", async () => {
    await runUncalibratedSprintFlow();
    expect(screen.getByText(/Measured 68% higher replies on concrete screenshots/iu)).toBeTruthy();
  });

  it("handles Today load errors with Retry, completed 30-day quest, and line save errors", async () => {
    setupTodayFetch({ todayFails: true, addLineFails: true, questComplete: true });
    renderAppAtRoute("/");

    expect(
      await screen.findByText(/Could not load Today cockpit data from the local X-Guru server/iu),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText(/30 \/ 30 days/iu)).toBeTruthy();
    expect(screen.getByText(/All 30 stations completed/iu)).toBeTruthy();

    setFieldValue(screen.getByLabelText("Line for tomorrow"), "Extra line that fails");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText(/Line limit reached/iu)).toBeTruthy();
  });

  it("renders all 4 modular workspace stubs (/studio, /radar, /vault, /lab)", async () => {
    setupTodayFetch();
    const routes: readonly [string, string][] = [
      ["/studio", "Studio"],
      ["/radar", "Radar & Rooms"],
      ["/vault", "Vault"],
      ["/lab", "Lab"],
    ];
    for (const [path, heading] of routes) {
      const view = renderAppAtRoute(path);
      // Sequential route mount/unmount verification
      // oxlint-disable-next-line no-await-in-loop
      expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
      view.unmount();
    }
  });
});
