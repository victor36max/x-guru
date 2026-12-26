import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../lib";
import {
  extractUrl,
  getActiveAgentEntries,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeXApiStatus,
  parseJsonBody,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";

const agent = createAgent();

function createSettingsState(failProfileOnce: boolean, failCacheClear: boolean) {
  return {
    failOnce: failProfileOnce,
    failCacheClear,
    profileResp: makeProfileResponse(),
    xapiStatus: makeXApiStatus(),
  };
}

function applyProfilePatch(
  state: ReturnType<typeof createSettingsState>,
  body: Record<string, unknown>,
): Response {
  const prev = state.profileResp.profile;
  state.profileResp = {
    ...state.profileResp,
    profile: {
      ...prev,
      handle: typeof body["handle"] === "string" ? body["handle"] : prev.handle,
      offlineAnchor:
        typeof body["offlineAnchor"] === "string" ? body["offlineAnchor"] : prev.offlineAnchor,
      dailyCreditBudget:
        typeof body["dailyCreditBudget"] === "number"
          ? body["dailyCreditBudget"]
          : prev.dailyCreditBudget,
      updatedAt: new Date(Date.now() + 1000).toISOString(),
    },
  };
  return jsonResponse({ profile: state.profileResp.profile });
}

function handleSettingsMutation(
  state: ReturnType<typeof createSettingsState>,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/profile/credentials") && method === "PUT") {
    state.profileResp = {
      ...state.profileResp,
      credentials: {
        ...state.profileResp.credentials,
        hasXApiBearerToken: true,
        maskedBearerToken: "****oken",
        byokProvidersConfigured: ["grok"],
      },
    };
    return jsonResponse({ credentials: state.profileResp.credentials });
  }
  if (url.includes("/api/profile") && method === "PATCH") {
    return applyProfilePatch(state, body);
  }
  if (url.includes("/api/xapi/toggle") && method === "PUT") {
    const enabled = body["enabled"] === true;
    state.xapiStatus = { ...state.xapiStatus, xApiEnabled: enabled };
    state.profileResp = {
      ...state.profileResp,
      profile: { ...state.profileResp.profile, xApiEnabled: enabled },
    };
    return jsonResponse({ xApiEnabled: enabled, status: state.xapiStatus });
  }
  if (url.includes("/api/xapi/cache") && method === "DELETE") {
    return state.failCacheClear
      ? jsonResponse({ error: "Cache storage locked" }, 500)
      : jsonResponse({ removed: 3, mode: "all" });
  }
  return null;
}

function setupSettingsFetch(options?: { failProfileOnce?: boolean; failCacheClear?: boolean }) {
  const state = createSettingsState(
    options?.failProfileOnce === true,
    options?.failCacheClear === true,
  );
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const mutated = handleSettingsMutation(state, url, method, parseJsonBody(init?.body));
    if (mutated !== null) {
      return Promise.resolve(mutated);
    }
    if (url.includes("/api/profile")) {
      if (state.failOnce) {
        state.failOnce = false;
        return Promise.resolve(jsonResponse({ error: "server offline" }, 500));
      }
      return Promise.resolve(jsonResponse(state.profileResp));
    }
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(jsonResponse(state.xapiStatus));
    }
    return Promise.resolve(jsonResponse(makeLiveSnapshot()));
  });
  return { spy, state };
}

