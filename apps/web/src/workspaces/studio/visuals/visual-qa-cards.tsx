import { type ViralFormatCriteriaInput, scoreViralFormat } from "@x-guru/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import {
  CheckboxField,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
} from "../../../components/ui";

function useScorecardToggles(
  setCriteria: React.Dispatch<React.SetStateAction<ViralFormatCriteriaInput>>,
) {
  const toggleOneSec = useCallback(
    (c: boolean | "indeterminate") => {
      setCriteria((prev) => ({ ...prev, oneSecondGrasp: c === true }));
    },
    [setCriteria],
  );
  const toggleSelfLoc = useCallback(
    (c: boolean | "indeterminate") => {
      setCriteria((prev) => ({ ...prev, selfLocation: c === true }));
    },
    [setCriteria],
  );
  const toggleWrong = useCallback(
    (c: boolean | "indeterminate") => {
      setCriteria((prev) => ({ ...prev, slightlyWrong: c === true }));
    },
    [setCriteria],
  );
  const toggleSendable = useCallback(
    (c: boolean | "indeterminate") => {
      setCriteria((prev) => ({ ...prev, oneToOneSendable: c === true }));
    },
    [setCriteria],
  );
  const toggleTuesday = useCallback(
    (c: boolean | "indeterminate") => {
      setCriteria((prev) => ({ ...prev, tuesdayPotatoRepeatable: c === true }));
    },
    [setCriteria],
  );
  return { toggleOneSec, toggleSelfLoc, toggleWrong, toggleSendable, toggleTuesday };
}

function ScorecardGrid({
  criteria,
  toggles,
}: {
  readonly criteria: ViralFormatCriteriaInput;
  readonly toggles: ReturnType<typeof useScorecardToggles>;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <CheckboxField
        checked={criteria.oneSecondGrasp}
        description="Two lines, crisp labels, instant grasp — zero decoding."
        label="1. You get it in 1 second"
        onCheckedChange={toggles.toggleOneSec}
      />
      <CheckboxField
        checked={criteria.selfLocation}
        description='Readers immediately hunt for themselves ("Where am I?").'
        label="2. Self-location hook"
        onCheckedChange={toggles.toggleSelfLoc}
      />
      <CheckboxField
        checked={criteria.slightlyWrong}
        description="At least one debatable placement makes someone reply."
        label="3. Slightly wrong on purpose"
        onCheckedChange={toggles.toggleWrong}
      />
      <CheckboxField
        checked={criteria.oneToOneSendable}
        description='Someone sends it to one friend: "This is literally you."'
        label="4. 1-to-1 sendable"
        onCheckedChange={toggles.toggleSendable}
      />
      <div className="sm:col-span-2">
        <CheckboxField
          checked={criteria.tuesdayPotatoRepeatable}
          description="Change the topic, keep the exact same visual shape tomorrow."
          label="5. Tuesday-potato repeatable (make 20 of these)"
          onCheckedChange={toggles.toggleTuesday}
        />
      </div>
    </div>
  );
}

export function ViralFormatScorecardCard() {
  const [criteria, setCriteria] = useState<ViralFormatCriteriaInput>({
    oneSecondGrasp: true,
    selfLocation: true,
    slightlyWrong: true,
    oneToOneSendable: false,
    tuesdayPotatoRepeatable: true,
  });
  const toggles = useScorecardToggles(setCriteria);
  const scorecard = useMemo(() => scoreViralFormat(criteria), [criteria]);
  const badgeClass =
    scorecard.verdict === "repeatable_format"
      ? "border-[#22b14c] bg-[#0b1230] text-[#86efac]"
      : scorecard.verdict === "one_off_hit"
        ? "border-[#ffc20e] bg-[#0b1230] text-[#fde047]"
        : "border-[#e21d2d] bg-[#0b1230] text-[#fcc2c7]";

  return (
    <section
      aria-label="5-Criteria Viral Format Scorecard"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="viral-format-scorecard"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#0f172a]">
            5-Criteria Viral Format Scorecard (Ch 10)
          </h3>
          <p className="text-[12px] text-[#475569]">
            A hit is a lucky night. A format works again on a Tuesday when you feel like a potato.
          </p>
        </div>
        <span
          className={`tnum rounded-full border px-2.5 py-0.5 text-[12px] font-bold ${badgeClass}`}
          data-testid="viral-format-score-badge"
        >
          {String(scorecard.score)} / 5 · {scorecard.verdict.replaceAll("_", " ")}
        </span>
      </div>
      <ScorecardGrid criteria={criteria} toggles={toggles} />
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2 text-[12px] font-medium text-[#0f172a]">
        {scorecard.summary}
      </p>
    </section>
  );
}

function VideoChangeOverTimeCard() {
  const [showsChangeOverTime, setShowsChangeOverTime] = useState(true);
  const [startYear, setStartYear] = useState("1900");
  const [endYear, setEndYear] = useState("2026");
  const handleToggle = useCallback((c: boolean | "indeterminate") => {
    setShowsChangeOverTime(c === true);
  }, []);

  return (
    <section
      aria-label="Video Change-Over-Time Prompt"
      className={`${PORCELAIN_CARD} space-y-2.5 p-4`}
      data-testid="video-change-over-time-card"
    >
      <h3 className="text-[14px] font-bold text-[#0f172a]">Video Change-Over-Time Check (Ch 18)</h3>
      <CheckboxField
        checked={showsChangeOverTime}
        description="Ch 18 proof: animated 1900->2026 progression hit 208K–297K views; static wobbling images capped at 7K."
        label="Video shows real change over time (not a wobbling static chart)"
        onCheckedChange={handleToggle}
      />
      <div className="grid grid-cols-2 gap-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Start Frame</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            onValueChange={setStartYear}
            value={startYear}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>End Frame</FieldLabel>
          <Input className={`${PORCELAIN_INPUT} tnum`} onValueChange={setEndYear} value={endYear} />
        </Field>
      </div>
      <p
        className={
          showsChangeOverTime
            ? "rounded-[6px] border border-[#22b14c] bg-[#f0fdf4] px-2.5 py-1.5 text-[12px] font-semibold text-[#125c28]"
            : "rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-2.5 py-1.5 text-[12px] font-semibold text-[#b31623]"
        }
      >
        {showsChangeOverTime
          ? `Pass: Animate real state progression (${startYear} -> ${endYear}) instead of adding motion to a static card.`
          : "Warning (Ch 18): Static pictures that move for no reason stall around 7K views. Ship a crisp 2,000×2,000px PNG or animate real progression."}
      </p>
    </section>
  );
}

export function VisualDedupAndVideoCards() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-label="X Visual Deduplication Warning"
        className={`${ENAMEL_CARD} space-y-2 border-[#ffc20e]/70 p-4`}
        data-testid="visual-dedup-warning"
      >
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ffc20e]" />
          <h3 className="text-[14px] font-bold text-[#fde047]">
            X Visual Deduplication Warning (Ch 10)
          </h3>
        </div>
        <p className="text-[13px] leading-[1.5] text-[#dbe4f5]">
          X groups visually identical templates into a single feed slot and keeps only the
          highest-scoring post. Never clone another creator&apos;s exact map — own your axes, your
          corner <span className="font-bold text-white">@handle</span> watermark, and a shape built
          for your 3 topics.
        </p>
      </section>
      <VideoChangeOverTimeCard />
    </div>
  );
}
