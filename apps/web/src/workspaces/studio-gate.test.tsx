import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePost, mockClipboard, setupStudioFetch } from "../test/studio-test-helpers";
import { renderAppAtRoute, setFieldValue } from "../test/test-helpers";

async function runListAndBilingualFlow() {
  setupStudioFetch({ hasByokConfigured: true });
  renderAppAtRoute("/studio");
  fireEvent.click(await screen.findByRole("tab", { name: /List Editor & Bilingual Cleaner/iu }));

  const listField = await screen.findByLabelText<HTMLTextAreaElement>(
    /Single Long-Post List Draft/iu,
  );
  setFieldValue(
    listField,
    "8 SQLite rules I learned the hard way #buildinpublic\n1. Enable WAL mode first.\n2. Keep transactions under 10ms.\n3. Unpopular opinion: you do not need Postgres at 500 users.\n4. Index foreign keys early.\n5. Vacuum weekly.",
  );
  expect(screen.getByTestId("list-rules-score")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Auto-Strip #Hashtags/iu }));
  expect(listField.value).not.toContain("#buildinpublic");

  fireEvent.click(screen.getByRole("button", { name: /Toggle item 1 spicy/iu }));
  setFieldValue(
    screen.getByLabelText(/Deliberate Omission/iu),
    "Left out FTS5 full-text search so readers ask for it in replies",
  );

  setFieldValue(
    screen.getByLabelText(/Rough Note or Bilingual Text/iu),
    "In today's fast-paced world, let's dive into why i spent $12 on coffee #growth 🚀",
  );
  fireEvent.click(screen.getByRole("button", { name: /Sharpen to Plain English/iu }));
  expect(await screen.findByTestId("bilingual-word-diff")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Apply Cleaned Copy to Composer/iu }));
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "spent $12 on coffee",
    );
  });
}

