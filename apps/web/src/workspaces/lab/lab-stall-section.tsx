import { useMutation } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  BTN_PRIMARY,
  CheckboxField,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SelectField,
  SparkleAgentIcon,
} from "../../components/ui";
import {
  type MatrixResponseDto,
  type StallDiagnosisResponseDto,
  buildLabDiagnoseAgentPrompt,
  runStallDiagnosis,
  useAskAgent,
} from "../../lib";
import { FormatTopicHeatmap } from "./lab-stall-heatmap";
import {
  SHAPE_OPTIONS,
  StallResultBox,
  StallTopicTestAdder,
  useStallNumericFields,
} from "./lab-stall-parts";

function StallTwoWeekRow({ s }: { readonly s: ReturnType<typeof useStallNumericFields> }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Field className="space-y-1" name="stallPrevImp">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Prev 14d Impressions</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={s.setPrevImp}
          type="number"
          value={s.prevImp}
        />
      </Field>
      <Field className="space-y-1" name="stallPrevFol">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Prev 14d Follows</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={s.setPrevFol}
          type="number"
          value={s.prevFol}
        />
      </Field>
      <Field className="space-y-1" name="stallCurrImp">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Current 14d Impressions</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={s.setCurrImp}
          type="number"
          value={s.currImp}
        />
      </Field>
      <Field className="space-y-1" name="stallCurrFol">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Current 14d Follows</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={s.setCurrFol}
          type="number"
          value={s.currFol}
        />
      </Field>
    </div>
  );
}

function StallTopRow({ s }: { readonly s: ReturnType<typeof useStallNumericFields> }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <SelectField
        items={SHAPE_OPTIONS}
        label="Locked Shape"
        onValueChange={s.onShapeChange}
        value={s.lockedShape}
      />
      <Field className="space-y-1.5" name="stallDays">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Days Since Stall Detected</FieldLabel>
        <Input
          className={`${PORCELAIN_INPUT} tnum`}
          min={0}
          onValueChange={s.setDaysStalled}
          type="number"
          value={s.daysStalled}
        />
      </Field>
      <div className="flex items-end">
        <CheckboxField
          checked={s.viewsStalled}
          label="Median views noticeably stalled"
          onCheckedChange={s.onViewsStalledToggle}
        />
      </div>
    </div>
  );
}

function useStallDiagnosisRunner() {
  const s = useStallNumericFields();
  const [result, setResult] = useState<StallDiagnosisResponseDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const diagnoseMutation = useMutation({
    mutationFn: runStallDiagnosis,
    onSuccess: (res) => {
      setResult(res);
      setErrorMessage(null);
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : "Could not run stall diagnosis.");
    },
  });
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      diagnoseMutation.mutate({
        lockedShape: s.lockedShape,
        daysSinceStallDetected: Math.max(0, Number(s.daysStalled) || 0),
        previousTwoWeekImpressions: Math.max(0, Number(s.prevImp) || 0),
        previousTwoWeekFollows: Math.max(0, Number(s.prevFol) || 0),
        currentTwoWeekImpressions: Math.max(0, Number(s.currImp) || 0),
        currentTwoWeekFollows: Math.max(0, Number(s.currFol) || 0),
        newTopicTests: s.topicTests.map(({ topic, postCount, medianViews, succeeded }) => ({
          topic,
          postCount,
          medianViews,
          succeeded,
        })),
        viewsStalled: s.viewsStalled,
      });
    },
    [diagnoseMutation, s],
  );
  return { s, result, errorMessage, isPending: diagnoseMutation.isPending, onSubmit };
}

function StallSectionHeader({ onDiagnoseWithAgent }: { readonly onDiagnoseWithAgent: () => void }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Controlled Stall Diagnosis (Ch 13 · 1-Variable / 3-Topic Gate)
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Wait 7d -&gt; lock shape -&gt; test 3 fresh topics before changing shape.
        </p>
      </div>
      <Button
        className={BTN_PRIMARY}
        data-testid="lab-stall-ask-agent-btn"
        onClick={onDiagnoseWithAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Diagnose My Account with Agent</span>
      </Button>
    </div>
  );
}

export function LabStallSection({
  matrixData,
}: {
  readonly matrixData: MatrixResponseDto | undefined;
}) {
  const { askAgent } = useAskAgent();
  const { s, result, errorMessage, isPending, onSubmit } = useStallDiagnosisRunner();
  const handleDiagnoseWithAgent = useCallback(() => {
    askAgent(
      buildLabDiagnoseAgentPrompt("repair", "Account Stall & Repair Diagnosis", {
        lockedShape: s.lockedShape,
        daysStalled: s.daysStalled,
        viewsStalled: s.viewsStalled,
        topicTestsCount: s.topicTests.length,
      }),
    );
  }, [askAgent, s.daysStalled, s.lockedShape, s.topicTests.length, s.viewsStalled]);
  return (
    <div className="space-y-5">
      <FormatTopicHeatmap matrixData={matrixData} />
      <section className={`${PORCELAIN_CARD} space-y-4 p-5`}>
        <StallSectionHeader onDiagnoseWithAgent={handleDiagnoseWithAgent} />
        <form className="space-y-4" onSubmit={onSubmit}>
          <StallTopRow s={s} />
          <StallTwoWeekRow s={s} />
          <StallTopicTestAdder
            onAdd={s.onAddTest}
            onRemove={s.onRemoveTest}
            topicTests={s.topicTests}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {errorMessage === null ? (
              <span className="text-[12px] text-[#475569]">
                Leading indicator: Follows per 1M impressions decay (&gt;30%).
              </span>
            ) : (
              <output className="text-[12px] font-semibold text-[#b31623]" role="alert">
                {errorMessage}
              </output>
            )}
            <Button className={BTN_PRIMARY} disabled={isPending} type="submit">
              {isPending ? "Evaluating…" : "Evaluate Stall Diagnosis"}
            </Button>
          </div>
        </form>
        {result === null ? null : <StallResultBox result={result} />}
      </section>
    </div>
  );
}
