import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
} from "../test/test-helpers";

const agent = createAgent();

interface ShellMockOpts {
  xApiEnabled?: boolean;
  totalCalls?: number;
  liveOverrides?: Parameters<typeof makeLiveSnapshot>[0];
  failToggle?: boolean;
  failStartersOnce?: boolean;
  failStoriesOnce?: boolean;
}

function resolvePaletteData(
  url: string,
  state: { failStartersOnce: boolean; failStoriesOnce: boolean },
): Response | null {
  if (url.includes("/api/studio/starters")) {
    if (state.failStartersOnce) {
      state.failStartersOnce = false;
      return jsonResponse({ error: "starters unavailable" }, 500);
    }
    return jsonResponse({
      starters: [
        {
          id: "s1",
          number: 1,
          category: "story",
          text: "The one mistake that cost me 6 months...",
        },
      ],
      categories: ["story"],
    });
  }
  if (url.includes("/api/vault/stories")) {
    if (state.failStoriesOnce) {
      state.failStoriesOnce = false;
      return jsonResponse({ error: "stories unavailable" }, 500);
    }
    return jsonResponse({
      stories: [
        { id: "st1", title: "Coffee Shop Benchmark", sharpDetail: "$12", onlyIKnowFact: "7:15 AM" },
      ],
    });
  }
  return null;
}

function makeXApiStatusResp(enabled: boolean, totalCalls: number) {
  return jsonResponse(
    makeXApiStatus({
      xApiEnabled: enabled,
      usageToday: {
        ledgerDate: "2026-12-26",
        totalCalls,
        billedCalls: totalCalls,
        cacheHits: 0,
        billedUnits: totalCalls,
      },
    }),
  );
}

function mockShellFetch(options?: ShellMockOpts) {
  let enabled = options?.xApiEnabled ?? false;
  const totalCalls = options?.totalCalls ?? 0;
  const paletteState = {
    failStartersOnce: options?.failStartersOnce === true,
    failStoriesOnce: options?.failStoriesOnce === true,
  };

  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const paletteResp = resolvePaletteData(url, paletteState);
    if (paletteResp !== null) {
      return Promise.resolve(paletteResp);
    }
    if (url.includes("/api/xapi/toggle") && method === "PUT") {
      if (options?.failToggle === true) {
        return Promise.resolve(jsonResponse({ error: "Toggle endpoint unavailable" }, 500));
      }
      enabled = parseJsonBody(init?.body)["enabled"] === true;
      return Promise.resolve(
        jsonResponse({ xApiEnabled: enabled, status: makeXApiStatus({ xApiEnabled: enabled }) }),
      );
    }
    if (url.includes("/api/profile")) {
      return Promise.resolve(jsonResponse(makeProfileResponse({ xApiEnabled: enabled })));
    }
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(makeXApiStatusResp(enabled, totalCalls));
    }
    if (url.includes("/api/events/snapshot")) {
      return Promise.resolve(
        jsonResponse(makeLiveSnapshot({ xApiEnabled: enabled, ...options?.liveOverrides })),
      );
    }
    return Promise.resolve(jsonResponse(makeTodayResponse()));
  });
}

function makeRichLiveOverrides(): Parameters<typeof makeLiveSnapshot>[0] {
  const nowIso = new Date().toISOString();
  const endsAt = new Date(Date.now() + 45 * 60_000).toISOString();
  return {
    activeAuditions: [
      {
        postId: "post-1",
        bodyPreview: "Active audition post",
        publishedAt: nowIso,
        auditionEndsAt: endsAt,
        views: 118,
        audition: {
          state: "active",
          eligible: true,
          targetFeedPosition: 10,
          ageHours: 0.5,
          remainingWindowMs: 45 * 60_000,
          remainingViewsToCap: 82,
          likeToViewRate: 0.08,
          checks: {
            isOriginal: true,
            isSmallAccount: true,
            isWithinWindow: true,
            isUnderViewCap: true,
          },
        },
      },
    ],
    breakoutAlerts: [
      {
        postId: "post-2",
        triggered: true,
        multiplier: 6.2,
        rollingMedianViews: 150,
        elapsedHours: 3,
        urgency: "immediate_same_day",
        sameDayDeadlineMs: 10_000,
        steps: ["Ship V2 follow-up"],
      },
    ],
    dailyReplyCap: { replyDate: "2026-12-26", count: 80, capStatus: "friction" },
  };
}