async function completeGateChecksAndShipOffline() {
  fireEvent.click(screen.getByRole("checkbox", { name: /I read this out loud once/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /I verified all/iu }));

  mockClipboard();
  fireEvent.click(screen.getByRole("button", { name: /Ship Now \(Copy \+ x\.com\/intent\)/iu }));
  expect(await screen.findByTestId("gate-offline-publish-pack")).toBeTruthy();
  expect(screen.queryByLabelText(/Someone will send this to/iu)).toBeNull();
  expect(screen.queryByTestId("gate-inline-line1-rewrite")).toBeNull();
  expect(screen.getByRole("link", { name: /Open x\.com\/intent/iu })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Copy Main Post/iu }));
  expect(await screen.findByRole("button", { name: /Main Post Copied/iu })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Copy Reply #1/iu }));
  expect(await screen.findByRole("button", { name: /Reply #1 Copied/iu })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close publish gate" }));
  expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
  expect(screen.queryByRole("button", { name: /^Trash$/iu })).toBeNull();
}

async function runOfflinePublishGateFlow() {
  const { state } = setupStudioFetch({ xApiEnabled: false });
  renderAppAtRoute("/studio");
  const bodyField = await screen.findByLabelText("Main Post Copy");
  setFieldValue(
    bodyField,
    "Excited to announce your SQLite WAL file grew to 12GB from one cursor.\n\nClose idle cursors every 60 seconds and watch disk usage drop 90%.\nhttps://example.com/wal-guide",
  );

  fireEvent.click(screen.getByRole("button", { name: /Open 5-Check Publish Gate/iu }));
  expect(await screen.findByTestId("publish-gate-dialog")).toBeTruthy();
  expect(screen.getByTestId("gate-numeric-qa-box")).toBeTruthy();

  setFieldValue(screen.getByLabelText(/Someone will send this to/iu), "everyone");
  setFieldValue(screen.getByLabelText(/…because/iu), "useful");
  expect(screen.getByText(/vague abstraction/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText(/Someone will send this to/iu), "their backend cofounder");
  setFieldValue(
    screen.getByLabelText(/…because/iu),
    "they fought a 12GB SQLite WAL spike last Tuesday",
  );

  // Starts at 3/5 with stopForLineOne=true and strangerLegible=false -> Line-1 rewrite must unlock it
  fireEvent.click(screen.getByRole("checkbox", { name: /Can I stay for a while/iu }));
  expect(await screen.findByTestId("gate-inline-line1-rewrite")).toBeTruthy();
  setFieldValue(
    screen.getByLabelText("Rewrite Line 1"),
    "Your SQLite WAL hit 12GB because one cursor stayed open for 4 hours.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Apply Line-1 Rewrite/iu }));
  await waitFor(() => {
    expect(screen.queryByTestId("gate-inline-line1-rewrite")).toBeNull();
  });
  await completeGateChecksAndShipOffline();
  expect(state.posts[0]?.numericQaVerified).toBe(true);
}

function makeQueuedPair() {
  const qTime = new Date(Date.now() + 3 * 3_600_000).toISOString();
  return [
    makePost({
      id: "post-q1",
      status: "spaced_queue",
      body: "First queued post at exact slot timestamp.",
      scheduledFor: qTime,
      scratchExpiresAt: null,
    }),
    makePost({
      id: "post-q2",
      status: "spaced_queue",
      body: "Second post sharing exact same slot timestamp showing 63% decay.",
      scheduledFor: qTime,
      scratchExpiresAt: null,
    }),
  ];
}

async function runLivePublishAndQueueFlow() {
  setupStudioFetch({ xApiEnabled: true, initialPosts: makeQueuedPair() });
  renderAppAtRoute("/studio");
  const bodyField = await screen.findByLabelText("Main Post Copy");
  setFieldValue(bodyField, "You ship faster when you keep one local database per laptop.");
  setFieldValue(screen.getByLabelText(/Reply #1 Slot/iu), "Which local DB do you trust most?");

  fireEvent.click(screen.getByRole("button", { name: /Open 5-Check Publish Gate/iu }));
  setFieldValue(
    await screen.findByLabelText(/Someone will send this to/iu),
    "their engineering lead",
  );
  setFieldValue(
    screen.getByLabelText(/…because/iu),
    "they are migrating from cloud staging to local SQLite",
  );
  fireEvent.click(screen.getByRole("checkbox", { name: /I read this out loud once/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Confirm & Publish to X \(2 Calls\)/iu }));

  expect(await screen.findByTestId("gate-live-publish-result")).toBeTruthy();
  expect(screen.getByText(/tw-live-1001/iu)).toBeTruthy();
  expect(screen.getByText(/tw-live-1002/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Close publish gate" }));
  expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
  fireEvent.click(screen.getByRole("tab", { name: /Spacing Queue/iu }));
  expect(await screen.findByTestId("spacing-queue-panel")).toBeTruthy();
  expect(screen.getByText("100% score")).toBeTruthy();
  expect(screen.getByText("63% score")).toBeTruthy();
  mockClipboard();
  fireEvent.click(screen.getAllByRole("button", { name: /^Copy$/iu })[0]!);
  expect(await screen.findByRole("button", { name: /^Copied$/iu })).toBeTruthy();
  for (const btn of screen.getAllByRole("button", { name: /Remove queued post/iu })) {
    fireEvent.click(btn);
  }
  await waitFor(() => {
    expect(screen.getByText(/No gated posts waiting in the spacing queue/iu)).toBeTruthy();
  });
}

async function runQueueResetAndSlotPreviewFlow() {
  const laterTs = new Date(Date.now() + 72 * 3_600_000).toISOString();
  setupStudioFetch({
    xApiEnabled: false,
    initialPosts: [
      makePost({
        id: "post-future-1",
        status: "spaced_queue",
        scheduledFor: laterTs,
        scratchExpiresAt: null,
      }),
      makePost({
        id: "post-future-2",
        status: "spaced_queue",
        scheduledFor: laterTs,
        scratchExpiresAt: null,
      }),
    ],
  });
  renderAppAtRoute("/studio");
  setFieldValue(
    await screen.findByLabelText("Main Post Copy"),
    "You ship 3x faster with one local SQLite file per worktree.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Open 5-Check Publish Gate/iu }));
  expect(await screen.findByText("Slot score: 100%")).toBeTruthy();
  setFieldValue(screen.getByLabelText(/Someone will send this to/iu), "their infra teammate");
  setFieldValue(
    screen.getByLabelText(/…because/iu),
    "they run parallel test worktrees every afternoon",
  );
  fireEvent.click(screen.getByRole("checkbox", { name: /I read this out loud once/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /I verified all/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Add to Spacing Queue/iu }));
  expect(await screen.findByTestId("gate-queued-confirmation")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close publish gate" }));
  expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
}

describe("StudioWorkspace Bookmarkable List, Bilingual Cleaner, 5-Check Gate & Queue", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("strips hashtags, toggles spice cadence, and runs word-level Bilingual Cleaner", async () => {
    await runListAndBilingualFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "spent $12 on coffee",
    );
  });

  it("enforces sendability, 3/5 Line-1 rewrite, Numeric QA, Read-Aloud, and offline x.com/intent", async () => {
    await runOfflinePublishGateFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
  });

  it("publishes main + Reply #1 via X API ON and manages Self-Competition Spacing Queue", async () => {
    await runLivePublishAndQueueFlow();
    expect(screen.getByText(/No gated posts waiting in the spacing queue/iu)).toBeTruthy();
  });

  it("scores the selected slot accurately against later posts and resets Composer on queue", async () => {
    await runQueueResetAndSlotPreviewFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toBe("");
  });
});
