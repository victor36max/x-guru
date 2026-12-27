import type { FieldGuideSlideChartSpec, FieldGuideVisualBlock } from "../types.js";

export type FlatVisualSpecItem = Record<string, string | number | boolean | null>;

function pushVisualItems(
  visual: FieldGuideVisualBlock | undefined,
  items: FlatVisualSpecItem[],
): void {
  if (visual === undefined) {
    return;
  }
  for (const bar of visual.bars ?? []) {
    items.push({
      rowKind: "visual_bar",
      label: bar.label,
      valueLabel: bar.valueLabel,
      score: bar.score,
      accent: bar.accent === true,
    });
  }
  if (visual.comparison !== undefined) {
    items.push({
      rowKind: "visual_comparison",
      leftLabel: visual.comparison.leftLabel,
      leftValue: visual.comparison.leftValue,
      leftSub: visual.comparison.leftSub ?? null,
      rightLabel: visual.comparison.rightLabel,
      rightValue: visual.comparison.rightValue,
      rightSub: visual.comparison.rightSub ?? null,
    });
  }
  for (const node of visual.flow ?? []) {
    items.push({
      rowKind: "visual_flow",
      label: node.label,
      sub: node.sub ?? null,
      accent: node.accent === true,
    });
  }
  if (visual.callout !== undefined) {
    items.push({
      rowKind: "visual_callout",
      badge: visual.callout.badge ?? null,
      stat: visual.callout.stat,
      caption: visual.callout.caption,
    });
  }
}

function buildFieldGuideMetaItem(spec: FieldGuideSlideChartSpec): FlatVisualSpecItem {
  return {
    rowKind: "meta",
    variant: spec.variant,
    aspectRatio: spec.aspectRatio ?? "1:1",
    eyebrow: spec.eyebrow,
    accentPhrase: spec.accentPhrase ?? null,
    slideNumber: spec.slideNumber,
    totalSlides: spec.totalSlides,
    editionTag: spec.editionTag ?? null,
    tocHeading: spec.tocHeading ?? null,
    ruleNumber: spec.ruleNumber ?? null,
    problemQuote: spec.problemQuote ?? null,
    mistakeHeading: spec.mistakeHeading ?? null,
    mistakeBody: spec.mistakeBody ?? null,
    dataHeading: spec.dataHeading ?? null,
    proofNote: spec.proofNote ?? null,
    fixLabel: spec.fixLabel ?? null,
    fixThesis: spec.fixThesis ?? null,
    visualKind: spec.visual?.kind ?? null,
    visualCaption: spec.visual?.caption ?? null,
  };
}

export function serializeFieldGuideVisualItems(
  spec: FieldGuideSlideChartSpec,
): FlatVisualSpecItem[] {
  const items: FlatVisualSpecItem[] = [buildFieldGuideMetaItem(spec)];
  for (const step of spec.pipelineSteps ?? []) {
    items.push({
      rowKind: "pipeline",
      label: step.label,
      detail: step.detail ?? null,
      highlight: step.highlight === true,
    });
  }
  for (const text of spec.summaryParagraphs ?? []) {
    items.push({ rowKind: "summary", text });
  }
  for (const toc of spec.tocItems ?? []) {
    items.push({ rowKind: "toc", number: toc.number, label: toc.label });
  }
  for (const row of spec.dataRows ?? []) {
    items.push({
      rowKind: "data",
      label: row.label,
      value: row.value,
      highlight: row.highlight === true,
    });
  }
  for (const step of spec.fixSteps ?? []) {
    items.push({ rowKind: "fix", title: step.title, detail: step.detail });
  }
  pushVisualItems(spec.visual, items);
  return items;
}
