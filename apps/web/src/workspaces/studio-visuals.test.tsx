import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStory, mockClipboard, setupStudioFetch } from "../test/studio-test-helpers";
import { renderAppAtRoute, setFieldValue } from "../test/test-helpers";

async function switchTemplateAndEdit(templateLabel: string) {
  const trigger = screen.getByRole("combobox", { name: /Visual Shape Template/iu });
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(templateLabel, "iu") }));
}

async function editQuadrantAndMetaControls() {
  fireEvent.click(screen.getByRole("combobox", { name: /Watermark Position/iu }));
  fireEvent.click(await screen.findByRole("option", { name: "Top-Left Corner" }));
  setFieldValue(screen.getByLabelText("Chart Title"), "Solo Builder Reality Check");
  setFieldValue(screen.getByLabelText("@handle Corner Watermark"), "@indie_shipper");
  setFieldValue(screen.getByLabelText("Subtitle"), "Real hours vs fake hype");
  setFieldValue(screen.getByLabelText("Humorous Small-Print Disclaimer"), "Zero VC slides harmed.");
  setFieldValue(screen.getByLabelText("X-Axis Left Label"), "Low pain");
  setFieldValue(screen.getByLabelText("X-Axis Right Label"), "High pain");
  setFieldValue(screen.getByLabelText("Y-Axis Top Label"), "High joy");
  setFieldValue(screen.getByLabelText("Y-Axis Bottom Label"), "Low joy");
  setFieldValue(screen.getByLabelText("Pin Label"), "Local SQLite");
  setFieldValue(screen.getByLabelText("X (-100..100)"), "65");
  setFieldValue(screen.getByLabelText("Y (-100..100)"), "75");
  fireEvent.click(screen.getByRole("combobox", { name: /Pin Line Ink/iu }));
  fireEvent.click(await screen.findByRole("option", { name: "Signal Green" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Debatable placement/iu }));
}

async function editRankingAndBeforeAfter() {
  await switchTemplateAndEdit("Unfair Ranking Card");
  setFieldValue(screen.getByLabelText("Metric Column Label"), "Ship Score");
  fireEvent.click(screen.getByRole("button", { name: "Add Rank Row" }));
  setFieldValue(screen.getByLabelText("#1 Label"), "Dark mode before first customer");
  setFieldValue(screen.getAllByLabelText("Value Label")[0]!, "99/100");
  setFieldValue(screen.getAllByLabelText("Score (0-100)")[0]!, "95");
  fireEvent.click(screen.getAllByRole("checkbox", { name: /Debatable/iu })[0]!);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);

  await switchTemplateAndEdit("Before / After Comparison");
  setFieldValue(screen.getByLabelText("Before Date"), "2024");
  setFieldValue(screen.getByLabelText("After Date"), "2026");
  setFieldValue(screen.getByLabelText("Before Headline"), "Cloud Mess");
  setFieldValue(screen.getByLabelText("After Headline"), "Single Binary");
  setFieldValue(screen.getByLabelText("Before Bullet Points"), "5 microservices\n$400/mo");
  setFieldValue(screen.getByLabelText("After Bullet Points"), "1 SQLite file\n$0/mo");
  setFieldValue(screen.getByLabelText("Delta Badge"), "95% simpler");
  setFieldValue(screen.getByLabelText("Bottom Takeaway"), "Own your data locally.");
}

async function editPriceAndTableTemplates() {
  await switchTemplateAndEdit("Price / Number Breakdown");
  setFieldValue(screen.getByLabelText("Total Label"), "Monthly Burn");
  setFieldValue(screen.getByLabelText("Total Value"), "$19/mo");
  fireEvent.click(screen.getByRole("button", { name: "Add Line Item" }));
  setFieldValue(screen.getByLabelText("Line Item 1"), "Domain");
  setFieldValue(screen.getAllByLabelText("Amount")[0]!, "12");
  setFieldValue(screen.getAllByLabelText("Display")[0]!, "$12");
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);

  await switchTemplateAndEdit("Clean Comparison Table");
  setFieldValue(screen.getByLabelText("Columns (pipe-separated, min 2)"), "Tool | Cost | Speed");
  fireEvent.click(screen.getByRole("button", { name: "Add Row" }));
  setFieldValue(screen.getByLabelText("Row 1 (pipe-separated)"), "SQLite | $0 | 1ms");
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
}

