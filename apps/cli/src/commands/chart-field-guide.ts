import type {
  ChartSpecBase,
  FieldGuideAspectRatio,
  FieldGuideDataRow,
  FieldGuideFixStep,
  FieldGuidePipelineStep,
  FieldGuideSlideChartSpec,
  FieldGuideTocItem,
  FieldGuideVariant,
  FieldGuideVisualBar,
  FieldGuideVisualBlock,
  FieldGuideVisualFlowNode,
  FieldGuideVisualKind,
} from "@x-guru/charts";
import {
  optionalBoolean,
  optionalEnum,
  optionalString,
  requireArray,
  requireNumber,
  requireObject,
  requireString,
  requireStringArray,
} from "./chart-primitives.js";

const FG_VARIANTS: readonly FieldGuideVariant[] = ["cover", "rule"];
const FG_ASPECTS: readonly FieldGuideAspectRatio[] = ["1:1", "4:5"];
const FG_VISUAL_KINDS: readonly FieldGuideVisualKind[] = ["bars", "comparison", "flow", "callout"];

function optionalArray(obj: object, key: string, label: string): readonly unknown[] | undefined {
  return Reflect.get(obj, key) === undefined ? undefined : requireArray(obj, key, label);
}

function parseVisualBarsAndFlow(v: object) {
  const bars: readonly FieldGuideVisualBar[] | undefined = optionalArray(
    v,
    "bars",
    "visual.bars",
  )?.map((entry, idx) => {
    const b = requireObject(entry, `visual.bars[${String(idx)}]`);
    return {
      label: requireString(b, "label", `visual.bars[${String(idx)}].label`),
      valueLabel: requireString(b, "valueLabel", `visual.bars[${String(idx)}].valueLabel`),
      score: requireNumber(b, "score", `visual.bars[${String(idx)}].score`),
      accent: optionalBoolean(b, "accent", `visual.bars[${String(idx)}].accent`),
    };
  });
  const flow: readonly FieldGuideVisualFlowNode[] | undefined = optionalArray(
    v,
    "flow",
    "visual.flow",
  )?.map((entry, idx) => {
    const n = requireObject(entry, `visual.flow[${String(idx)}]`);
    return {
      label: requireString(n, "label", `visual.flow[${String(idx)}].label`),
      sub: optionalString(n, "sub", `visual.flow[${String(idx)}].sub`),
      accent: optionalBoolean(n, "accent", `visual.flow[${String(idx)}].accent`),
    };
  });
  return { bars, flow };
}

function parseVisualBlock(raw: unknown): FieldGuideVisualBlock | undefined {
  if (raw === undefined) return undefined;
  const v = requireObject(raw, "visual");
  const kind = optionalEnum(v, "kind", FG_VISUAL_KINDS, "visual.kind");
  if (kind === undefined) throw new TypeError("Invalid ChartSpec: visual.kind is required.");
  const { bars, flow } = parseVisualBarsAndFlow(v);
  const compRaw: unknown = Reflect.get(v, "comparison");
  const compObj = compRaw === undefined ? undefined : requireObject(compRaw, "visual.comparison");
  const calloutRaw: unknown = Reflect.get(v, "callout");
  const calloutObj =
    calloutRaw === undefined ? undefined : requireObject(calloutRaw, "visual.callout");
  return {
    kind,
    caption: optionalString(v, "caption", "visual.caption"),
    bars,
    flow,
    comparison:
      compObj === undefined
        ? undefined
        : {
            leftLabel: requireString(compObj, "leftLabel", "visual.comparison.leftLabel"),
            leftValue: requireString(compObj, "leftValue", "visual.comparison.leftValue"),
            leftSub: optionalString(compObj, "leftSub", "visual.comparison.leftSub"),
            rightLabel: requireString(compObj, "rightLabel", "visual.comparison.rightLabel"),
            rightValue: requireString(compObj, "rightValue", "visual.comparison.rightValue"),
            rightSub: optionalString(compObj, "rightSub", "visual.comparison.rightSub"),
          },
    callout:
      calloutObj === undefined
        ? undefined
        : {
            badge: optionalString(calloutObj, "badge", "visual.callout.badge"),
            stat: requireString(calloutObj, "stat", "visual.callout.stat"),
            caption: requireString(calloutObj, "caption", "visual.callout.caption"),
          },
  };
}

