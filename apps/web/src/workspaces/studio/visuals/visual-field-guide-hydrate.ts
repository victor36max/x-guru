import type {
  ChartSpec,
  FieldGuideAspectRatio,
  FieldGuideDataRow,
  FieldGuideFixStep,
  FieldGuidePipelineStep,
  FieldGuideSlideChartSpec,
  FieldGuideTocItem,
  FieldGuideVariant,
  FieldGuideVisualBar,
  FieldGuideVisualBlock,
  FieldGuideVisualCallout,
  FieldGuideVisualComparison,
  FieldGuideVisualFlowNode,
  FieldGuideVisualKind,
} from "@x-guru/charts";
import type { VisualAssetDto } from "../../../lib";

type SpecItem = Readonly<Record<string, string | number | boolean | null>>;

function readStr(item: SpecItem | undefined, key: string): string | undefined {
  if (item === undefined) return undefined;
  const value = item[key];
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed.length > 0 ? trimmed : undefined;
}

function readNum(item: SpecItem | undefined, key: string): number | undefined {
  if (item === undefined) return undefined;
  const value = item[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function parseVariant(raw: string | undefined): FieldGuideVariant | undefined {
  return raw === "cover" || raw === "rule" ? raw : undefined;
}

function parseAspect(raw: string | undefined): FieldGuideAspectRatio | undefined {
  return raw === "1:1" || raw === "4:5" ? raw : undefined;
}

function parseVisualKind(raw: string | undefined): FieldGuideVisualKind | undefined {
  return raw === "bars" || raw === "comparison" || raw === "flow" || raw === "callout"
    ? raw
    : undefined;
}

function parseComparisonItem(item: SpecItem): FieldGuideVisualComparison | undefined {
  const leftLabel = readStr(item, "leftLabel");
  const leftValue = readStr(item, "leftValue");
  const rightLabel = readStr(item, "rightLabel");
  const rightValue = readStr(item, "rightValue");
  if (
    leftLabel === undefined ||
    leftValue === undefined ||
    rightLabel === undefined ||
    rightValue === undefined
  ) {
    return undefined;
  }
  return {
    leftLabel,
    leftValue,
    leftSub: readStr(item, "leftSub"),
    rightLabel,
    rightValue,
    rightSub: readStr(item, "rightSub"),
  };
}

function hydrateVisualBlock(
  meta: SpecItem | undefined,
  items: readonly SpecItem[],
  fallback: FieldGuideVisualBlock | undefined,
): FieldGuideVisualBlock | undefined {
  if (meta === undefined) return fallback;
  const kind = parseVisualKind(readStr(meta, "visualKind"));
  if (kind === undefined) return undefined;
  const bars: FieldGuideVisualBar[] = [];
  const flow: FieldGuideVisualFlowNode[] = [];
  let comparison: FieldGuideVisualComparison | undefined;
  let callout: FieldGuideVisualCallout | undefined;

  for (const item of items) {
    const rk = readStr(item, "rowKind");
    if (rk === "visual_bar") {
      const label = readStr(item, "label");
      const valueLabel = readStr(item, "valueLabel");
      const score = readNum(item, "score");
      if (label !== undefined && valueLabel !== undefined && score !== undefined) {
        bars.push({ label, valueLabel, score, accent: item["accent"] === true });
      }
    } else if (rk === "visual_comparison") {
      comparison = parseComparisonItem(item) ?? comparison;
    } else if (rk === "visual_flow") {
      const label = readStr(item, "label");
      if (label !== undefined) {
        flow.push({ label, sub: readStr(item, "sub"), accent: item["accent"] === true });
      }
    } else if (rk === "visual_callout") {
      const stat = readStr(item, "stat");
      const caption = readStr(item, "caption");
      if (stat !== undefined && caption !== undefined) {
        callout = { badge: readStr(item, "badge"), stat, caption };
      }
    }
  }

  return {
    kind,
    caption: readStr(meta, "visualCaption"),
    bars: bars.length > 0 ? bars : undefined,
    comparison,
    flow: flow.length > 0 ? flow : undefined,
    callout,
  };
}

function collectListItems(items: readonly SpecItem[]) {
  const pipelineSteps: FieldGuidePipelineStep[] = [];
  const summaryParagraphs: string[] = [];
  const tocItems: FieldGuideTocItem[] = [];
  const dataRows: FieldGuideDataRow[] = [];
  const fixSteps: FieldGuideFixStep[] = [];

  for (const item of items) {
    const rk = readStr(item, "rowKind");
    if (rk === "pipeline") {
      const label = readStr(item, "label");
      if (label !== undefined) {
        pipelineSteps.push({
          label,
          detail: readStr(item, "detail"),
          highlight: item["highlight"] === true,
        });
      }
    } else if (rk === "summary") {
      const text = readStr(item, "text");
      if (text !== undefined) summaryParagraphs.push(text);
    } else if (rk === "toc") {
      const number = readStr(item, "number");
      const label = readStr(item, "label");
      if (number !== undefined && label !== undefined) tocItems.push({ number, label });
    } else if (rk === "data") {
      const label = readStr(item, "label");
      const value = readStr(item, "value");
      if (label !== undefined && value !== undefined) {
        dataRows.push({ label, value, highlight: item["highlight"] === true });
      }
    } else if (rk === "fix") {
      const title = readStr(item, "title");
      const detail = readStr(item, "detail");
      if (title !== undefined && detail !== undefined) fixSteps.push({ title, detail });
    }
  }
  return { pipelineSteps, summaryParagraphs, tocItems, dataRows, fixSteps };
}

function pickOptionalStr(
  meta: SpecItem | undefined,
  key: string,
  fallbackValue: string | undefined,
): string | undefined {
  return meta === undefined ? fallbackValue : readStr(meta, key);
}

function pickOptionalList<T>(
  hasMeta: boolean,
  parsed: readonly T[],
  fallbackList: readonly T[] | undefined,
): readonly T[] | undefined {
  if (parsed.length > 0) return parsed;
  return hasMeta ? undefined : fallbackList;
}

export function hydrateFieldGuideSlide(
  asset: VisualAssetDto,
  fallback: FieldGuideSlideChartSpec,
  base: Pick<ChartSpec, "title" | "subtitle" | "theme" | "watermarkHandle" | "disclaimer">,
): FieldGuideSlideChartSpec {
  const items = asset.specJson.items;
  const meta = items.find((entry) => readStr(entry, "rowKind") === "meta");
  const hasMeta = meta !== undefined;
  const lists = collectListItems(items);
  const inferredAspect: FieldGuideAspectRatio =
    parseAspect(readStr(meta, "aspectRatio")) ?? (asset.widthPx === 1600 ? "4:5" : "1:1");
  const rawSubtitle = asset.specJson.subtitle?.trim() ?? "";
  const rawDisclaimer = asset.disclaimerText.trim();

  return {
    ...fallback,
    ...base,
    subtitle: hasMeta ? (rawSubtitle.length > 0 ? rawSubtitle : undefined) : base.subtitle,
    disclaimer: hasMeta ? rawDisclaimer : base.disclaimer,
    variant: parseVariant(readStr(meta, "variant")) ?? fallback.variant,
    aspectRatio: inferredAspect,
    eyebrow: readStr(meta, "eyebrow") ?? fallback.eyebrow,
    accentPhrase: pickOptionalStr(meta, "accentPhrase", fallback.accentPhrase),
    slideNumber: readNum(meta, "slideNumber") ?? asset.carouselSlideOrder,
    totalSlides: readNum(meta, "totalSlides") ?? fallback.totalSlides,
    editionTag: pickOptionalStr(meta, "editionTag", fallback.editionTag),
    tocHeading: pickOptionalStr(meta, "tocHeading", fallback.tocHeading),
    ruleNumber: pickOptionalStr(meta, "ruleNumber", fallback.ruleNumber),
    problemQuote: pickOptionalStr(meta, "problemQuote", fallback.problemQuote),
    mistakeHeading: pickOptionalStr(meta, "mistakeHeading", fallback.mistakeHeading),
    mistakeBody: pickOptionalStr(meta, "mistakeBody", fallback.mistakeBody),
    dataHeading: pickOptionalStr(meta, "dataHeading", fallback.dataHeading),
    proofNote: pickOptionalStr(meta, "proofNote", fallback.proofNote),
    fixLabel: pickOptionalStr(meta, "fixLabel", fallback.fixLabel),
    fixThesis: pickOptionalStr(meta, "fixThesis", fallback.fixThesis),
    pipelineSteps: pickOptionalList(hasMeta, lists.pipelineSteps, fallback.pipelineSteps),
    summaryParagraphs: pickOptionalList(
      hasMeta,
      lists.summaryParagraphs,
      fallback.summaryParagraphs,
    ),
    tocItems: pickOptionalList(hasMeta, lists.tocItems, fallback.tocItems),
    dataRows: pickOptionalList(hasMeta, lists.dataRows, fallback.dataRows),
    fixSteps: pickOptionalList(hasMeta, lists.fixSteps, fallback.fixSteps),
    visual: hydrateVisualBlock(meta, items, fallback.visual),
  };
}
