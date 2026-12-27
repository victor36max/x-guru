import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAgentUiBridgeStore } from "../lib";
import { setupAskAgentFetchMock } from "../test/ask-agent-mock";
import { makePost, setupStudioFetch } from "../test/studio-test-helpers";
import {
  extractUrl,
  getActiveAgentEntries,
  jsonResponse,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";

const agent = createAgent();

async function runShipOrTrashAndScratchFlow() {
  const now = Date.now();
  const expired = makePost({
    id: "post-expired",
    body: "Old forgotten draft about pricing tiers that sat for 25 hours.",
    createdAt: new Date(now - 26 * 3_600_000).toISOString(),
    scratchExpiresAt: new Date(now - 2 * 3_600_000).toISOString(),
  });
  const active = makePost({
    id: "post-active",
    body: "Active scratchpad waiting to be polished today.",
    createdAt: new Date(now - 2 * 3_600_000).toISOString(),
    scratchExpiresAt: new Date(now + 22 * 3_600_000).toISOString(),
  });
  setupStudioFetch({ failProfileOnce: true, initialPosts: [expired, active] });
  renderAppAtRoute("/studio");

  expect(await screen.findByText(/Could not load Studio data/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  expect(await screen.findByTestId("ship-or-trash-banner")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Load & Ship" }));
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "pricing tiers",
    );
  });

  fireEvent.click(screen.getAllByRole("button", { name: /Trash/iu })[0]!);
  await waitFor(() => {
    expect(screen.queryByTestId("ship-or-trash-banner")).toBeNull();
  });

  fireEvent.click(screen.getAllByRole("button", { name: /^Active scratchpad/iu })[0]!);
  fireEvent.click(screen.getByRole("button", { name: /New Blank Post/iu }));
  expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
}

async function runChairAndFailureChecks() {
  fireEvent.click(screen.getByTestId("chair-ask-agent-fix-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));

  fireEvent.click(screen.getByRole("button", { name: /Show 6 Ch 7 Pairs/iu }));
  fireEvent.click(screen.getAllByRole("button", { name: "Use Line 1" })[0]!);
  expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value.length).toBeGreaterThan(
    10,
  );

  fireEvent.click(screen.getByRole("checkbox", { name: /Attaching video/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Shows real change over time/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Carousel \(check Slide 2\)/iu }));
  expect(screen.getByTestId("linter-failure-museum").textContent).toContain("Incomplete");
  fireEvent.click(screen.getByRole("checkbox", { name: /Slide 2 verified/iu }));
  expect(screen.getByTestId("linter-failure-museum").textContent).not.toContain("Incomplete");
  fireEvent.click(screen.getByRole("checkbox", { name: /Attempt #1 — thinking of quitting/iu }));
  expect(screen.getByTestId("linter-failure-museum").textContent).toContain("Attempt #1");
  fireEvent.click(screen.getByRole("checkbox", { name: /V3\+ of same joke/iu }));
  expect(screen.getByTestId("linter-failure-museum").textContent).toContain("V3");

  fireEvent.click(screen.getByRole("button", { name: /Save 24h Scratchpad/iu }));
  expect(await screen.findByText(/Saved to 24h scratchpad/iu)).toBeTruthy();
}

async function runComposerLintersFlow() {
  setupStudioFetch();
  renderAppAtRoute("/studio");
  const bodyField = await screen.findByLabelText("Main Post Copy");

  setFieldValue(
    bodyField,
    "Excited to announce I built my new app for crypto trading! Read more at https://example.com/launch",
  );
  expect(screen.getByTestId("linter-stranger-card").textContent).toContain("F · Insider");
  expect(screen.getByTestId("linter-pillar-card").textContent).toContain("Off-pillar draft");
  expect(screen.getByTestId("linter-chair-card").textContent).toContain("Flip to You/Your");
  expect(screen.getByTestId("link-split-alert")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Split Link to Reply #1/iu }));
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).not.toContain(
      "https://example.com/launch",
    );
  });
  expect(screen.getByLabelText<HTMLTextAreaElement>(/Reply #1 Slot/iu).value).toContain(
    "https://example.com/launch",
  );
  await runChairAndFailureChecks();
}

async function runAgentReadinessCheck() {
  setupStudioFetch();
  renderAppAtRoute("/studio");
  expect(await screen.findByLabelText("Main Post Copy")).toBeTruthy();

  const entries = getActiveAgentEntries(agent);
  expect(entries.every((entry) => Boolean(entry.label))).toBe(true);
  const labels = entries.map((entry) => entry.label);
  expect(labels).toEqual(
    expect.arrayContaining([
      "Main Post Copy",
      "Post Kind",
      "Format Shape",
      "Topic Pillar (3-Lock)",
    ]),
  );

  const result = await agent.act({
    steps: [
      {
        ref: "Main Post Copy",
        action: "setValue",
        args: ["You cut build time by 42% when you cache SQLite fixtures."],
      },
      { ref: "Post Kind", action: "setValue", args: ["Moving-Train Quote"] },
      { ref: "Format Shape", action: "setValue", args: ["Bookmarkable List"] },
      {
        ref: "Topic Pillar (3-Lock)",
        action: "setValue",
        args: ["Pillar 1: SQLite Engineering"],
      },
    ],
  });
  expect(result.ok).toBe(true);
}

async function runLoadPostRaceAndNumericQaResetFlow() {
  const now = Date.now();
  const postA = makePost({
    id: "post-race-a",
    body: "Post A has 42 metrics.",
    numericQaVerified: true,
    createdAt: new Date(now - 3_600_000).toISOString(),
    scratchExpiresAt: new Date(now + 20 * 3_600_000).toISOString(),
  });
  const postB = makePost({
    id: "post-race-b",
    body: "Post B has 99 checks.",
    createdAt: new Date(now - 1_800_000).toISOString(),
    scratchExpiresAt: new Date(now + 22 * 3_600_000).toISOString(),
  });
  const { spy } = setupStudioFetch({ initialPosts: [postA, postB] });
  const baseImpl = spy.getMockImplementation();
  let resolvePostA: ((res: Response) => void) | undefined;
  spy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    if (url.endsWith("/api/posts/post-race-a") && (init?.method ?? "GET") === "GET") {
      return new Promise<Response>((resolve) => {
        resolvePostA = resolve;
      });
    }
    return baseImpl === undefined ? Promise.reject(new Error("unmocked")) : baseImpl(input, init);
  });

  renderAppAtRoute("/studio");
  fireEvent.click((await screen.findAllByRole("button", { name: /^Post A has 42/iu }))[0]!);
  const bodyField = screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy");
  expect(bodyField.value).toContain("42 metrics");

  // User edits Post A while Post A details fetch is still in flight; stale resolve must not clobber
  setFieldValue(bodyField, "Post A edited to 77 metrics.");
  resolvePostA?.(jsonResponse({ post: postA, hooks: [] }));
  await waitFor(() => {
    expect(bodyField.value).toBe("Post A edited to 77 metrics.");
  });

  // Editing body must reset numericQaVerified back to false
  fireEvent.click(screen.getByRole("button", { name: /Open 5-Check Publish Gate/iu }));
  const numericCheckbox = await screen.findByRole("checkbox", { name: /I verified all/iu });
  expect(numericCheckbox.getAttribute("aria-checked")).toBe("false");
}

async function runAiSlopAskAgentFixFlow() {
  const capturedTurns: Record<string, unknown>[] = [];
  setupAskAgentFetchMock({
    configured: true,
    capturedTurns,
    stagedText: "SQLite WAL grew to 12GB after one cursor stayed open overnight.",
  });
  renderAppAtRoute("/studio");
  const bodyField = await screen.findByLabelText<HTMLTextAreaElement>("Main Post Copy");
  setFieldValue(bodyField, "My school bought 41 whiteboards in June.");
  expect(screen.getByTestId("linter-ai-slop-card").textContent).toContain("Clean · 0/100");
  expect(screen.queryByTestId("ai-slop-ask-agent-fix-btn")).toBeNull();
  setFieldValue(
    bodyField,
    "Let's dive into a game-changer tapestry — it's not just software — it's a paradigm shift 🚀",
  );
  expect(screen.getByTestId("linter-ai-slop-card").textContent).toContain("Slop");
  fireEvent.click(screen.getByTestId("ai-slop-ask-agent-fix-btn"));
  await waitFor(() => {
    expect(capturedTurns).toHaveLength(1);
  });
  expect(capturedTurns[0]?.["skillId"]).toBe("xguru-human-editor");
  expect(String(capturedTurns[0]?.["message"])).toContain("AI-Slop Detector");
  await waitFor(() => {
    expect(bodyField.value).toContain("SQLite WAL grew to 12GB");
  });
}

async function runLowSignalStrangerGradeFFlow() {
  const capturedTurns: Record<string, unknown>[] = [];
  setupAskAgentFetchMock({ configured: true, capturedTurns });
  renderAppAtRoute("/studio");
  const bodyField = await screen.findByLabelText<HTMLTextAreaElement>("Main Post Copy");
  setFieldValue(bodyField, "Thoughts on building things");
  const strangerCard = screen.getByTestId("linter-stranger-card");
  expect(strangerCard.textContent).toContain("F · Insider");
  expect(strangerCard.textContent).not.toContain("Zero insider openers");
  expect(strangerCard.textContent).toContain("Lacks cold-reader concrete signals");
  fireEvent.click(screen.getByTestId("stranger-ask-agent-fix-btn"));
  await waitFor(() => {
    expect(capturedTurns).toHaveLength(1);
  });
  expect(capturedTurns[0]?.["skillId"]).toBe("xguru-stranger-auditor");
  expect(String(capturedTurns[0]?.["message"])).toContain("lacks cold-reader concrete signals");
}

describe("StudioWorkspace composer, Ship-or-Trash, and live linters", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetAgentUiBridgeStore();
  });

  it("recovers from error, enforces 24h Ship-or-Trash, and clears to a blank draft", async () => {
    await runShipOrTrashAndScratchFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
  });

  it("runs Stranger/Insider, Off-Pillar, Turn the Chair, Link Split, and Failure Museum linters", async () => {
    await runComposerLintersFlow();
    expect(screen.getByText(/Saved to 24h scratchpad/iu)).toBeTruthy();
  });

  it("detects AI slop in StudioLintersPanel and stages cleaned rewrite via Ask Agent to Fix", async () => {
    await runAiSlopAskAgentFixFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "SQLite WAL grew to 12GB",
    );
  });

  it("shows low-signal explanation and Ask Agent to Fix on Grade F drafts without insider findings", async () => {
    await runLowSignalStrangerGradeFFlow();
    expect(screen.getByTestId("ask-agent-drawer")).toBeTruthy();
  });

  it("guards async onLoadPost races and resets numericQaVerified when body edits occur", async () => {
    await runLoadPostRaceAndNumericQaResetFlow();
    expect(
      screen.getByRole("checkbox", { name: /I verified all/iu }).getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("exposes named controls in Studio for createAgent()", async () => {
    await runAgentReadinessCheck();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "cut build time by 42%",
    );
  });
});
