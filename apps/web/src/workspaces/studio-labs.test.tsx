import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeIntroVersion,
  makePost,
  mockClipboard,
  setupStudioFetch,
} from "../test/studio-test-helpers";
import { renderAppAtRoute, renderWithQuery, setFieldValue } from "../test/test-helpers";
import { StudioIntroSection } from "./studio/studio-intro-section";

function assertFoldPreviewToggle() {
  const iosBtn = screen.getByRole("button", { name: /iOS \(125ch\)/iu });
  const androidBtn = screen.getByRole("button", { name: /Android \(110ch\)/iu });
  expect(iosBtn.getAttribute("aria-pressed")).toBe("true");
  expect(androidBtn.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(androidBtn);
  expect(androidBtn.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByTestId("mobile-fold-preview").textContent).toContain("ANDROID");
  expect(screen.getByTestId("hook-quality-checks")).toBeTruthy();
  expect(screen.getByTestId("unimpressed-person-prompt")).toBeTruthy();
}

async function runFiveHookLabFlow() {
  setupStudioFetch();
  renderAppAtRoute("/studio");
  setFieldValue(
    await screen.findByLabelText("Main Post Copy"),
    "Just hit 10k followers! So grateful and humbled.\n\nHere is a quick update about our coffee routine today.",
  );
  fireEvent.click(screen.getByRole("tab", { name: /5-Hook Lab & 40 Starters/iu }));
  expect(await screen.findByTestId("five-hook-drawer")).toBeTruthy();

  setFieldValue(screen.getByLabelText("Blank #1"), "4");
  fireEvent.click(screen.getByRole("button", { name: /Insert into Hook Slot/iu }));
  expect(screen.getByLabelText<HTMLInputElement>("Hook Candidate 1").value).toContain("4");
  expect(screen.getAllByRole("button", { name: /Use as Line 1/iu })[0]!).toHaveProperty(
    "disabled",
    true,
  );
  setFieldValue(screen.getByLabelText("Hook Candidate 2"), "Stop scrolling and read this thread.");
  setFieldValue(screen.getByLabelText("Hook Candidate 3"), "Why the caffeine curve bends focus.");
  setFieldValue(
    screen.getByLabelText("Hook Candidate 4"),
    "Your $12 latte costs less than the 2 hours you lose to bad sleep.",
  );
  setFieldValue(
    screen.getByLabelText("Hook Candidate 5"),
    "You spend 45 minutes picking a coffee shop and 0 minutes auditing sleep.",
  );
  assertFoldPreviewToggle();
  fireEvent.click(screen.getByRole("button", { name: /Save Hooks/iu }));
  expect(await screen.findByTestId("hook-count-badge")).toBeTruthy();
  fireEvent.click(screen.getAllByRole("button", { name: /Use as Line 1/iu })[3]!);
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "$12 latte",
    );
  });
}

async function runStartersLauncherFlow() {
  setupStudioFetch({ initialPosts: [makePost({ starterId: "life-01" })] });
  renderAppAtRoute("/studio");
  fireEvent.click(await screen.findByRole("tab", { name: /5-Hook Lab & 40 Starters/iu }));

  expect(await screen.findByTestId("starters-progress-badge")).toBeTruthy();
  expect(screen.getByTestId("starters-progress-badge").textContent).toContain("1 / 40 tested");

  const workCatBtn = screen.getByRole("button", { name: "From your work" });
  expect(workCatBtn.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(workCatBtn);
  expect(workCatBtn.getAttribute("aria-pressed")).toBe("true");
  const badStarterBtn = screen.getByRole("button", { name: /How to spot a bad/iu });
  fireEvent.click(badStarterBtn);
  expect(badStarterBtn.getAttribute("aria-pressed")).toBe("true");
  setFieldValue(screen.getByLabelText("Starter Blank #1"), "database migration");
  fireEvent.click(screen.getByRole("button", { name: "Attach Story" }));
  fireEvent.click(screen.getByRole("button", { name: "Attached" }));
  fireEvent.click(screen.getByRole("button", { name: "Attach Story" }));
  fireEvent.click(screen.getByRole("button", { name: /Send Starter to Composer/iu }));

  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "12GB WAL file",
    );
  });
}

