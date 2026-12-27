import { CHART_DIMENSION_PX, MAX_X_CAROUSEL_SLIDES, auditCarouselSlides } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../../components/ui";

export interface CarouselDeckSlide {
  readonly id: string;
  readonly slideNumber: number;
  readonly title: string;
  readonly watermarkHandle: string;
  readonly svg: string;
  readonly width: number;
  readonly height: number;
}

function CarouselSlideChip({
  slide,
  onRemove,
}: {
  readonly slide: CarouselDeckSlide;
  readonly onRemove: (id: string) => void;
}) {
  const handleRemove = useCallback(() => {
    onRemove(slide.id);
  }, [onRemove, slide.id]);
  return (
    <div className="flex items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-2.5 py-2 text-[12px]">
      <div className="min-w-0 flex-1 break-words">
        <span className="tnum font-bold text-[#1e5bff]">Slide {String(slide.slideNumber)}</span>{" "}
        <span className="font-semibold text-[#0f172a]">{slide.title}</span>
        <span className="ml-1.5 text-[#475569]">({slide.watermarkHandle})</span>
      </div>
      <Button
        aria-label={`Remove Slide ${String(slide.slideNumber)}`}
        className={`${BTN_DANGER_PORCELAIN} shrink-0`}
        onClick={handleRemove}
      >
        Remove
      </Button>
    </div>
  );
}

