import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockClipboard, setupStudioFetch } from "../test/studio-test-helpers";
import { buildBreakoutAndSelfQuotePosts } from "../test/studio-visuals-mock";
import { renderAppAtRoute, setFieldValue } from "../test/test-helpers";

describe("StudioWorkspace 2b — V2 Breakout Studio", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("triggers V2 Breakout banner, mines pasted comments locally, drafts V2, and launches Ask Agent", async () => {
    setupStudioFetch({ initialPosts: buildBreakoutAndSelfQuotePosts(), xApiEnabled: false });
    mockClipboard();
    renderAppAtRoute("/studio");

    expect(await screen.findByTestId("v2-breakout-banner")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Open V2 Same-Day Studio/iu }));
    expect(await screen.findByTestId("v2-studio-section")).toBeTruthy();
    expect(screen.getByTestId("v2-elapsed-countdown").textContent).toContain("since V1");
    expect(screen.queryByText(/Local Mode \(X API OFF\)/iu)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Load Sample Replies" }));
    fireEvent.click(screen.getByRole("button", { name: "Mine Gaps & Objections" }));
    expect(await screen.findByTestId("v2-mined-clusters")).toBeTruthy();
    expect(screen.getByTestId("v2-mine-status").textContent).toContain('"you forgot" gaps');

    fireEvent.click(screen.getByTestId("v2-ask-agent-btn"));
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));

    setFieldValue(screen.getByLabelText(/V2 Post URL/iu), "https://x.com/builder/status/999000");
    fireEvent.click(screen.getByRole("button", { name: /Copy V1->V2 Bridge Reply/iu }));
    expect(await screen.findByText(/Copied bridge reply/iu)).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Draft V2 in Composer" })[0]!);
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
        "Read every comment",
      );
    });
  });
});

describe("StudioWorkspace 2b — V2 Live Reply Sync", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("syncs live V1 replies when X API Master Toggle is ON", async () => {
    setupStudioFetch({ initialPosts: buildBreakoutAndSelfQuotePosts(), xApiEnabled: true });
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("button", { name: /Open V2 Same-Day Studio/iu }));
    fireEvent.click(screen.getByRole("combobox", { name: /V1 Breakout Source Post/iu }));
    fireEvent.click(await screen.findByRole("option", { name: /Manual Breakout Trigger/iu }));
    fireEvent.click(screen.getByRole("combobox", { name: /V1 Breakout Source Post/iu }));
    fireEvent.click(await screen.findByRole("option", { name: /How cooked is your local dev/iu }));
    fireEvent.click(await screen.findByRole("button", { name: /Sync Live Replies from X/iu }));
    await waitFor(() => {
      expect(
        screen.getByLabelText<HTMLTextAreaElement>(/V1 Replies to Group Locally/iu).value,
      ).toContain("@live_reader");
    });
  });
});

describe("StudioWorkspace 2b — V2 Manual Mode", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("supports manual offline V2 mode when no breakout exists and validates empty comments", async () => {
    setupStudioFetch({ initialPosts: [], xApiEnabled: false });
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /V2 Breakout/iu }));
    expect(await screen.findByTestId("v2-studio-section")).toBeTruthy();
    setFieldValue(screen.getByLabelText(/Hours Elapsed Since V1/iu), "30");
    setFieldValue(screen.getByLabelText(/V1 Original Post Text/iu), "My V1 manual post");
    fireEvent.click(screen.getByRole("button", { name: "Mine Gaps & Objections" }));
    expect(await within(screen.getByTestId("v2-studio-section")).findByRole("alert")).toBeTruthy();
  });
});

