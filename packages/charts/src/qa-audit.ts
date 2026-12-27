import { readPngDimensions } from "./contrast.js";
import type { ChartQaIssue } from "./qa-spec.js";
import { auditRenderedSvg, extractWatermarkFromSvg } from "./qa-svg.js";
import { normalizeWatermarkHandle } from "./text-utils.js";
import {
  CHART_DIMENSION_PX,
  FIELD_GUIDE_PORTRAIT_HEIGHT_PX,
  FIELD_GUIDE_PORTRAIT_WIDTH_PX,
} from "./types.js";

export const MAX_X_CAROUSEL_SLIDES = 4;

export interface CarouselSlideInput {
  readonly slideNumber: number;
  readonly title?: string;
  readonly watermarkHandle?: string;
  readonly svg?: string;
  readonly png?: Uint8Array;
  readonly width?: number;
  readonly height?: number;
}

export interface CarouselQaOptions {
  readonly expectedTotalSlides: number;
  readonly maxSlides?: number;
  readonly expectedWatermarkHandle?: string;
}

export interface CarouselQaReport {
  readonly ok: boolean;
  readonly expectedTotalSlides: number;
  readonly actualCount: number;
  readonly missingSlides: readonly number[];
  readonly duplicateSlides: readonly number[];
  readonly issues: readonly ChartQaIssue[];
}

function isAllowedSlideDimensions(width: number, height: number): boolean {
  if (width === CHART_DIMENSION_PX && height === CHART_DIMENSION_PX) {
    return true;
  }
  return width === FIELD_GUIDE_PORTRAIT_WIDTH_PX && height === FIELD_GUIDE_PORTRAIT_HEIGHT_PX;
}