async function runRailAndDrawerChecks() {
  expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();
  const nav = screen.getByRole("navigation", { name: "Workspaces" });
  expect(within(nav).getByRole("link", { name: /Studio/iu })).toBeTruthy();
  expect(within(nav).getByRole("link", { name: /Radar & Rooms/iu })).toBeTruthy();
  expect(within(nav).getByRole("link", { name: /Vault/iu })).toBeTruthy();
  expect(await within(nav).findByRole("link", { name: /Lab/iu })).toBeTruthy();
  expect(screen.getByTestId("stage-badge").textContent).toContain("Stage 3 · 10K+");

  fireEvent.click(screen.getByRole("button", { name: "Collapse workspace rail" }));
  expect(screen.getByRole("button", { name: "Expand workspace rail" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Expand workspace rail" }));
  expect(screen.getByRole("button", { name: "Collapse workspace rail" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
  expect(await screen.findByRole("button", { name: "Close navigation menu" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close navigation menu" }));
}

async function runPaletteNavigationFlow() {
  const fetchSpy = mockShellFetch({
    liveOverrides: { dailyReplyCap: { replyDate: "2026-12-26", count: 65, capStatus: "amber" } },
  });
  const { router } = renderAppAtRoute("/");
  expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();
  await waitFor(() => {
    expect(screen.getByTestId("reply-cap-pill").textContent).toContain("65 / 80");
  });

  fireEvent.click(screen.getByRole("button", { name: "Open command palette" }));
  expect(await screen.findByText(/The one mistake that cost me 6 months/iu)).toBeTruthy();
  expect(await screen.findByText(/Coffee Shop Benchmark/iu)).toBeTruthy();
  fireEvent.click(screen.getByText(/Turn X API ON/iu));
  await waitFor(() => {
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/xapi/toggle",
      expect.objectContaining({ method: "PUT" }),
    );
  });

  fireEvent.click(screen.getByRole("button", { name: "Open command palette" }));
  fireEvent.click(await screen.findByText(/The one mistake that cost me 6 months/iu));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/studio");
  });

  fireEvent.click(screen.getByRole("button", { name: "Open command palette" }));
  fireEvent.click(await screen.findByText(/Coffee Shop Benchmark/iu));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/vault");
  });

  fireEvent.click(screen.getByRole("button", { name: "Open command palette" }));
  fireEvent.click(await screen.findByText(/X API, AI Providers, 2h Windows/iu));
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/settings");
  });
}

describe("AppShell navigation and status strip", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("renders 5-workspace rail, collapses/expands, and toggles mobile drawer", async () => {
    mockShellFetch();
    renderAppAtRoute("/");
    await runRailAndDrawerChecks();
    expect(screen.getByTestId("stage-badge").textContent).toContain("Stage 3 · 10K+");
  });

  it("toggles X API Master Switch and displays active audition, breakout, and cap states", async () => {
    mockShellFetch({ totalCalls: 1, liveOverrides: makeRichLiveOverrides() });
    renderAppAtRoute("/");

    await waitFor(() => {
      expect(screen.getByTestId("audition-pill").textContent).toContain("118 / 200");
    });
    expect(screen.getByTestId("reply-cap-pill").textContent).toContain("80 / 80");
    expect(screen.getByText(/V2 Breakout \(1\)/iu)).toBeTruthy();
    expect(screen.getByText(/1 call today/iu)).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: "X API Master Toggle" }));
    await waitFor(() => {
      expect(screen.getByTestId("xapi-master-pill").textContent).toContain("X API ON");
    });
  });

  it("surfaces error alert when TopStatusStrip X API toggle fails", async () => {
    mockShellFetch({ failToggle: true });
    renderAppAtRoute("/");
    expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: "X API Master Toggle" }));
    expect(await screen.findByTestId("xapi-toggle-error")).toBeTruthy();
    expect(screen.getByTestId("xapi-toggle-error").textContent).toContain(
      "Toggle endpoint unavailable",
    );
    expect(screen.getByTestId("xapi-master-pill").textContent).toContain("X API OFF");
  });
});

describe("CommandPalette and agent-ready shell", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("opens Cmd+K Command Palette, loads starters & stories, and runs actions", async () => {
    await runPaletteNavigationFlow();
    expect(screen.getByRole("button", { name: "Open command palette" })).toBeTruthy();
  });

  it("surfaces query errors with Retry and toggle errors in CommandPalette", async () => {
    mockShellFetch({ failToggle: true, failStartersOnce: true, failStoriesOnce: true });
    renderAppAtRoute("/");
    expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Open command palette" }));
    const queryErr = await screen.findByTestId("palette-query-error");
    expect(queryErr.textContent).toContain("Could not load Post Starters or Story Bank");

    fireEvent.click(within(queryErr).getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(/The one mistake that cost me 6 months/iu)).toBeTruthy();
    expect(await screen.findByText(/Coffee Shop Benchmark/iu)).toBeTruthy();

    fireEvent.click(screen.getByText(/Turn X API ON/iu));
    const toggleErr = await screen.findByTestId("palette-toggle-error");
    expect(toggleErr.textContent).toContain("Toggle endpoint unavailable");
  });

  it("exposes named ui-sdk controls in the shell for createAgent()", async () => {
    mockShellFetch();
    renderAppAtRoute("/");
    expect(await screen.findByRole("heading", { name: "Today" })).toBeTruthy();

    const entries = getActiveAgentEntries(agent);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((entry) => Boolean(entry.label))).toBe(true);
    const labels = entries.map((entry) => entry.label);
    expect(labels).toContain("X API Master Toggle");
    expect(labels).toContain("Open command palette");
  });
});
