import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeTestDefaults, makeTestModels, makeTestProviders } from "../test/ai-providers-fixtures";
import {
  createTestQueryClient,
  extractUrl,
  jsonResponse,
  parseJsonBody,
} from "../test/test-helpers";
import { ModelPicker, type ModelPickerProps, type ModelPickerValue } from "./model-picker";
import {
  clampThinkingLevel,
  decodeModelKey,
  formatContextWindow,
  getProviderAuthBadge,
} from "./model-picker-helpers";

const THINKING_LEVELS: readonly ModelPickerValue["thinkingLevel"][] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

const agent = createAgent();

function renderModelPicker(props: ModelPickerProps = {}) {
  const queryClient = createTestQueryClient();
  const rootRoute = createRootRoute({ component: Outlet });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => <ModelPicker {...props} />,
  });
  const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings",
    component: () => <div>Settings Destination</div>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, settingsRoute]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return {
    queryClient,
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  };
}

function setupModelPickerFetch(options?: {
  readonly empty?: boolean;
  readonly failOnce?: boolean;
  readonly failSave?: boolean;
}) {
  let failOnce = options?.failOnce === true;
  let defaults = makeTestDefaults();
  const providers = options?.empty === true ? [] : makeTestProviders();
  const models = options?.empty === true ? [] : makeTestModels();

  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (url.includes("/api/ai/models")) {
      if (failOnce) {
        failOnce = false;
        return Promise.resolve(jsonResponse({ error: "db busy" }, 500));
      }
      return Promise.resolve(jsonResponse({ models, defaults }));
    }
    if (url.includes("/api/ai/providers")) {
      return Promise.resolve(jsonResponse({ providers, defaults }));
    }
    if (url.includes("/api/ai/defaults") && method === "PATCH") {
      if (options?.failSave === true) {
        return Promise.resolve(jsonResponse({ error: "Cannot persist defaults" }, 500));
      }
      const body = parseJsonBody(init?.body);
      const rawLevel = body["thinkingLevel"];
      const nextThinking =
        THINKING_LEVELS.find((lvl) => lvl === rawLevel) ?? defaults.thinkingLevel;
      defaults = {
        providerId: typeof body["providerId"] === "string" ? body["providerId"] : null,
        modelId: typeof body["modelId"] === "string" ? body["modelId"] : null,
        thinkingLevel: nextThinking,
      };
      return Promise.resolve(jsonResponse({ defaults }));
    }
    return Promise.resolve(jsonResponse({ ok: true }));
  });
  return { spy };
}