async function exerciseAllFiveTemplatesAndSave() {
  fireEvent.click(screen.getByRole("button", { name: /Full Square View/iu }));
  expect(screen.getByTestId("full-square-preview-frame")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /iOS Mobile Feed Frame/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Theme:/iu }));
  fireEvent.click(screen.getByRole("button", { name: "Swap" }));
  await editQuadrantAndMetaControls();

  const pin1 = screen.getByTestId("quadrant-pin-p-1");
  fireEvent.keyDown(pin1, { key: "ArrowRight" });
  fireEvent.keyDown(pin1, { key: "ArrowLeft" });
  fireEvent.keyDown(pin1, { key: "ArrowDown" });
  fireEvent.keyDown(pin1, { key: "ArrowUp", shiftKey: true });
  fireEvent.pointerDown(pin1, { clientX: 40, clientY: 40, pointerId: 1 });
  fireEvent.pointerMove(screen.getByTestId("quadrant-drag-pad"), { clientX: 80, clientY: 60 });
  fireEvent.pointerUp(screen.getByTestId("quadrant-drag-pad"));
  fireEvent.click(screen.getByRole("button", { name: "Add Pin" }));
  expect(screen.getByText(/5 pin\(s\) placed/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Remove Pin" }));
  expect(screen.getByText(/4 pin\(s\) placed/iu)).toBeTruthy();

  await editRankingAndBeforeAfter();
  await editPriceAndTableTemplates();
}

function verifyQaAndCarouselCards() {
  fireEvent.click(screen.getByRole("checkbox", { name: /1\. You get it in 1 second/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /2\. Self-location hook/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /3\. Slightly wrong on purpose/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /4\. 1-to-1 sendable/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /5\. Tuesday-potato repeatable/iu }));
  expect(screen.getByTestId("viral-format-score-badge").textContent).toContain("1 / 5");
  fireEvent.click(screen.getByRole("checkbox", { name: /Video shows real change over time/iu }));
  expect(screen.getByTestId("video-change-over-time-card").textContent).toContain(
    "Warning (Ch 18)",
  );
  setFieldValue(screen.getByLabelText("Start Frame"), "1995");
  setFieldValue(screen.getByLabelText("End Frame"), "2026");
  expect(screen.getByTestId("carousel-qa-badge").textContent).toContain("Missing Slide(s): 2");
  setFieldValue(screen.getByLabelText(/Expected Slides/iu), "3");
  expect(screen.getByTestId("carousel-qa-badge").textContent).toContain("2, 3");
  setFieldValue(screen.getByLabelText(/Expected Slides/iu), "2");
  fireEvent.click(screen.getByRole("button", { name: /Add Current Canvas as Next Slide/iu }));
  expect(screen.getByTestId("carousel-qa-badge").textContent).toContain("Complete (2/2)");
  fireEvent.click(screen.getByRole("button", { name: /Remove Slide 2/iu }));
  expect(screen.getByTestId("carousel-qa-badge").textContent).toContain("Missing Slide(s): 2");
}

describe("StudioWorkspace 2b — Visual Shape Canvas", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("edits 2x2 quadrant pins, switches all 5 chart templates, runs QA cards, and saves to DB", async () => {
    setupStudioFetch();
    mockClipboard();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    expect(await screen.findByTestId("visual-canvas-section")).toBeTruthy();
    expect(screen.getByTestId("ios-mobile-preview-frame")).toBeTruthy();
    await exerciseAllFiveTemplatesAndSave();

    fireEvent.click(screen.getByRole("button", { name: "Copy SVG" }));
    expect(await screen.findByTestId("visual-export-status")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Export 2,000×2,000px PNG/iu }));
    fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
    await waitFor(() => {
      expect(screen.getByTestId("visual-export-status").textContent).toContain(
        "Saved visual asset",
      );
    });
    verifyQaAndCarouselCards();
  }, 30_000);
});

function walkStepsTwoThroughNine() {
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  fireEvent.click(screen.getByRole("button", { name: /Kill Insider Draft/iu }));
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Pick" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  setFieldValue(screen.getByLabelText(/6\. Someone will send this to/iu), "their cofounder");
  setFieldValue(screen.getByLabelText(/…because…/iu), "their WAL file filled disk last week");
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  setFieldValue(
    screen.getByLabelText(/7\. Seeded Playful First Comment/iu),
    "Still cleaning disk )",
  );
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  fireEvent.click(screen.getByRole("button", { name: "Next Step" }));
  setFieldValue(
    screen.getByLabelText(/9\. Repeatable Series Template Frame/iu),
    "Disk bugs that ___ hit",
  );
}