async function runProfileAndAnchorFlow() {
  const { spy: fetchSpy } = setupSettingsFetch({ failProfileOnce: true });
  renderAppAtRoute("/settings");

  expect(
    await screen.findByText(/Could not load Settings from the local X-Guru server/iu),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  setFieldValue(await screen.findByLabelText("X Handle"), "@new_builder");
  setFieldValue(screen.getByLabelText("Total Followers"), "-5");
  fireEvent.click(screen.getByRole("button", { name: /Save Profile & Anchor/iu }));
  expect(await screen.findByText(/Follower counts must be non-negative numbers/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Total Followers"), "240");
  setFieldValue(
    screen.getByLabelText(/Offline Grounding Anchor/iu),
    "Shut laptop at 19:30 and read a book.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Save Profile & Anchor/iu }));
  expect(
    await screen.findByText(/Account profile and offline grounding anchor saved/iu),
  ).toBeTruthy();
  expect(fetchSpy).toHaveBeenCalledWith(
    "/api/profile",
    expect.objectContaining({ method: "PATCH" }),
  );
}

async function runXApiTabFlow() {
  setupSettingsFetch();
  renderAppAtRoute("/settings");

  fireEvent.click(await screen.findByRole("tab", { name: /X API & Budget/iu }));
  fireEvent.click(screen.getByRole("switch", { name: /X API Manual Sync Master Toggle/iu }));
  expect(await screen.findByText(/X API set to ON/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText(/Daily Credit Budget/iu), "-1");
  fireEvent.click(screen.getByRole("button", { name: /Update Budget/iu }));
  expect(await screen.findByText(/non-negative integer/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText(/Daily Credit Budget/iu), "40");
  fireEvent.click(screen.getByRole("button", { name: /Update Budget/iu }));
  expect(await screen.findByText(/Daily X API credit budget updated/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Clear Cache" }));
  expect(await screen.findByText(/Cleared 3 cached X API entries/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Save X API Credentials/iu }));
  expect(await screen.findByText(/Enter a Bearer Token or OAuth User Token/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText(/X API Bearer Token/iu), "bearer-secret-token");
  setFieldValue(screen.getByLabelText(/X API OAuth User Access Token/iu), "oauth-user-token");
  fireEvent.click(screen.getByRole("button", { name: /Save X API Credentials/iu }));
  expect(await screen.findByText(/credentials saved locally with 0600/iu)).toBeTruthy();
}

async function runByokAndWindowsFlow() {
  const { spy: fetchSpy } = setupSettingsFetch();
  renderAppAtRoute("/settings");

  fireEvent.click(await screen.findByRole("tab", { name: /BYOK LLM/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Save BYOK Settings/iu }));
  expect(await screen.findByText(/BYOK LLM configuration saved/iu)).toBeTruthy();

  const byokStep = await agent.act({
    steps: [{ ref: "BYOK Provider", action: "setValue", args: ["Grok (xAI)"] }],
  });
  expect(byokStep.ok).toBe(true);
  setFieldValue(await screen.findByLabelText("Model Identifier"), "grok-4");
  setFieldValue(screen.getByLabelText(/Custom Base URL/iu), "https://api.x.ai/v1");
  setFieldValue(screen.getByLabelText(/Provider API Key/iu), "xai-test-secret");
  fireEvent.click(screen.getByRole("button", { name: /Save BYOK Settings/iu }));
  await waitFor(() => {
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/profile/credentials",
      expect.objectContaining({ method: "PUT" }),
    );
  });

  fireEvent.click(screen.getByRole("tab", { name: /2h Availability Windows/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Lunch Block/iu }));
  expect(screen.getByText(/^Lunch Block$/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Add 2h Window/iu }));
  expect(await screen.findByText(/Enter a clear window label/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Window Label"), "Post-Standup Window");
  setFieldValue(screen.getByLabelText("Start Time"), "10:15");
  fireEvent.click(screen.getByRole("button", { name: /Add 2h Window/iu }));
  expect(screen.getByText("Post-Standup Window")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove Morning Sprint" }));
  expect(screen.queryByText("Morning Sprint")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Save Availability Windows/iu }));
  expect(await screen.findByText(/2-Hour Availability Windows saved/iu)).toBeTruthy();
}

async function runSseLiveSyncFlow() {
  const { state } = setupSettingsFetch();
  const { queryClient } = renderAppAtRoute("/settings");
  expect((await screen.findByLabelText<HTMLInputElement>("X Handle")).value).toBe("builder_demo");
  state.profileResp = {
    ...state.profileResp,
    profile: {
      ...state.profileResp.profile,
      handle: "cli_synced_handle",
      offlineAnchor: "Updated via MCP CLI",
      dailyCreditBudget: 75,
      updatedAt: "2026-12-26T15:00:00.000Z",
    },
  };
  await queryClient.invalidateQueries({ queryKey: queryKeys.profile });
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLInputElement>("X Handle").value).toBe("cli_synced_handle");
  });
  expect(screen.getByLabelText<HTMLTextAreaElement>(/Offline Grounding Anchor/iu).value).toBe(
    "Updated via MCP CLI",
  );
  fireEvent.click(screen.getByRole("tab", { name: /X API & Budget/iu }));
  expect(screen.getByLabelText<HTMLInputElement>(/Daily Credit Budget/iu).value).toBe("75");
}

describe("SettingsWorkspace tabs", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("recovers from load error and saves Account Profile & Offline Anchor", async () => {
    await runProfileAndAnchorFlow();
    expect(screen.getByText(/Account profile and offline grounding anchor saved/iu)).toBeTruthy();
  });

  it("manages X API toggle, budget, cache clear, and BYO credentials", async () => {
    await runXApiTabFlow();
    expect(screen.getByText(/credentials saved locally with 0600/iu)).toBeTruthy();
  });

  it("manages BYOK LLM configuration and 2-Hour Availability Windows", async () => {
    await runByokAndWindowsFlow();
    expect(screen.getByText(/2-Hour Availability Windows saved/iu)).toBeTruthy();
  });

  it("surfaces X API cache clear errors visibly", async () => {
    setupSettingsFetch({ failCacheClear: true });
    renderAppAtRoute("/settings");
    fireEvent.click(await screen.findByRole("tab", { name: /X API & Budget/iu }));
    fireEvent.click(screen.getByRole("button", { name: "Clear Cache" }));
    expect(await screen.findByText(/Cache storage locked/iu)).toBeTruthy();
  });

  it("live-syncs external SSE profile updates into Settings form fields", async () => {
    await runSseLiveSyncFlow();
    expect(screen.getByLabelText<HTMLInputElement>(/Daily Credit Budget/iu).value).toBe("75");
  });
});

describe("SettingsWorkspace agent readiness", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("allows an agent via createAgent() to inspect and update Settings controls", async () => {
    setupSettingsFetch();
    renderAppAtRoute("/settings");
    expect(await screen.findByLabelText("X Handle")).toBeTruthy();

    const entries = getActiveAgentEntries(agent);
    expect(entries.every((entry) => Boolean(entry.label))).toBe(true);
    const labels = entries.map((entry) => entry.label);
    expect(labels).toEqual(
      expect.arrayContaining(["X Handle", "X Plan Tier", "Growth Stage", "Profile Bio"]),
    );

    const result = await agent.act({
      steps: [
        { ref: "X Handle", action: "setValue", args: ["agent_builder"] },
        { ref: "X Plan Tier", action: "setValue", args: ["Premium"] },
        { ref: "Growth Stage", action: "setValue", args: ["1K–10K"] },
      ],
    });
    expect(result.ok).toBe(true);
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("X Handle").value).toBe("agent_builder");
    });
  });
});
