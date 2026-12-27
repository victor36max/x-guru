import {
  type ChartSpec,
  type FieldGuideSlideChartSpec,
  serializeFieldGuideVisualItems,
} from "@x-guru/charts";
import type { VisualAssetSpec } from "@x-guru/core";

const DEFAULT_PIPELINE_STEPS = [
  { label: "Ship 2 Posts", detail: "Pass 5-Check Gate", highlight: true },
  { label: "Stay 2 Hours", detail: "Answer every reply" },
  { label: "5 Peer Replies", detail: "Ask Why? not Thanks" },
  { label: "Log 5 Minutes", detail: "Grade in batches of 30" },
] as const;

const DEFAULT_TOC_ITEMS = [
  { number: "01", label: "Why posts must come before replies" },
  { number: "02", label: "The 4x mutual-follower multiplier" },
  { number: "03", label: "Bookmarkable lists vs threads" },
  { number: "04", label: "The 3-tries resurrection rule" },
] as const;

const DEFAULT_DATA_ROWS = [
  { label: "Mutual reply weight", value: "20 pts (4x)", highlight: true },
  { label: "Non-mutual reply", value: "5 pts" },
  { label: "Daily anti-spam cap", value: "< 80 / day" },
  { label: "Audition window", value: "First 2 hours" },
] as const;

const DEFAULT_FIX_STEPS = [
  { title: "Draft 5 hooks", detail: "Write 5 first lines offline; ship #4 or #5." },
  { title: "Clear the 2h door", detail: "Stay online after posting to answer early replies." },
  { title: "Promote best reply", detail: "Turn your sharpest reply into tomorrow's post." },
] as const;

const DEFAULT_VISUAL_BARS = [
  { label: "Original Post (<2h)", valueLabel: "100%", score: 100, accent: true },
  { label: "Mutual Reply (4x)", valueLabel: "75%", score: 75 },
  { label: "Reply to Follower", valueLabel: "45%", score: 45 },
  { label: "Cold Stranger Reply", valueLabel: "10%", score: 10 },
] as const;

export function defaultFieldGuideSlideSpec(watermarkHandle: string): FieldGuideSlideChartSpec {
  return {
    kind: "field_guide_slide",
    variant: "rule",
    aspectRatio: "1:1",
    eyebrow: "X-GURU / FIELD GUIDE",
    title: "Write Your Original Posts",
    accentPhrase: "before opening replies",
    subtitle: "The 60-minute operating rules that actually compound small accounts",
    watermarkHandle,
    disclaimer: "Dec 2026 algorithm field notes.",
    theme: "porcelain",
    slideNumber: 2,
    totalSlides: 5,
    editionTag: "DEC 2026 EDITION",
    pipelineSteps: [...DEFAULT_PIPELINE_STEPS],
    summaryParagraphs: [
      "Most small accounts spend 90% of their hour replying to giant strangers and ship zero original posts.",
      "This 5-slide guide breaks down the exact mechanics that clear the 2-hour audition door and turn views into saves.",
    ],
    tocHeading: "INSIDE",
    tocItems: [...DEFAULT_TOC_ITEMS],
    ruleNumber: "01",
    problemQuote:
      '"I spent two hours replying under huge accounts all week and my profile still sits at 80 views."',
    visual: {
      kind: "bars",
      caption: "Relative distribution signal inside For You",
      bars: [...DEFAULT_VISUAL_BARS],
    },
    mistakeHeading: "The mistake",
    mistakeBody:
      "Opening X straight into notifications drains your best writing energy on cold replies that are filtered out of For You and capped at 75% weight.",
    dataHeading: "The data",
    dataRows: [...DEFAULT_DATA_ROWS],
    proofNote: "Measured across 30-post batches: shipping Line 1 first lifts median reach 3.4x.",
    fixLabel: "THE FIX",
    fixThesis: "Draft and publish your original post first, then spend 20 minutes in replies.",
    fixSteps: [...DEFAULT_FIX_STEPS],
  };
}

function serializeSpecItems(spec: ChartSpec): Record<string, string | number | boolean | null>[] {
  if (spec.kind === "quadrant") {
    return spec.points.map((pt) => ({
      id: pt.id,
      label: pt.label,
      x: pt.x,
      y: pt.y,
      debatable: pt.debatable === true,
    }));
  }
  if (spec.kind === "unfair_ranking") {
    return spec.items.map((i) => ({
      rank: String(i.rank),
      label: i.label,
      score: i.score ?? null,
    }));
  }
  if (spec.kind === "before_after") {
    return [
      { side: "before", date: spec.before.date, headline: spec.before.headline },
      { side: "after", date: spec.after.date, headline: spec.after.headline },
    ];
  }
  if (spec.kind === "price_breakdown") {
    return spec.items.map((i) => ({
      label: i.label,
      amount: i.amount,
      formattedValue: i.formattedValue,
    }));
  }
  if (spec.kind === "field_guide_slide") return serializeFieldGuideVisualItems(spec);
  return spec.rows.map((row, idx) => ({ rowIndex: idx + 1, cells: row.cells.join(" | ") }));
}

export function serializeChartSpecForDb(spec: ChartSpec): VisualAssetSpec {
  const theme = spec.theme === "porcelain" ? "porcelain_white" : "midnight_enamel";
  const axisXLabel =
    spec.kind === "quadrant"
      ? `${spec.xAxis.leftLabel} <-> ${spec.xAxis.rightLabel}`
      : spec.kind === "unfair_ranking"
        ? spec.metricLabel
        : undefined;
  const axisYLabel =
    spec.kind === "quadrant"
      ? `${spec.yAxis.bottomLabel} <-> ${spec.yAxis.topLabel}`
      : spec.kind === "price_breakdown"
        ? `${spec.totalLabel}: ${spec.totalValue}`
        : undefined;
  return {
    subtitle: spec.subtitle,
    axisXLabel,
    axisYLabel,
    theme,
    items: serializeSpecItems(spec),
  };
}
