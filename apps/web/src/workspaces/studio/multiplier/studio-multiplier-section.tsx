import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useMemo } from "react";
import {
  BTN_PRIMARY,
  ENAMEL_CARD,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SelectField,
  type SelectOption,
  SparkleAgentIcon,
} from "../../../components/ui";
import { type PostDto, buildMultiplierAgentPrompt, useAskAgent } from "../../../lib";
import type { StudioDraftState } from "../studio-state";
import { DelayedSelfQuoteSection, PivotBriefCard } from "./multiplier-cards";
import { SHAPE_OPTIONS, useMultiplierController } from "./multiplier-hooks";

type MultCtrl = ReturnType<typeof useMultiplierController>;

function MultiplierSourceFields({ ctrl }: { readonly ctrl: MultCtrl }) {
  const sourceOptions: SelectOption[] = useMemo(
    () => [
      { value: "__custom__", label: "Custom Idea / Current Composer Draft" },
      ...ctrl.publishedPosts.map((p) => ({
        value: p.id,
        label: `${p.body.split("\n")[0]?.slice(0, 56) ?? "Published Post"} (${String(p.views)} views)`,
      })),
    ],
    [ctrl.publishedPosts],
  );
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          items={sourceOptions}
          label="Source Post or Idea"
          onValueChange={ctrl.handleSelectSource}
          value={ctrl.sourcePostId}
        />
        <SelectField
          items={SHAPE_OPTIONS}
          label="Original Shape"
          onValueChange={ctrl.handleShapeChange}
          value={ctrl.currentShape}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Source Idea Title</FieldLabel>
          <Input className={PORCELAIN_INPUT} onValueChange={ctrl.setTitle} value={ctrl.title} />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Original Person / Audience</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={ctrl.setCurrentPerson}
            placeholder="e.g. solo founders, new parents"
            value={ctrl.currentPerson}
          />
        </Field>
      </div>
    </>
  );
}

function MultiplierFormCard({ ctrl }: { readonly ctrl: MultCtrl }) {
  return (
    <section className={`${PORCELAIN_CARD} space-y-4 p-4`}>
      <MultiplierSourceFields ctrl={ctrl} />
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Core Idea / Lived Takeaway</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} min-h-[80px]`}
          onValueChange={ctrl.setCoreIdea}
          value={ctrl.coreIdea}
        />
      </Field>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Disagreement Harvester — Best Reader Comment to Answer in Public
        </FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} min-h-[72px]`}
          onValueChange={ctrl.setBestComment}
          placeholder='Paste the sharpest disagreement or correction (e.g. "Local SQLite breaks with two writers.")'
          value={ctrl.bestComment}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Feeds directly into Pivot #5 (Answer the best comment).
        </FieldDescription>
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button className={BTN_PRIMARY} disabled={ctrl.pending} onClick={ctrl.handleGenerate}>
          {ctrl.pending ? "Generating 5 Briefs…" : "Generate 5 Derivative Briefs"}
        </Button>
        {ctrl.statusMessage === null ? null : (
          <output className="text-[12px] font-semibold text-[#125c28]">{ctrl.statusMessage}</output>
        )}
        {ctrl.errorMessage === null ? null : (
          <output className="text-[12px] font-semibold text-[#b31623]" role="alert">
            {ctrl.errorMessage}
          </output>
        )}
      </div>
      <div
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
        data-testid="multiplier-pivots-grid"
      >
        {ctrl.pivots.map((pivot) => (
          <PivotBriefCard key={pivot.kind} onDraftPivot={ctrl.handleDraftPivot} pivot={pivot} />
        ))}
      </div>
    </section>
  );
}

function MultiplierHeaderCard({
  onMultiplyWithAgent,
}: {
  readonly onMultiplyWithAgent: () => void;
}) {
  return (
    <section className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-3 p-4`}>
      <div>
        <h2 className="text-[16px] font-bold text-[#f8fafc]">
          1-to-5 Idea Multiplier &amp; Disagreement Harvester (Ch 12)
        </h2>
        <p className="text-[12px] text-[#94a3b8]">
          Beginners throw good ideas away after one post like paper cups. Turn 1 proven idea into 5
          human-writable angles.
        </p>
      </div>
      <Button
        className={BTN_PRIMARY}
        data-testid="multiplier-ask-agent-btn"
        onClick={onMultiplyWithAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Multiply with Agent</span>
      </Button>
    </section>
  );
}

export function StudioMultiplierSection({
  allPosts,
  currentDraftBody,
  nowMs,
  onLoadDerivative,
}: {
  readonly allPosts: readonly PostDto[];
  readonly currentDraftBody: string;
  readonly nowMs: number;
  readonly onLoadDerivative: (patch: Partial<StudioDraftState>, message: string) => void;
}) {
  const { askAgent } = useAskAgent();
  const ctrl = useMultiplierController(allPosts, currentDraftBody, nowMs, onLoadDerivative);
  const handleMultiplyWithAgent = useCallback(() => {
    const selectedPost = ctrl.publishedPosts.find((p) => p.id === ctrl.sourcePostId);
    askAgent(
      buildMultiplierAgentPrompt({
        postId: selectedPost?.id,
        title: ctrl.title,
        coreIdea: ctrl.coreIdea,
        currentPerson: ctrl.currentPerson,
        currentShape: ctrl.currentShape,
        bestComment: ctrl.bestComment,
        conversationId: selectedPost?.xPostId ?? null,
      }),
    );
  }, [askAgent, ctrl]);
  return (
    <div className="space-y-4" data-testid="multiplier-section">
      <MultiplierHeaderCard onMultiplyWithAgent={handleMultiplyWithAgent} />
      <MultiplierFormCard ctrl={ctrl} />
      <DelayedSelfQuoteSection
        candidates={ctrl.selfQuoteCandidates}
        isError={ctrl.selfQuoteError}
        isLoading={ctrl.selfQuoteLoading}
        nowMs={nowMs}
        onDraftSelfQuote={ctrl.handleDraftSelfQuote}
        onRetry={ctrl.handleRetrySelfQuote}
      />
    </div>
  );
}