function renderControlledPicker(changes: ModelPickerValue[]) {
  function ControlledHarness() {
    const [val, setVal] = useState<ModelPickerValue>({
      providerId: "anthropic",
      modelId: "claude-sonnet-4-5",
      thinkingLevel: "low",
    });
    return (
      <ModelPicker
        compact
        onChange={(next) => {
          changes.push(next);
          setVal(next);
        }}
        persistDefaults={false}
        surface="enamel"
        value={val}
      />
    );
  }
  const queryClient = createTestQueryClient();
  const router = createRouter({
    routeTree: createRootRoute({ component: ControlledHarness }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("model-picker helpers", () => {
  it("handles key decoding, context formatting, badges, and thinking level clamping", () => {
    expect(decodeModelKey(null)).toBeNull();
    expect(decodeModelKey("invalid-key")).toBeNull();
    expect(decodeModelKey("anthropic::claude-sonnet-4-5")).toStrictEqual({
      providerId: "anthropic",
      modelId: "claude-sonnet-4-5",
    });
    expect(formatContextWindow(1_047_576)).toBe("1M");
    expect(formatContextWindow(128_000)).toBe("128K");
    expect(formatContextWindow(512)).toBe("512");
    expect(getProviderAuthBadge().label).toBe("Configured");
    expect(
      getProviderAuthBadge({ ...makeTestProviders()[0]!, authKind: "env", connected: true }).label,
    ).toBe("Env Key");
    const reasoningModel = makeTestModels()[0]!;
    expect(clampThinkingLevel("max", reasoningModel)).toBe("medium");
    expect(clampThinkingLevel("high", reasoningModel)).toBe("high");
    expect(clampThinkingLevel("high", makeTestModels()[1])).toBe("off");
  });
});

describe("ModelPicker empty & persistence flows", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("shows instructive Add AI Provider empty state linking to /settings?tab=ai-providers", async () => {
    setupModelPickerFetch({ empty: true });
    renderModelPicker();
    expect(await screen.findByTestId("model-picker-empty")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Add AI Provider/iu }).getAttribute("href")).toBe(
      "/settings?tab=ai-providers",
    );
  });

  it("recovers from load errors and persists reasoning model & thinking level defaults", async () => {
    const { spy } = setupModelPickerFetch({ failOnce: true });
    renderModelPicker({ label: "Default Model", persistDefaults: true });
    expect(await screen.findByText(/Could not load available AI models/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("model-picker")).toBeTruthy();
    expect(screen.getByTestId("thinking-level-trigger")).toBeTruthy();
    expect(screen.getByTestId("model-picker-selected-meta").textContent).toContain(
      "Anthropic · Subscription",
    );
    const thinkStep = await agent.act({
      steps: [{ ref: "Thinking Level", action: "setValue", args: ["High"] }],
    });
    expect(thinkStep.ok).toBe(true);
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        "/api/ai/defaults",
        expect.objectContaining({ method: "PATCH" }),
      );
    });
    expect(await screen.findByText(/Default model settings saved/iu)).toBeTruthy();
    const switchNonReasoning = await agent.act({
      steps: [{ ref: "Default Model", action: "setValue", args: ["GPT-4.1 Mini"] }],
    });
    expect(switchNonReasoning.ok).toBe(true);
    await waitFor(() => {
      expect(screen.queryByTestId("thinking-level-trigger")).toBeNull();
    });
  });
});

describe("ModelPicker controlled & error flows", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("supports controlled mode without calling PATCH /api/ai/defaults", async () => {
    const { spy } = setupModelPickerFetch();
    const changes: ModelPickerValue[] = [];
    renderControlledPicker(changes);
    expect(await screen.findByTestId("model-picker")).toBeTruthy();
    const actRes = await agent.act({
      steps: [{ ref: "Model", action: "setValue", args: ["Llama 3.2"] }],
    });
    expect(actRes.ok).toBe(true);
    expect(changes.at(-1)).toStrictEqual({
      providerId: "ollama",
      modelId: "llama3.2",
      thinkingLevel: "off",
    });
    expect(spy.mock.calls.some(([u]) => extractUrl(u).includes("/api/ai/defaults"))).toBe(false);
  });

  it("surfaces PATCH /api/ai/defaults errors cleanly with AA contrast on porcelain and enamel", async () => {
    setupModelPickerFetch({ failSave: true });
    const first = renderModelPicker({ persistDefaults: true, surface: "porcelain" });
    expect(await screen.findByTestId("model-picker")).toBeTruthy();
    await agent.act({ steps: [{ ref: "Thinking Level", action: "setValue", args: ["Low"] }] });
    const porcelainErr = await screen.findByText(/Cannot persist defaults/iu);
    expect(porcelainErr.className).toContain("text-[#b31623]");
    first.unmount();

    renderModelPicker({ persistDefaults: true, surface: "enamel" });
    expect(await screen.findByTestId("model-picker")).toBeTruthy();
    await agent.act({ steps: [{ ref: "Thinking Level", action: "setValue", args: ["Low"] }] });
    const enamelErr = await screen.findByText(/Cannot persist defaults/iu);
    expect(enamelErr.className).toContain("text-[#fcc2c7]");
  });
});
