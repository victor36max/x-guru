import { PLAN_TIERS, type PlanTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback } from "react";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PORCELAIN_TEXTAREA,
  SelectField,
} from "../../components/ui";
import { formatPlanLabel, splitPastedPosts } from "../../lib";
import {
  type CalibrationStepImportProps,
  buildManualOutcome,
  useImportMutations,
} from "./calibration-import-hooks";
import { XApiImportPanel } from "./calibration-xapi-panel";

export type {
  CalibrationImportOutcome,
  CalibrationStepImportProps,
} from "./calibration-import-hooks";

const PLAN_ITEMS = PLAN_TIERS.map((tier) => ({ value: tier, label: formatPlanLabel(tier) }));
const isPlanTier = (v: string): v is PlanTier => (PLAN_TIERS as readonly string[]).includes(v);

interface BaselineGridProps {
  readonly handle: string;
  readonly planTier: PlanTier;
  readonly followerCount: string;
  readonly bio: string;
  readonly onHandleChange: (v: string) => void;
  readonly onPlanSelect: (v: string | null) => void;
  readonly onFollowerCountChange: (v: string) => void;
  readonly onBioChange: (v: string) => void;
}

function BaselineInputsGrid(p: BaselineGridProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Field className="space-y-1.5" name="calHandle">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>X Handle</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onHandleChange}
            placeholder="victor36max_"
            value={p.handle}
          />
        </Field>
        <SelectField
          items={PLAN_ITEMS}
          label="Current X Plan"
          onValueChange={p.onPlanSelect}
          value={p.planTier}
        />
        <Field className="space-y-1.5" name="calFollowers">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Current Followers</FieldLabel>
          <Input
            className={`${PORCELAIN_INPUT} tnum`}
            min={0}
            onValueChange={p.onFollowerCountChange}
            type="number"
            value={p.followerCount}
          />
        </Field>
      </div>
      <Field className="space-y-1.5" name="calBio">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Current Bio (for 2-Second Profile Match)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={p.onBioChange}
          placeholder="Paste your current X bio…"
          rows={2}
          value={p.bio}
        />
      </Field>
    </>
  );
}

function ManualPasteBox({
  pastedPostsText,
  onPastedPostsChange,
}: {
  readonly pastedPostsText: string;
  readonly onPastedPostsChange: (v: string) => void;
}) {
  const pastedCount = splitPastedPosts(pastedPostsText).length;
  return (
    <div className="space-y-3 rounded-[6px] border border-[#cbd5e1] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold text-[#0f172a]">
          Option A · Manual Paste or Skip (0 X API Calls)
        </h3>
        <span className="tnum shrink-0 whitespace-nowrap rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
          {String(pastedCount)} / 10 posts
        </span>
      </div>
      <Field className="space-y-1.5" name="manualPosts">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>
          Paste up to 10 recent original posts (separate with blank lines)
        </FieldLabel>
        <Textarea
          className={PORCELAIN_TEXTAREA}
          onValueChange={onPastedPostsChange}
          placeholder={
            "Excited to share our v2 launch today!\n\nMy $12 coffee experiment taught me why 70% of posts stay quiet."
          }
          rows={5}
          value={pastedPostsText}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Works 100% offline with X API OFF.
        </FieldDescription>
      </Field>
    </div>
  );
}

function useImportHandlers(props: CalibrationStepImportProps) {
  const a = useImportMutations(props);
  const { onPlanTierChange } = props;
  const onPlanSelect = useCallback(
    (next: string | null) => {
      if (next !== null && isPlanTier(next)) {
        onPlanTierChange(next);
      }
    },
    [onPlanTierChange],
  );
  const onEnable = useCallback(() => {
    a.enableMutation.mutate();
  }, [a.enableMutation]);
  const onPreview = useCallback(() => {
    const clean = props.handle.trim().replace(/^@+/u, "");
    if (clean.length === 0) {
      a.setImportError("Enter your X handle before previewing the 2-call import.");
      return;
    }
    a.setImportError(null);
    a.estimateMutation.mutate(clean);
  }, [a, props.handle]);
  const onRunSync = useCallback(() => {
    const clean = props.handle.trim().replace(/^@+/u, "");
    if (clean.length === 0) {
      a.setImportError("Enter your X handle before running the 2-call import.");
      return;
    }
    a.setImportError(null);
    a.syncMutation.mutate(clean);
  }, [a, props.handle]);
  const onManualContinue = useCallback(() => {
    props.onCompleteStep(buildManualOutcome(props, true));
  }, [props]);
  const onSkipFresh = useCallback(() => {
    props.onCompleteStep(buildManualOutcome(props, false));
  }, [props]);
  return { a, onPlanSelect, onEnable, onPreview, onRunSync, onManualContinue, onSkipFresh };
}

function ImportStepFooter({
  onSkipFresh,
  onManualContinue,
}: {
  readonly onSkipFresh: () => void;
  readonly onManualContinue: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <Button className={BTN_PORCELAIN_SECONDARY} onClick={onSkipFresh}>
        Skip Import (Starting Fresh)
      </Button>
      <Button className={BTN_PRIMARY} onClick={onManualContinue}>
        <span>Continue to S vs F Audit</span>
        <ArrowRightIcon className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

export function CalibrationStepImport(props: CalibrationStepImportProps) {
  const h = useImportHandlers(props);

  return (
    <section className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          Step 1 · Account Baseline &amp; Post Import
        </h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Import via 2 previewed X API calls, or paste / skip 100% offline.
        </p>
      </div>
      <div className="space-y-5 p-5">
        <BaselineInputsGrid
          bio={props.bio}
          followerCount={props.followerCount}
          handle={props.handle}
          onBioChange={props.onBioChange}
          onFollowerCountChange={props.onFollowerCountChange}
          onHandleChange={props.onHandleChange}
          onPlanSelect={h.onPlanSelect}
          planTier={props.planTier}
        />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ManualPasteBox
            onPastedPostsChange={props.onPastedPostsChange}
            pastedPostsText={props.pastedPostsText}
          />
          <XApiImportPanel
            enablePending={h.a.enableMutation.isPending}
            estimate={h.a.estimate}
            estimatePending={h.a.estimateMutation.isPending}
            importError={h.a.importError}
            importNotice={h.a.importNotice}
            onEnable={h.onEnable}
            onPreview={h.onPreview}
            onRunSync={h.onRunSync}
            syncPending={h.a.syncMutation.isPending}
            xApiEnabled={props.xApiEnabled}
          />
        </div>
      </div>
      <ImportStepFooter onManualContinue={h.onManualContinue} onSkipFresh={h.onSkipFresh} />
    </section>
  );
}