async function runMultiplierAndSelfQuoteFlow() {
  fireEvent.click(await screen.findByTestId("studio-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));

  fireEvent.click(screen.getByRole("tab", { name: /1-to-5 Multiplier/iu }));
  expect(await screen.findByTestId("multiplier-section")).toBeTruthy();
  fireEvent.click(screen.getByRole("combobox", { name: /Source Post or Idea/iu }));
  fireEvent.click(await screen.findByRole("option", { name: /How cooked is your local dev/iu }));
  fireEvent.click(screen.getByRole("combobox", { name: /Original Shape/iu }));
  fireEvent.click((await screen.findAllByRole("option"))[1]!);
  setFieldValue(screen.getByLabelText("Source Idea Title"), "SQLite WAL checkpoints");
  setFieldValue(
    screen.getByLabelText("Core Idea / Lived Takeaway"),
    "Close idle read cursors every min.",
  );
  setFieldValue(screen.getByLabelText("Original Person / Audience"), "indie dev");
  setFieldValue(
    screen.getByLabelText(/Disagreement Harvester/iu),
    "SQLite breaks when two processes write at once.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Generate 5 Derivative Briefs/iu }));
  expect(await screen.findByText(/Generated 5 human-writable derivative briefs/iu)).toBeTruthy();
  expect(screen.getByTestId("multiplier-pivot-answer_best_comment")).toBeTruthy();

  fireEvent.click(screen.getByTestId("multiplier-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));

  fireEvent.click(screen.getAllByRole("button", { name: "Draft in Composer" })[0]!);
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain("SQLite");
  });
  fireEvent.click(screen.getByRole("tab", { name: /1-to-5 Multiplier/iu }));
  expect(await screen.findByTestId("self-quote-candidate-p-selfquote-day5")).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: /Draft Delayed Self-Quote/iu })[0]!);
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "The detail I left out",
    );
  });
}

describe("StudioWorkspace 2b — 1-to-5 Multiplier & Ask Agent Triggers", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("multiplies 1 idea into 5 briefs, launches Multiply with Agent, and surfaces Day +4..+7 self-quote", async () => {
    setupStudioFetch({ initialPosts: buildBreakoutAndSelfQuotePosts() });
    mockClipboard();
    renderAppAtRoute("/studio");
    await runMultiplierAndSelfQuoteFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "The detail I left out",
    );
  });

  it("validates empty multiplier inputs and exposes Turn Story into Series with Agent", async () => {
    setupStudioFetch({ initialPosts: [] });
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /1-to-5 Multiplier/iu }));
    setFieldValue(screen.getByLabelText("Source Idea Title"), "");
    setFieldValue(screen.getByLabelText("Core Idea / Lived Takeaway"), "");
    fireEvent.click(screen.getByRole("button", { name: /Generate 5 Derivative Briefs/iu }));
    expect(await within(screen.getByTestId("multiplier-section")).findByRole("alert")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Story -> Series/iu }));
    fireEvent.click(await screen.findByTestId("story-series-ask-agent-btn"));
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  });
});

function mockEmptyRepliesAndMineError() {
  const base = setupStudioFetch({
    initialPosts: buildBreakoutAndSelfQuotePosts(),
    xApiEnabled: true,
  });
  let syncCalls = 0;
  const origImpl = base.spy.getMockImplementation();
  base.spy.mockImplementation((input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith("/api/xapi/sync/replies")) {
      syncCalls += 1;
      const payload =
        syncCalls === 1
          ? { ok: true, mode: "live", data: [] }
          : { ok: false, mode: "offline", error: "Budget cap hit" };
      return Promise.resolve(
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    if (url.endsWith("/api/studio/v2/mine")) {
      return Promise.resolve(
        new Response(JSON.stringify({ error: "Service unavailable" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    return origImpl ? origImpl(input, init) : Promise.resolve(new Response("{}"));
  });
}

describe("StudioWorkspace 2b — V2 Sync & Error Edge Branches", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("handles empty live X replies, sync failure, and failed V2 mine calls gracefully", async () => {
    mockEmptyRepliesAndMineError();
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn<() => Promise<void>>().mockRejectedValue(new Error("Denied")) },
    });
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("button", { name: /Open V2 Same-Day Studio/iu }));
    fireEvent.click(await screen.findByRole("button", { name: /Sync Live Replies from X/iu }));
    expect(await screen.findByTestId("v2-mine-status")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Sync Live Replies from X/iu }));
    expect(await screen.findByText(/Budget cap hit/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Copy V1->V2 Bridge Reply/iu }));
    expect(await screen.findByText(/Clipboard blocked/iu)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Load Sample Replies" }));
    fireEvent.click(screen.getByRole("button", { name: "Mine Gaps & Objections" }));
    expect(await screen.findByText(/Service unavailable/iu)).toBeTruthy();
    vi.unstubAllGlobals();
  });
});