function CarouselSlotGrid({
  expectedTotal,
  slides,
}: {
  readonly expectedTotal: number;
  readonly slides: readonly CarouselDeckSlide[];
}) {
  const slots = useMemo(
    () => Array.from({ length: expectedTotal }, (_, idx) => idx + 1),
    [expectedTotal],
  );
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {slots.map((slotNum) => {
        const matched = slides.find((s) => s.slideNumber === slotNum);
        return (
          <div
            key={slotNum}
            className={
              matched === undefined
                ? "rounded-[6px] border border-dashed border-[#e21d2d] bg-[#fef2f2] p-2.5 text-center"
                : "rounded-[6px] border border-[#22b14c] bg-white p-2.5 text-center"
            }
          >
            <p className="tnum text-[11px] font-bold text-[#0f172a]">Slide {String(slotNum)}</p>
            <p
              className={
                matched === undefined
                  ? "mt-1 text-[11px] font-bold text-[#b31623]"
                  : "mt-1 truncate text-[11px] text-[#125c28]"
              }
            >
              {matched === undefined ? "MISSING" : matched.title}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function findNextAvailableSlideNumber(slides: readonly CarouselDeckSlide[]): number {
  const used = new Set(slides.map((s) => s.slideNumber));
  let nextNumber = 1;
  while (used.has(nextNumber) && nextNumber <= MAX_X_CAROUSEL_SLIDES) {
    nextNumber += 1;
  }
  return nextNumber;
}

function makeNextDeckSlide(
  slides: readonly CarouselDeckSlide[],
  title: string,
  watermarkHandle: string,
  svg: string,
  width: number,
  height: number,
): CarouselDeckSlide {
  const nextNumber = findNextAvailableSlideNumber(slides);
  const cleanTitle = title.trim().length > 0 ? title.trim() : `Slide ${String(nextNumber)}`;
  return {
    id: `slide-${String(Date.now())}-${String(nextNumber)}`,
    slideNumber: nextNumber,
    title: cleanTitle,
    watermarkHandle,
    svg,
    width,
    height,
  };
}

interface UseCarouselDeckParams {
  readonly title: string;
  readonly watermark: string;
  readonly svg: string;
  readonly width: number;
  readonly height: number;
}

function useCarouselDeck(params: UseCarouselDeckParams) {
  const [expectedTotal, setExpectedTotal] = useState(2);
  const [slides, setSlides] = useState<readonly CarouselDeckSlide[]>(() => [
    {
      id: "slide-initial-1",
      slideNumber: 1,
      title: params.title,
      watermarkHandle: params.watermark,
      svg: params.svg,
      width: params.width,
      height: params.height,
    },
  ]);
  const report = useMemo(
    () =>
      auditCarouselSlides(slides, {
        expectedTotalSlides: expectedTotal,
        maxSlides: MAX_X_CAROUSEL_SLIDES,
        expectedWatermarkHandle: params.watermark,
      }),
    [expectedTotal, params.watermark, slides],
  );
  const handleExpectedChange = useCallback((v: string) => {
    const n = Number(v);
    if (Number.isInteger(n) && n >= 1 && n <= MAX_X_CAROUSEL_SLIDES) setExpectedTotal(n);
  }, []);
  const handleAddSlide = useCallback(() => {
    if (slides.length >= MAX_X_CAROUSEL_SLIDES) return;
    setSlides((prev) => [
      ...prev,
      makeNextDeckSlide(
        prev,
        params.title,
        params.watermark,
        params.svg,
        params.width,
        params.height,
      ),
    ]);
  }, [params.height, params.svg, params.title, params.watermark, params.width, slides.length]);
  const handleRemoveSlide = useCallback((id: string) => {
    setSlides((prev) => prev.filter((s) => s.id !== id));
  }, []);
  return { expectedTotal, slides, report, handleExpectedChange, handleAddSlide, handleRemoveSlide };
}

function CarouselHeader({
  ok,
  actualCount,
  expectedTotalSlides,
  missingSlides,
}: {
  readonly ok: boolean;
  readonly actualCount: number;
  readonly expectedTotalSlides: number;
  readonly missingSlides: readonly number[];
}) {
  const badgeClass = ok
    ? "tnum rounded-full border border-[#22b14c] bg-[#0b1230] px-2.5 py-0.5 text-[12px] font-bold text-[#86efac]"
    : "tnum rounded-full border border-[#e21d2d] bg-[#0b1230] px-2.5 py-0.5 text-[12px] font-bold text-[#fcc2c7]";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          Carousel Slide Completeness Preview (Ch 18)
        </h3>
        <p className="text-[12px] text-[#475569]">
          Prevents shipping with a missing Slide 2 and checks 2,000×2,000px + watermark consistency
          across up to 4 slides.
        </p>
      </div>
      <span className={badgeClass} data-testid="carousel-qa-badge">
        {ok
          ? `Complete (${String(actualCount)}/${String(expectedTotalSlides)})`
          : `Missing Slide(s): ${missingSlides.join(", ") || "QA error"}`}
      </span>
    </div>
  );
}

function CarouselControls({
  expectedTotal,
  slideCount,
  onExpectedChange,
  onAddSlide,
}: {
  readonly expectedTotal: number;
  readonly slideCount: number;
  readonly onExpectedChange: (v: string) => void;
  readonly onAddSlide: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field className="w-44 space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Expected Slides (1–4)</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          max={4}
          min={1}
          onValueChange={onExpectedChange}
          type="number"
          value={String(expectedTotal)}
        />
      </Field>
      <Button
        className={BTN_PORCELAIN_SECONDARY}
        disabled={slideCount >= MAX_X_CAROUSEL_SLIDES}
        onClick={onAddSlide}
      >
        Add Current Canvas as Next Slide
      </Button>
    </div>
  );
}

export function CarouselCompletenessCard(props: {
  readonly currentTitle: string;
  readonly currentWatermark: string;
  readonly currentSvg: string;
  readonly currentWidthPx?: number;
  readonly currentHeightPx?: number;
}) {
  const d = useCarouselDeck({
    title: props.currentTitle,
    watermark: props.currentWatermark,
    svg: props.currentSvg,
    width: props.currentWidthPx ?? CHART_DIMENSION_PX,
    height: props.currentHeightPx ?? CHART_DIMENSION_PX,
  });
  return (
    <section
      aria-label="Carousel Slide Completeness Preview"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="carousel-completeness-card"
    >
      <CarouselHeader
        actualCount={d.report.actualCount}
        expectedTotalSlides={d.report.expectedTotalSlides}
        missingSlides={d.report.missingSlides}
        ok={d.report.ok}
      />
      <CarouselControls
        expectedTotal={d.expectedTotal}
        onAddSlide={d.handleAddSlide}
        onExpectedChange={d.handleExpectedChange}
        slideCount={d.slides.length}
      />
      <CarouselSlotGrid expectedTotal={d.expectedTotal} slides={d.slides} />
      <div className="space-y-1.5">
        {d.slides.map((slide) => (
          <CarouselSlideChip key={slide.id} onRemove={d.handleRemoveSlide} slide={slide} />
        ))}
      </div>
      {d.report.issues.length > 0 ? (
        <ul className="space-y-1 rounded-[6px] border border-[#e21d2d]/40 bg-[#fef2f2] p-2.5 text-[12px] text-[#b31623]">
          {d.report.issues.map((issue) => (
            <li key={`${issue.code}-${issue.message}`}>• {issue.message}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
