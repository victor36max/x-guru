import type { FieldGuideSlideChartSpec } from "@x-guru/charts";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupStudioFetch } from "../../../test/studio-test-helpers";
import { renderAppAtRoute, setFieldValue } from "../../../test/test-helpers";
import { FieldGuideCoverFields } from "./visual-field-guide-cover-fields";
import { defaultFieldGuideSlideSpec } from "./visual-field-guide-defaults";
import { FieldGuideRuleFields } from "./visual-field-guide-rule-fields";

function readFieldValue(element: HTMLElement): string {
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    return element.value;
  }
  throw new Error("Expected input or textarea element");
}

function readPreviewSvg(): string {
  const img = screen.getByTestId("visual-canvas-svg-preview");
  return decodeURIComponent(img.getAttribute("src") ?? "");
}

async function selectOption(namePattern: RegExp, optionPattern: RegExp) {
  fireEvent.click(screen.getByRole("combobox", { name: namePattern }));
  fireEvent.click(await screen.findByRole("option", { name: optionPattern }));
}

async function editAllFourSchematicVisualBlocks() {
  expect(screen.getByTestId("fg-visual-editor-bars")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Bar 1 Label"), "Custom Signal Bar");
  setFieldValue(screen.getByLabelText("Bar 1 Value"), "92%");
  setFieldValue(screen.getByLabelText("Bar 1 Score"), "92");
  fireEvent.click(screen.getAllByRole("checkbox", { name: "Accent" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Remove Bar 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Signal Bar" }));

  await selectOption(/Schematic Visual Block/iu, /Left vs Right Comparison/iu);
  expect(screen.getByTestId("fg-visual-editor-comparison")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Left Card Label"), "BEFORE RULE");
  setFieldValue(screen.getByLabelText("Left Card Value"), "12 views");
  setFieldValue(screen.getByLabelText("Left Card Subtext"), "Zero replies");
  setFieldValue(screen.getByLabelText("Right Card Label"), "AFTER RULE");
  setFieldValue(screen.getByLabelText("Right Card Value"), "420 views");
  setFieldValue(screen.getByLabelText("Right Card Subtext"), "Mutual boost");
  expect(readPreviewSvg()).toContain("420 views");

  await selectOption(/Schematic Visual Block/iu, /Horizontal Process Flow/iu);
  expect(screen.getByTestId("fg-visual-editor-flow")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Flow Step 1"), "Draft First");
  setFieldValue(screen.getByLabelText("Flow Step 1 Subtext"), "Offline hooks");
  fireEvent.click(screen.getAllByRole("checkbox", { name: "Accent" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Add Flow Node" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove Flow Step 4" }));
  expect(readPreviewSvg()).toContain("Draft First");

  await selectOption(/Schematic Visual Block/iu, /Editorial Stat Callout/iu);
  expect(screen.getByTestId("fg-visual-editor-callout")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Callout Badge"), "AUDITION WINDOW");
  setFieldValue(screen.getByLabelText("Callout Stat"), "3.8x");
  setFieldValue(screen.getByLabelText("Callout Caption"), "Lift when Line 1 ships before replies");
  expect(readPreviewSvg()).toContain("3.8x");

  await selectOption(/Schematic Visual Block/iu, /Horizontal Signal Bars/iu);
}

async function editRuleSlideControls() {
  setFieldValue(screen.getByLabelText("Top Hairline Eyebrow"), "X-GURU / DEC 2026");
  setFieldValue(screen.getByLabelText("Accented Italic Phrase"), "before opening replies");
  setFieldValue(screen.getByLabelText("Slide #"), "3");
  setFieldValue(screen.getByLabelText("Of Total"), "6");
  setFieldValue(screen.getByLabelText("Rule Numeral"), "03");
  setFieldValue(screen.getByLabelText("Problem Quote (Italic)"), '"Still stuck at 90 views"');
  setFieldValue(screen.getByLabelText("Visual Caption"), "Algorithm score weight");
  const mistakeField = screen.getByLabelText("The Mistake (Left Column)");
  expect(mistakeField.dataset["slot"]).toBe("textarea");
  setFieldValue(mistakeField, "Spending 45 minutes on cold stranger replies.");
  setFieldValue(
    screen.getByLabelText("Real-Account Proof Note (Optional)"),
    "Measured across 30-post batch.",
  );
  setFieldValue(
    screen.getByLabelText("THE FIX — Bold Thesis"),
    "Ship Line 1 before opening notifications.",
  );
  setFieldValue(screen.getByLabelText("Fix Step 1 Title"), "Write 5 hooks");
  setFieldValue(screen.getByLabelText("Fix Step 1 Detail"), "Pick #4 or #5");
  fireEvent.click(screen.getByRole("button", { name: "Add Data Row" }));
  setFieldValue(screen.getByLabelText("Data Row 1 Label"), "Mutual weight");
  setFieldValue(screen.getAllByLabelText("Value")[0]!, "20 pts (4x)");
  fireEvent.click(screen.getByRole("button", { name: "Remove Data Row 1" }));
  await editAllFourSchematicVisualBlocks();
}

async function editCoverSlideAndSave() {
  await selectOption(/Carousel Aspect Ratio/iu, /4:5 Portrait Carousel/iu);
  expect(screen.getByText(/Live Preview \(1600×2000px\)/iu)).toBeTruthy();
  expect(screen.getByRole("button", { name: /Export 1,600×2,000px PNG/iu })).toBeTruthy();

  await selectOption(/Slide Variant/iu, /Cover Slide/iu);
  expect(screen.getByTestId("field-guide-cover-fields")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Edition Tag (Top Right)"), "JAN 2027 EDITION");
  setFieldValue(screen.getByLabelText("TOC Column Heading"), "INSIDE THIS GUIDE");

  const summaryField = screen.getByLabelText("Summary Paragraphs (one per line)");
  expect(summaryField.dataset["slot"]).toBe("textarea");
  setFieldValue(summaryField, "Paragraph one ");
  expect(readFieldValue(summaryField)).toBe("Paragraph one ");
  setFieldValue(summaryField, "Paragraph one\n");
  expect(readFieldValue(summaryField)).toBe("Paragraph one\n");
  setFieldValue(summaryField, "Paragraph one.\nParagraph two.");
  expect(readFieldValue(summaryField)).toBe("Paragraph one.\nParagraph two.");

  fireEvent.click(screen.getByRole("button", { name: "Remove Pipeline Step 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Pipeline Step" }));
  setFieldValue(screen.getByLabelText("Pipeline Step 1"), "Ship Original");
  setFieldValue(screen.getAllByLabelText("Detail")[0]!, "5-Check Gate");
  fireEvent.click(screen.getByRole("button", { name: "Add TOC Entry" }));
  setFieldValue(screen.getAllByLabelText("No.")[0]!, "01");
  setFieldValue(screen.getByLabelText("TOC Entry 1"), "Posts before replies");
  fireEvent.click(screen.getByRole("button", { name: "Remove TOC Entry 1" }));

  fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
  await waitFor(() => {
    expect(screen.getByTestId("visual-export-status").textContent).toContain("Saved visual asset");
  });
}

const MINIMAL_HYDRATED_RULE: FieldGuideSlideChartSpec = {
  kind: "field_guide_slide",
  variant: "rule",
  aspectRatio: "4:5",
  eyebrow: "AGENT / GUIDE",
  title: "Hydrated Minimal Rule",
  watermarkHandle: "@demo",
  slideNumber: 4,
  totalSlides: 6,
  ruleNumber: undefined,
  visual: undefined,
  fixSteps: undefined,
};

function assertRuleEmptyAndAddStates() {
  const onChange = vi.fn<(next: FieldGuideSlideChartSpec) => void>();
  const { rerender } = render(
    <FieldGuideRuleFields onChange={onChange} spec={MINIMAL_HYDRATED_RULE} />,
  );
  expect(readFieldValue(screen.getByLabelText("Rule Numeral"))).toBe("04");
  expect(screen.getByTestId("fg-visual-block-empty")).toBeTruthy();
  expect(screen.getByTestId("fg-fix-steps-empty")).toBeTruthy();

  fireEvent.click(screen.getByTestId("fg-add-visual-btn"));
  expect(onChange.mock.lastCall?.[0]?.visual?.kind).toBe("bars");

  fireEvent.click(screen.getByTestId("fg-add-fix-step-btn"));
  expect(onChange.mock.lastCall?.[0]?.fixSteps).toStrictEqual([
    { title: "Step 1", detail: "Concrete action" },
  ]);

  const withOneFix: FieldGuideSlideChartSpec = {
    ...MINIMAL_HYDRATED_RULE,
    visual: { kind: "bars", bars: [{ label: "Signal", valueLabel: "90%", score: 90 }] },
    fixSteps: [{ title: "First step", detail: "Do X" }],
  };
  rerender(<FieldGuideRuleFields onChange={onChange} spec={withOneFix} />);
  expect(screen.queryByTestId("fg-fix-steps-empty")).toBeNull();
  expect(screen.getByTestId("fg-add-fix-step-btn").hasAttribute("disabled")).toBe(false);

  fireEvent.click(screen.getByTestId("fg-add-fix-step-btn"));
  expect(onChange.mock.lastCall?.[0]?.fixSteps).toStrictEqual([
    { title: "First step", detail: "Do X" },
    { title: "Step 2", detail: "Concrete action" },
  ]);

  fireEvent.click(screen.getByRole("button", { name: "Remove Fix Step 1" }));
  expect(onChange.mock.lastCall?.[0]?.fixSteps).toStrictEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Remove Visual Block" }));
  return onChange.mock.lastCall?.[0]?.visual;
}

describe("StudioWorkspace — Field Guide Slide Editor & Ask Agent", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("edits Rule & Cover variants, schematic visual blocks, spaces/newlines, and saves to DB", async () => {
    setupStudioFetch();
    renderAppAtRoute("/studio");
    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    await selectOption(/Visual Shape Template/iu, /Field Guide Slide/iu);
    expect(await screen.findByTestId("field-guide-slide-editor")).toBeTruthy();
    expect(screen.getByText(/Palette: Warm Editorial Paper/iu)).toBeTruthy();
    await editRuleSlideControls();
    await editCoverSlideAndSave();
  }, 30_000);

  it("opens Ask Agent drawer with Field Guide slide prompt", async () => {
    setupStudioFetch();
    renderAppAtRoute("/studio");
    fireEvent.click(await screen.findByRole("tab", { name: /Visual Canvas \(2000px\)/iu }));
    await selectOption(/Visual Shape Template/iu, /Field Guide Slide/iu);
    fireEvent.click(await screen.findByTestId("field-guide-ask-agent-btn"));
    expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  }, 15_000);
});

describe("FieldGuide field components — raw input & empty-state alignment", () => {
  it("syncs Cover Summary textarea on external spec updates without stripping spaces or newlines", () => {
    const initial: FieldGuideSlideChartSpec = {
      ...defaultFieldGuideSlideSpec("@demo"),
      variant: "cover",
      summaryParagraphs: ["Alpha line"],
    };
    const onChange = vi.fn<(next: FieldGuideSlideChartSpec) => void>();
    const { rerender } = render(<FieldGuideCoverFields onChange={onChange} spec={initial} />);
    const textarea = screen.getByLabelText("Summary Paragraphs (one per line)");
    setFieldValue(textarea, "Alpha line \n");
    expect(readFieldValue(textarea)).toBe("Alpha line \n");
    rerender(
      <FieldGuideCoverFields
        onChange={onChange}
        spec={{ ...initial, summaryParagraphs: ["External one", "External two"] }}
      />,
    );
    expect(readFieldValue(textarea)).toBe("External one\nExternal two");
  });

  it("aligns Rule editor empty states and slide-derived ruleNumber with the live SVG", () => {
    expect(assertRuleEmptyAndAddStates()).toBeUndefined();
  });
});
