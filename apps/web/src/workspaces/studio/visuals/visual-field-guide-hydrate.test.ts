import { describe, expect, it } from "vitest";
import type { VisualAssetDto } from "../../../lib";
import { buildInitialVisualSpecBank } from "./visual-canvas-defaults";
import { hydrateChartSpecFromVisualAsset } from "./visual-canvas-hydrate";

function makeFieldGuideAsset(overrides: Partial<VisualAssetDto>): VisualAssetDto {
  return {
    id: "va-fg-1",
    postId: null,
    templateType: "field_guide_slide",
    title: "Clean Agent Slide",
    specJson: { items: [], theme: "porcelain_white" },
    watermarkHandle: "@saved",
    disclaimerText: "Lived receipts.",
    widthPx: 1600,
    heightPx: 2000,
    renderedPngPath: null,
    carouselSlideOrder: 3,
    numericQaVerified: true,
    createdAt: "2026-12-26T00:00:00.000Z",
    updatedAt: "2026-12-26T00:00:00.000Z",
    ...overrides,
  };
}

const MINIMAL_META_ASSET = makeFieldGuideAsset({
  specJson: {
    theme: "porcelain_white",
    items: [
      {
        rowKind: "meta",
        variant: "rule",
        aspectRatio: "4:5",
        eyebrow: "AGENT / GUIDE",
        accentPhrase: null,
        editionTag: null,
        problemQuote: null,
        proofNote: null,
        visualKind: null,
        slideNumber: 3,
        totalSlides: 5,
      },
    ],
  },
});

describe("hydrateFieldGuideSlide optional field fidelity", () => {
  it("preserves omitted or null optional fields as undefined when meta is present", () => {
    const bank = buildInitialVisualSpecBank("@builder");
    expect(hydrateChartSpecFromVisualAsset(MINIMAL_META_ASSET, bank)).toMatchObject({
      kind: "field_guide_slide",
      variant: "rule",
      aspectRatio: "4:5",
      eyebrow: "AGENT / GUIDE",
      subtitle: undefined,
      accentPhrase: undefined,
      editionTag: undefined,
      problemQuote: undefined,
      proofNote: undefined,
      visual: undefined,
      dataRows: undefined,
      fixSteps: undefined,
    });
  });

  it("preserves empty disclaimerText as empty string when meta is present", () => {
    const bank = buildInitialVisualSpecBank("@builder");
    const noDisclaimer = makeFieldGuideAsset({
      ...MINIMAL_META_ASSET,
      disclaimerText: "",
    });
    expect(hydrateChartSpecFromVisualAsset(noDisclaimer, bank)).toMatchObject({
      kind: "field_guide_slide",
      disclaimer: "",
    });
  });

  it("falls back to demo defaults only when meta row is absent", () => {
    const bank = buildInitialVisualSpecBank("@builder");
    const legacy = makeFieldGuideAsset({
      disclaimerText: "",
      specJson: { theme: "porcelain_white", items: [] },
    });
    expect(hydrateChartSpecFromVisualAsset(legacy, bank)).toMatchObject({
      kind: "field_guide_slide",
      disclaimer: bank.field_guide_slide.disclaimer,
      proofNote: bank.field_guide_slide.proofNote,
      accentPhrase: bank.field_guide_slide.accentPhrase,
      visual: bank.field_guide_slide.visual,
    });
  });
});
