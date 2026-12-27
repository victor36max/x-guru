import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupStudioFetch } from "../../../test/studio-test-helpers";
import { renderAppAtRoute, setFieldValue } from "../../../test/test-helpers";

async function selectOption(namePattern: RegExp, optionPattern: RegExp) {
  fireEvent.click(screen.getByRole("combobox", { name: namePattern }));
  fireEvent.click(await screen.findByRole("option", { name: optionPattern }));
}

async function editRuleSlideControls() {
  setFieldValue(screen.getByLabelText("Top Hairline Eyebrow"), "X-GURU / DEC 2026");
  setFieldValue(screen.getByLabelText("Accented Italic Phrase"), "before opening replies");
  setFieldValue(screen.getByLabelText("Slide #"), "3");
  setFieldValue(screen.getByLabelText("Of Total"), "6");
  setFieldValue(screen.getByLabelText("Rule Numeral"), "03");
  setFieldValue(screen.getByLabelText("Problem Quote (Italic)"), '"Still stuck at 90 views"');
  setFieldValue(screen.getByLabelText("Visual Caption"), "Algorithm score weight");
  setFieldValue(
    screen.getByLabelText("The Mistake (Left Column)"),
    "Spending 45 minutes on cold stranger replies.",
  );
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
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
  await selectOption(/Schematic Visual Block/iu, /Left vs Right Comparison/iu);
  await selectOption(/Schematic Visual Block/iu, /Horizontal Process Flow/iu);
  await selectOption(/Schematic Visual Block/iu, /Editorial Stat Callout/iu);
  await selectOption(/Schematic Visual Block/iu, /Horizontal Signal Bars/iu);
}

async function editCoverSlideAndSave() {
  await selectOption(/Carousel Aspect Ratio/iu, /4:5 Portrait Carousel/iu);
  expect(screen.getByText(/Live Preview \(1600×2000px\)/iu)).toBeTruthy();
  expect(screen.getByRole("button", { name: /Export 1,600×2,000px PNG/iu })).toBeTruthy();

  await selectOption(/Slide Variant/iu, /Cover Slide/iu);
  expect(screen.getByTestId("field-guide-cover-fields")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Edition Tag (Top Right)"), "JAN 2027 EDITION");
  setFieldValue(screen.getByLabelText("TOC Column Heading"), "INSIDE THIS GUIDE");
  setFieldValue(
    screen.getByLabelText("Summary Paragraphs (one per line)"),
    "Paragraph one.\nParagraph two.",
  );
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Add Pipeline Step" }));
  setFieldValue(screen.getByLabelText("Pipeline Step 1"), "Ship Original");
  setFieldValue(screen.getAllByLabelText("Detail")[0]!, "5-Check Gate");
  fireEvent.click(screen.getByRole("button", { name: "Add TOC Entry" }));
  setFieldValue(screen.getAllByLabelText("No.")[0]!, "01");
  setFieldValue(screen.getByLabelText("TOC Entry 1"), "Posts before replies");

  fireEvent.click(screen.getByRole("button", { name: "Save to Studio DB" }));
  await waitFor(() => {
    expect(screen.getByTestId("visual-export-status").textContent).toContain("Saved visual asset");
  });
}

describe("StudioWorkspace — Field Guide Slide Editor & Ask Agent", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("edits Rule & Cover variants, switches 4:5 portrait aspect, and saves to DB", async () => {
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