async function runIntroStudioAndHistoryFlow() {
  setupStudioFetch({ initialIntros: [makeIntroVersion()] });
  renderAppAtRoute("/studio");
  fireEvent.click(await screen.findByRole("tab", { name: /4-Line Intro \(10:00\)/iu }));
  expect(await screen.findByTestId("intro-studio-card")).toBeTruthy();

  setFieldValue(screen.getByLabelText(/Line 1/iu), "I'm 31");
  setFieldValue(screen.getByLabelText(/Line 2/iu), "Systems engineer");
  setFieldValue(
    screen.getByLabelText(/Line 3/iu),
    "Rebuilding a local database at 4 am because cloud billing annoyed me",
  );
  setFieldValue(
    screen.getByLabelText(/Line 4/iu),
    "Looking for engineers who ship single-binary desktop apps",
  );

  fireEvent.click(screen.getByRole("button", { name: "Save Version" }));
  expect(await screen.findByText(/Saved intro v2/iu)).toBeTruthy();

  mockClipboard();
  fireEvent.click(screen.getByRole("button", { name: /Copy 4 Lines/iu }));
  expect(await screen.findByText(/Copied 4-line intro/iu)).toBeTruthy();

  fireEvent.click(screen.getAllByRole("button", { name: /Pin/iu })[0]!);
  expect(await screen.findByText("Pinned")).toBeTruthy();

  fireEvent.click(screen.getAllByRole("button", { name: "Log Metrics" })[0]!);
  setFieldValue(screen.getByLabelText("Views"), "2400");
  fireEvent.click(screen.getByRole("button", { name: "Save Run Metrics" }));
  await waitFor(() => {
    expect(screen.getByText(/Views: 2400/iu)).toBeTruthy();
  });

  fireEvent.click(screen.getByRole("button", { name: /Ship in Composer/iu }));
  await waitFor(() => {
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain("I'm 31");
  });
}

function runIntroLockCycle() {
  vi.useFakeTimers();
  setupStudioFetch();
  renderWithQuery(
    <StudioIntroSection
      initialLockSeconds={2}
      onSendIntroToComposer={vi.fn<(body: string) => void>()}
      versions={[]}
    />,
  );
  const line1Input = screen.getByLabelText<HTMLInputElement>(/Line 1/iu);
  setFieldValue(line1Input, "I'm 31");
  act(() => {
    vi.advanceTimersByTime(2500);
  });
  expect(screen.getByTestId("intro-locked-banner")).toBeTruthy();
  expect(line1Input.disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Start New 10:00 Run/iu }));
  expect(screen.queryByTestId("intro-locked-banner")).toBeNull();
  expect(line1Input.disabled).toBe(false);
  return line1Input;
}

describe("StudioWorkspace 5-Hook Lab, 40 Starters, and 4-Line Intro Studio", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("runs the forced 5-hook drawer, archetypes, fold preview, and quality checks", async () => {
    await runFiveHookLabFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "$12 latte",
    );
  });

  it("launches a Story-Bank-connected starter from the 40-Starter Mad-Libs catalog", async () => {
    await runStartersLauncherFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain("3:14 am");
  });

  it("validates 4-line intro slots, saves versions, pins, and logs run variance metrics", async () => {
    await runIntroStudioAndHistoryFlow();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value).toContain(
      "Systems engineer",
    );
  });

  it("auto-starts countdown on first input, hard-locks at 00:00, and clears inputs on new run", () => {
    const line1Input = runIntroLockCycle();
    expect(line1Input.value).toBe("");
  });
});