function parseCoverArrays(obj: object) {
  const pipelineSteps: readonly FieldGuidePipelineStep[] | undefined = optionalArray(
    obj,
    "pipelineSteps",
    "pipelineSteps",
  )?.map((raw, idx) => {
    const s = requireObject(raw, `pipelineSteps[${String(idx)}]`);
    return {
      label: requireString(s, "label", `pipelineSteps[${String(idx)}].label`),
      detail: optionalString(s, "detail", `pipelineSteps[${String(idx)}].detail`),
      highlight: optionalBoolean(s, "highlight", `pipelineSteps[${String(idx)}].highlight`),
    };
  });
  const tocItems: readonly FieldGuideTocItem[] | undefined = optionalArray(
    obj,
    "tocItems",
    "tocItems",
  )?.map((raw, idx) => {
    const t = requireObject(raw, `tocItems[${String(idx)}]`);
    return {
      number: requireString(t, "number", `tocItems[${String(idx)}].number`),
      label: requireString(t, "label", `tocItems[${String(idx)}].label`),
    };
  });
  const summaryParagraphs =
    Reflect.get(obj, "summaryParagraphs") === undefined
      ? undefined
      : requireStringArray(obj, "summaryParagraphs", "summaryParagraphs");
  return { pipelineSteps, tocItems, summaryParagraphs };
}

function parseRuleArrays(obj: object) {
  const dataRows: readonly FieldGuideDataRow[] | undefined = optionalArray(
    obj,
    "dataRows",
    "dataRows",
  )?.map((raw, idx) => {
    const r = requireObject(raw, `dataRows[${String(idx)}]`);
    return {
      label: requireString(r, "label", `dataRows[${String(idx)}].label`),
      value: requireString(r, "value", `dataRows[${String(idx)}].value`),
      highlight: optionalBoolean(r, "highlight", `dataRows[${String(idx)}].highlight`),
    };
  });
  const fixSteps: readonly FieldGuideFixStep[] | undefined = optionalArray(
    obj,
    "fixSteps",
    "fixSteps",
  )?.map((raw, idx) => {
    const s = requireObject(raw, `fixSteps[${String(idx)}]`);
    return {
      title: requireString(s, "title", `fixSteps[${String(idx)}].title`),
      detail: requireString(s, "detail", `fixSteps[${String(idx)}].detail`),
    };
  });
  return { dataRows, fixSteps };
}

export function parseFieldGuideSlideSpec(
  obj: object,
  base: Omit<ChartSpecBase, "kind">,
): FieldGuideSlideChartSpec {
  const variant = optionalEnum(obj, "variant", FG_VARIANTS, "variant");
  if (variant === undefined)
    throw new TypeError("Invalid ChartSpec: variant must be cover or rule.");
  return {
    ...base,
    kind: "field_guide_slide",
    variant,
    aspectRatio: optionalEnum(obj, "aspectRatio", FG_ASPECTS, "aspectRatio"),
    eyebrow: requireString(obj, "eyebrow", "eyebrow"),
    accentPhrase: optionalString(obj, "accentPhrase", "accentPhrase"),
    slideNumber: requireNumber(obj, "slideNumber", "slideNumber"),
    totalSlides: requireNumber(obj, "totalSlides", "totalSlides"),
    editionTag: optionalString(obj, "editionTag", "editionTag"),
    tocHeading: optionalString(obj, "tocHeading", "tocHeading"),
    ruleNumber: optionalString(obj, "ruleNumber", "ruleNumber"),
    problemQuote: optionalString(obj, "problemQuote", "problemQuote"),
    visual: parseVisualBlock(Reflect.get(obj, "visual")),
    mistakeHeading: optionalString(obj, "mistakeHeading", "mistakeHeading"),
    mistakeBody: optionalString(obj, "mistakeBody", "mistakeBody"),
    dataHeading: optionalString(obj, "dataHeading", "dataHeading"),
    proofNote: optionalString(obj, "proofNote", "proofNote"),
    fixLabel: optionalString(obj, "fixLabel", "fixLabel"),
    fixThesis: optionalString(obj, "fixThesis", "fixThesis"),
    ...parseCoverArrays(obj),
    ...parseRuleArrays(obj),
  };
}
