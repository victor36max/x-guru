import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupStudioFetch } from "../test/studio-test-helpers";
import { buildBreakoutAndSelfQuotePosts } from "../test/studio-visuals-mock";
import { extractUrl, parseJsonBody, renderAppAtRoute, setFieldValue } from "../test/test-helpers";

async function switchTemplate(label: string) {
  fireEvent.click(screen.getByRole("combobox", { name: /Visual Shape Template/iu }));
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(label, "iu") }));
}

function assertTypingRetainsFocus(
  input: HTMLInputElement | HTMLTextAreaElement,
  steps: readonly string[],
) {
  input.focus();
  expect(document.activeElement).toBe(input);
  for (const nextValue of steps) {
    setFieldValue(input, nextValue);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe(nextValue);
  }
}

function setupNumericQaCapture() {
  const { spy } = setupStudioFetch();
  const savedFlags: boolean[] = [];
  const orig = spy.getMockImplementation();
  spy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    if (url.endsWith("/api/studio/visual-assets") && init?.method === "POST") {
      const body = parseJsonBody(init.body);
      savedFlags.push(body["numericQaVerified"] === true);
    }
    return orig ? orig(input, init) : Promise.resolve(new Response("{}"));
  });
  return savedFlags;
}

function setupDeferredSelfQuoteMock() {
  const posts = buildBreakoutAndSelfQuotePosts();
  const base = setupStudioFetch({ initialPosts: posts });
  const orig = base.spy.getMockImplementation();
  let releaseFirst: ((res: Response) => void) | null = null;
  let calls = 0;
  base.spy.mockImplementation((input, init) => {
    const url = extractUrl(input);
    if (url.endsWith("/api/posts/self-quote-due")) {
      calls += 1;
      if (calls === 1) {
        return new Promise<Response>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return Promise.resolve(
        new Response(JSON.stringify({ posts: [posts[3]] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    return orig ? orig(input, init) : Promise.resolve(new Response("{}"));
  });
  return {
    failFirstRequest: () => {
      releaseFirst?.(
        new Response(JSON.stringify({ error: "DB busy" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      );
    },
  };
}

async function exerciseFocusAndRawTextAcrossFormEditors() {
  await switchTemplate("Unfair Ranking Card");
  assertTypingRetainsFocus(screen.getByLabelText<HTMLInputElement>("#1 Label"), [
    "S",
    "Sh",
    "Ship ",
    "Ship fast",
  ]);
  await switchTemplate("Before / After Comparison");
  assertTypingRetainsFocus(screen.getByLabelText<HTMLTextAreaElement>("Before Bullet Points"), [
    "Line one ",
    "Line one \n",
    "Line one \nLine two",
  ]);
  await switchTemplate("Price / Number Breakdown");
  assertTypingRetainsFocus(screen.getByLabelText<HTMLInputElement>("Line Item 1"), [
    "V",
    "VPS ",
    "VPS Hosting",
  ]);
  assertTypingRetainsFocus(screen.getAllByLabelText<HTMLInputElement>("Display")[0]!, [
    "$",
    "$1",
    "$12",
  ]);
  await switchTemplate("Clean Comparison Table");
  assertTypingRetainsFocus(
    screen.getByLabelText<HTMLInputElement>("Columns (pipe-separated, min 2)"),
    ["Tool ", "Tool | ", "Tool | Cost |", "Solo"],
  );
  assertTypingRetainsFocus(screen.getByLabelText<HTMLInputElement>("Row 1 (pipe-separated)"), [
    "SQLite ",
    "SQLite | ",
    "SQLite | $0 | Fast",
  ]);
}

describe("StudioWorkspace 2b — Visual Editor Focus & Raw Input Regressions", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retains input focus across keystrokes and allows spaces, pipes, and newlines", async () => {
    setupStudioFetch();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    expect(await screen.findByTestId("visual-canvas-section")).toBeTruthy();
    await exerciseFocusAndRawTextAcrossFormEditors();
  });
});

function clearTableNumbers() {
  setFieldValue(screen.getByLabelText("Chart Title"), "Calm Writing vs Noise");
  setFieldValue(screen.getByLabelText("Subtitle"), "Compare habits without numbers");
  setFieldValue(screen.getByLabelText("Columns (pipe-separated, min 2)"), "Habit | Old | New");
  setFieldValue(screen.getByLabelText("Row 1 (pipe-separated)"), "Drafts | Stale | Shipped");
  setFieldValue(screen.getByLabelText("Row 2 (pipe-separated)"), "Hooks | One | Many");
  setFieldValue(screen.getByLabelText("Row 3 (pipe-separated)"), "Breakout | Stop | Follow up");
  setFieldValue(screen.getByLabelText("Row 4 (pipe-separated)"), "Links | Main | Reply");
}

describe("StudioWorkspace 2b — Numeric QA Confirmation Regression", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sends numericQaVerified: false until user confirms Ch 16 Numeric QA, then resets on edit", async () => {
    const savedFlags = setupNumericQaCapture();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    expect(await screen.findByTestId("visual-canvas-section")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
    await waitFor(() => {
      expect(savedFlags).toStrictEqual([false]);
    });

    const qaCheckbox = screen.getByRole("checkbox", {
      name: /Verify all \d+ numeric item\(s\) before shipping/iu,
    });
    fireEvent.click(qaCheckbox);
    fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
    await waitFor(() => {
      expect(savedFlags).toStrictEqual([false, true]);
    });

    setFieldValue(screen.getByLabelText("Chart Title"), "Updated Chart After QA");
    expect(qaCheckbox.getAttribute("aria-checked")).toBe("false");
  });

  it("auto-verifies numericQaVerified: true when a chart has zero numeric claims", async () => {
    const savedFlags = setupNumericQaCapture();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    await switchTemplate("Clean Comparison Table");
    clearTableNumbers();

    expect(
      screen.queryByRole("checkbox", {
        name: /Verify all \d+ numeric item\(s\) before shipping/iu,
      }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
    await waitFor(() => {
      expect(savedFlags).toStrictEqual([true]);
    });
  });
});

describe("StudioWorkspace 2b — Live V2 Countdown Tick Regression", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("ticks V2 elapsed-hours countdown live past the 2h audition window", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-12-26T18:00:00.000Z"));
    setupStudioFetch({ initialPosts: buildBreakoutAndSelfQuotePosts(), xApiEnabled: false });
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("button", { name: /Open V2 Same-Day Studio/iu }));
    const countdown = await screen.findByTestId("v2-elapsed-countdown");
    expect(countdown.textContent).toContain("6h 00m since V1");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(countdown.textContent).toContain("6h 01m since V1");
  });
});

describe("StudioWorkspace 2b — Self-Quote Loading & Error/Retry Regression", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders skeleton while loading, error/retry on failure, and candidates after retry", async () => {
    const controller = setupDeferredSelfQuoteMock();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /1-to-5 Multiplier/iu }));
    expect(await screen.findByTestId("self-quote-loading")).toBeTruthy();

    act(() => {
      controller.failFirstRequest();
    });
    expect(await screen.findByTestId("self-quote-error")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("self-quote-candidate-p-selfquote-day5")).toBeTruthy();
  });
});
