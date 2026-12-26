import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePost, mockClipboard, setupStudioFetch } from "../test/studio-test-helpers";
import { getActiveAgentEntries, renderAppAtRoute, setFieldValue } from "../test/test-helpers";

const agent = createAgent();

async function runShipOrTrashAndScratchFlow() {
  const expired = makePost({
    id: "post-expired",
    body: "Old forgotten draft about pricing tiers that sat for 25 hours.",
    createdAt: "2026-12-24T00:00:00.000Z",
    scratchExpiresAt: "2026-12-25T00:00:00.000Z",
  });
  const active = makePost({
    id: "post-active",
    body: "Active scratchpad waiting to be polished today.",
    createdAt: "2026-12-26T10:00:00.000Z",
    scratchExpiresAt: "2026-12-27T10:00:00.000Z",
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
  mockClipboard();
  fireEvent.click(screen.getByRole("button", { name: /Copy Rewrite Prompt/iu }));
  await waitFor(() => {
    expect(screen.getByRole("button", { name: /Rewrite Prompt Copied/iu })).toBeTruthy();
  });

  fireEvent.click(screen.getByRole("button", { name: /Show 6 Ch 7 Pairs/iu }));
  fireEvent.click(screen.getAllByRole("button", { name: "Use Line 1" })[0]!);
  expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value.length).toBeGreaterThan(
    10,
  );

  fireEvent.click(screen.getByRole("checkbox", { name: /Attaching video/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Shows real change over time/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Carousel \(check Slide 2\)/iu }));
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

describe("StudioWorkspace composer, Ship-or-Trash, and live linters", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("recovers from error, enforces 24h Ship-or-Trash, and clears to a blank draft", async () => {
    await runShipOrTrashAndScratchFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
  });

  it("runs Stranger/Insider, Off-Pillar, Turn the Chair, Link Split, and Failure Museum linters", async () => {
    await runComposerLintersFlow();
    expect(screen.getByText(/Saved to 24h scratchpad/iu)).toBeTruthy();
  });

  it("exposes named controls in Studio for createAgent()", async () => {
    await runAgentReadinessCheck();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "cut build time by 42%",
    );
  });
});