describe("StudioWorkspace 2b — 9-Step Story-to-Series Wizard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("walks the 9-step Story-to-Series wizard and transfers draft to Composer", async () => {
    setupStudioFetch({ stories: [makeStory({ id: "story-9", title: "WAL File Outage" })] });
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Story -> Series \(9-Step\)/iu }));
    expect(await screen.findByTestId("story-series-wizard")).toBeTruthy();
    expect(screen.getByTestId("story-series-progress").textContent).toContain("9 / 9 ready");

    fireEvent.click(screen.getByRole("combobox", { name: /Story Bank Source/iu }));
    fireEvent.click(await screen.findByRole("option", { name: "WAL File Outage" }));
    fireEvent.click(screen.getByRole("button", { name: /Load School Accountant Example/iu }));
    fireEvent.click(screen.getByRole("combobox", { name: /Story Bank Source/iu }));
    fireEvent.click(await screen.findByRole("option", { name: "WAL File Outage" }));
    walkStepsTwoThroughNine();

    fireEvent.click(
      screen.getByRole("button", { name: /Send Story-to-Series Draft to Composer/iu }),
    );
    await waitFor(() => {
      expect(
        screen.getByLabelText<HTMLTextAreaElement>("Main Post Copy").value.length,
      ).toBeGreaterThan(10);
    });
    expect(screen.getByLabelText<HTMLTextAreaElement>(/Reply #1 Slot/iu).value).toBe(
      "Still cleaning disk )",
    );
  }, 10_000);
});

describe("StudioWorkspace 2b — Visual Canvas Validation & Step Navigation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("surfaces chart spec validation issues when title is cleared and jumps between pipeline steps", async () => {
    setupStudioFetch();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    expect(await screen.findByTestId("visual-canvas-section")).toBeTruthy();
    setFieldValue(screen.getByLabelText("Chart Title"), "");
    expect(screen.getByText(/Fix Errors/iu)).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Story -> Series \(9-Step\)/iu }));
    expect(await screen.findByTestId("story-series-wizard")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /3\. Turn Chair/iu }));
    setFieldValue(screen.getByLabelText(/3\. Turn the Chair/iu), "You can spot this bug in 5s.");
    fireEvent.click(screen.getByRole("button", { name: /5\. Tight Draft/iu }));
    setFieldValue(screen.getByLabelText(/5\. Tight Draft/iu), "Keep one WAL file per laptop.");
    fireEvent.click(screen.getByRole("button", { name: /^8\./iu }));
    setFieldValue(screen.getByLabelText(/8\./iu), "Add benchmark table in V2.");
    fireEvent.click(screen.getByRole("button", { name: /^2\./iu }));
    setFieldValue(screen.getByLabelText(/2\. Boring Insider/iu), "Excited to announce my launch");
    fireEvent.click(screen.getByRole("button", { name: /^4\./iu }));
    setFieldValue(screen.getByLabelText(/Hook Line #1/iu), "We bought 41 whiteboards.");
  });
});

function mockSaveAssetFailure() {
  const base = setupStudioFetch();
  const orig = base.spy.getMockImplementation();
  base.spy.mockImplementation((input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith("/api/studio/visual-assets") && init?.method === "POST") {
      return Promise.resolve(
        new Response(JSON.stringify({ error: "Disk full" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }
    return orig ? orig(input, init) : Promise.resolve(new Response("{}"));
  });
}

describe("StudioWorkspace 2b — Visual Canvas Export & Pin Selection", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("switches active quadrant pin, ignores non-arrow keys, and shows export/save errors", async () => {
    mockSaveAssetFailure();
    renderAppAtRoute("/studio");

    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    const pin2 = await screen.findByTestId("quadrant-pin-p-2");
    fireEvent.click(pin2);
    fireEvent.keyDown(pin2, { key: "Enter" });
    fireEvent.keyDown(pin2, { key: "ArrowDown", shiftKey: true });
    fireEvent.keyDown(pin2, { key: "ArrowLeft", shiftKey: true });
    expect(screen.getByLabelText<HTMLInputElement>("Pin Label").value.length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
    expect(await screen.findByRole("alert")).toBeTruthy();

    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn<() => Promise<void>>().mockRejectedValue(new Error("Denied")) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy SVG" }));
    expect(await screen.findByText(/Clipboard write blocked/iu)).toBeTruthy();
    vi.unstubAllGlobals();
  });
});