function auditSlidePng(slideNumber: number, png: Uint8Array, issues: ChartQaIssue[]): void {
  try {
    const dims = readPngDimensions(png);
    if (!isAllowedSlideDimensions(dims.width, dims.height)) {
      issues.push({
        code: "SLIDE_PNG_DIMENSION_MISMATCH",
        severity: "error",
        message: `Slide ${String(slideNumber)} PNG is ${String(dims.width)}x${String(dims.height)}px; expected ${String(CHART_DIMENSION_PX)}x${String(CHART_DIMENSION_PX)}px or ${String(FIELD_GUIDE_PORTRAIT_WIDTH_PX)}x${String(FIELD_GUIDE_PORTRAIT_HEIGHT_PX)}px.`,
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid PNG buffer";
    issues.push({
      code: "SLIDE_PNG_INVALID",
      severity: "error",
      message: `Slide ${String(slideNumber)} PNG buffer is invalid: ${message}`,
    });
  }
}

function auditSlideMedia(
  slide: CarouselSlideInput,
  expectedWatermarkHandle: string | undefined,
  seenSvgBodies: Map<string, number>,
  issues: ChartQaIssue[],
): void {
  const num = slide.slideNumber;
  if (
    slide.width !== undefined &&
    slide.height !== undefined &&
    !isAllowedSlideDimensions(slide.width, slide.height)
  ) {
    issues.push({
      code: "SLIDE_DIMENSION_MISMATCH",
      severity: "error",
      message: `Slide ${String(num)} dimensions are ${String(slide.width)}x${String(slide.height)}px; expected ${String(CHART_DIMENSION_PX)}x${String(CHART_DIMENSION_PX)}px or ${String(FIELD_GUIDE_PORTRAIT_WIDTH_PX)}x${String(FIELD_GUIDE_PORTRAIT_HEIGHT_PX)}px.`,
    });
  }
  if (slide.svg !== undefined) {
    const svgAudit = auditRenderedSvg(
      slide.svg,
      expectedWatermarkHandle === undefined
        ? undefined
        : { expectedWatermark: expectedWatermarkHandle },
    );
    if (!svgAudit.ok) {
      issues.push({
        code: "SLIDE_SVG_AUDIT_FAILED",
        severity: "error",
        message: `Slide ${String(num)} SVG failed standards audit: ${svgAudit.issues.map((i) => i.code).join(", ")}.`,
      });
    }
    const prevDuplicate = seenSvgBodies.get(slide.svg);
    if (prevDuplicate === undefined) {
      seenSvgBodies.set(slide.svg, num);
    } else {
      issues.push({
        code: "DUPLICATE_SLIDE_CONTENT",
        severity: "warning",
        message: `Slide ${String(num)} has identical SVG content to slide ${String(prevDuplicate)} (risks X visual deduplication).`,
      });
    }
  }
  if (slide.png !== undefined) {
    auditSlidePng(num, slide.png, issues);
  }
}

function collectSlideWatermarks(slide: CarouselSlideInput): readonly string[] {
  const handles: string[] = [];
  if (slide.watermarkHandle !== undefined && slide.watermarkHandle.trim().length > 0) {
    handles.push(normalizeWatermarkHandle(slide.watermarkHandle));
  }
  if (slide.svg !== undefined) {
    const svgWatermark = extractWatermarkFromSvg(slide.svg);
    if (svgWatermark !== undefined) {
      const normalizedSvg = normalizeWatermarkHandle(svgWatermark);
      if (!handles.includes(normalizedSvg)) {
        handles.push(normalizedSvg);
      }
    }
  }
  return handles;
}

function auditCarouselWatermarks(
  slides: readonly CarouselSlideInput[],
  expectedWatermarkHandle: string | undefined,
  issues: ChartQaIssue[],
): void {
  const watermarks = new Set<string>();
  const normalizedExpected =
    expectedWatermarkHandle === undefined
      ? undefined
      : normalizeWatermarkHandle(expectedWatermarkHandle);

  for (const slide of slides) {
    for (const normalized of collectSlideWatermarks(slide)) {
      watermarks.add(normalized);
      if (normalizedExpected !== undefined && normalized !== normalizedExpected) {
        issues.push({
          code: "WATERMARK_MISMATCH",
          severity: "error",
          message: `Slide ${String(slide.slideNumber)} watermark "${normalized}" does not match expected "${normalizedExpected}".`,
        });
      }
    }
  }
  if (watermarks.size > 1) {
    issues.push({
      code: "INCONSISTENT_WATERMARKS",
      severity: "warning",
      message: `Carousel slides contain inconsistent watermarks: ${[...watermarks].join(", ")}.`,
    });
  }
}

function computeSlideGaps(
  seenCounts: ReadonlyMap<number, number>,
  expectedTotal: number,
  issues: ChartQaIssue[],
): { readonly missingSlides: readonly number[]; readonly duplicateSlides: readonly number[] } {
  const missingSlides: number[] = [];
  const duplicateSlides: number[] = [];
  for (let i = 1; i <= expectedTotal; i += 1) {
    const count = seenCounts.get(i) ?? 0;
    if (count === 0) {
      missingSlides.push(i);
    } else if (count > 1) {
      duplicateSlides.push(i);
    }
  }
  if (missingSlides.length > 0) {
    issues.push({
      code: "MISSING_CAROUSEL_SLIDES",
      severity: "error",
      message: `Missing carousel slide(s): ${missingSlides.join(", ")} of ${String(expectedTotal)} (Ch 18 guard: never ship with a missing slide).`,
    });
  }
  if (duplicateSlides.length > 0) {
    issues.push({
      code: "DUPLICATE_SLIDE_NUMBERS",
      severity: "error",
      message: `Duplicate carousel slide number(s): ${duplicateSlides.join(", ")}.`,
    });
  }
  return { missingSlides, duplicateSlides };
}

function validateCarouselCounts(
  slideCount: number,
  expectedTotal: number,
  maxSlides: number,
  issues: ChartQaIssue[],
): void {
  if (!Number.isInteger(expectedTotal) || expectedTotal < 1) {
    issues.push({
      code: "INVALID_EXPECTED_SLIDE_COUNT",
      severity: "error",
      message: "expectedTotalSlides must be a positive integer.",
    });
  }
  if (expectedTotal > maxSlides || slideCount > maxSlides) {
    issues.push({
      code: "EXCEEDS_MAX_CAROUSEL_SLIDES",
      severity: "error",
      message: `X carousels support up to ${String(maxSlides)} image attachments (got ${String(Math.max(expectedTotal, slideCount))}).`,
    });
  }
  if (slideCount === 0) {
    issues.push({
      code: "EMPTY_CAROUSEL",
      severity: "error",
      message: "Carousel has zero slides.",
    });
  }
}

/**
 * Carousel Slide Completeness & Dimensions QA Helper
 * Prevents Ch 18 "missing slide 2" failures, verifies pixel-exact 2000x2000px dimensions
 * on SVG and/or PNG slides, enforces X's 4-image carousel limit, and checks watermark consistency.
 */
export function auditCarouselSlides(
  slides: readonly CarouselSlideInput[],
  options: CarouselQaOptions,
): CarouselQaReport {
  const issues: ChartQaIssue[] = [];
  const expectedTotal = options.expectedTotalSlides;
  validateCarouselCounts(
    slides.length,
    expectedTotal,
    options.maxSlides ?? MAX_X_CAROUSEL_SLIDES,
    issues,
  );

  const seenCounts = new Map<number, number>();
  const seenSvgBodies = new Map<string, number>();
  for (const slide of slides) {
    const num = slide.slideNumber;
    seenCounts.set(num, (seenCounts.get(num) ?? 0) + 1);
    if (!Number.isInteger(num) || num < 1 || num > expectedTotal) {
      issues.push({
        code: "SLIDE_NUMBER_OUT_OF_RANGE",
        severity: "error",
        message: `Slide number ${String(num)} is outside expected range 1..${String(expectedTotal)}.`,
      });
    }
    auditSlideMedia(slide, options.expectedWatermarkHandle, seenSvgBodies, issues);
  }

  const { missingSlides, duplicateSlides } = computeSlideGaps(seenCounts, expectedTotal, issues);
  auditCarouselWatermarks(slides, options.expectedWatermarkHandle, issues);
  return {
    ok: !issues.some((issue) => issue.severity === "error"),
    expectedTotalSlides: expectedTotal,
    actualCount: slides.length,
    missingSlides,
    duplicateSlides,
    issues,
  };
}
