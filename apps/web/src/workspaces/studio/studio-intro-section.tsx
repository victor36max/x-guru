import type { FourLineIntroValidation, IntroSlotValidation } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  ArrowRightIcon,
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  ClockIcon,
  CopyIcon,
  FIELD_DESC_PORCELAIN,
  FormStatusLine,
  LockIcon,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  RefreshIcon,
} from "../../components/ui";
import type { IntroVersionDto } from "../../lib";
import { IntroVarianceHistoryCard } from "./studio-intro-history";
import { useIntroStudioController } from "./studio-intro-hooks";
import { formatMmSs } from "./studio-state";

export const INTRO_LOCK_SECONDS = 600;

const SLOT_PILL_CLASSES: Record<IntroSlotValidation["status"], string> = {
  pass: "rounded-full border border-[#22b14c] bg-[#ecfdf1] px-2 py-0.5 text-[11px] font-bold text-[#125c28]",
  warn: "rounded-full border border-[#b45309] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-bold text-[#92400e]",
  fail: "rounded-full border border-[#e21d2d] bg-[#fef2f2] px-2 py-0.5 text-[11px] font-bold text-[#b31623]",
};

const SLOT_STATUS_LABELS: Record<IntroSlotValidation["status"], string> = {
  pass: "Pass",
  warn: "Tighten",
  fail: "Needs Fix",
};

interface IntroSlotFieldProps {
  readonly name: string;
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly disabled: boolean;
  readonly validation: IntroSlotValidation;
  readonly extraBadge?: string;
  readonly onChange: (value: string) => void;
}

function IntroSlotField(p: IntroSlotFieldProps) {
  return (
    <div className="rounded-[6px] border border-[#cbd5e1] bg-white p-3.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-[#0f172a]">{p.label}</span>
        <div className="flex items-center gap-1.5">
          {p.extraBadge === undefined ? null : (
            <span className="tnum rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
              {p.extraBadge}
            </span>
          )}
          <span className={SLOT_PILL_CLASSES[p.validation.status]}>
            {SLOT_STATUS_LABELS[p.validation.status]}
          </span>
        </div>
      </div>
      <Field className="space-y-1" name={p.name}>
        <FieldLabel className="sr-only">{p.label}</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          disabled={p.disabled}
          onValueChange={p.onChange}
          placeholder={p.placeholder}
          value={p.value}
        />
        {p.validation.issues.length === 0 ? null : (
          <FieldDescription className={FIELD_DESC_PORCELAIN}>
            {p.validation.issues.join(" ")}
          </FieldDescription>
        )}
      </Field>
    </div>
  );
}

interface IntroTimerHeaderProps {
  readonly remainingSec: number;
  readonly isLocked: boolean;
  readonly timerRunning: boolean;
  readonly onStart: () => void;
  readonly onReset: () => void;
}

function IntroTimerHeader(p: IntroTimerHeaderProps) {
  const pillCls = p.isLocked
    ? "tnum inline-flex items-center gap-1.5 rounded-full border border-[#e21d2d] bg-[#fef2f2] px-3 py-1 text-[13px] font-bold text-[#b31623]"
    : p.timerRunning
      ? "tnum inline-flex items-center gap-1.5 rounded-full border border-[#1e5bff] bg-[#eff4ff] px-3 py-1 text-[13px] font-bold text-[#1548cc]"
      : "tnum inline-flex items-center gap-1.5 rounded-full border border-[#cbd5e1] bg-white px-3 py-1 text-[13px] font-bold text-[#0f172a]";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h2 className="text-[15px] font-bold text-[#0f172a]">
          4-Line Intro Studio (Ch 4 · Hard 10:00 Lock)
        </h2>
        <p className="mt-0.5 text-[12px] text-[#475569]">
          Give it ten minutes. In minute eleven you start improving it and ruin it.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className={pillCls} data-testid="intro-lock-timer">
          {p.isLocked ? (
            <LockIcon className="h-3.5 w-3.5" />
          ) : (
            <ClockIcon className="h-3.5 w-3.5" />
          )}
          <span>{formatMmSs(p.remainingSec)}</span>
        </span>
        {p.isLocked ? (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onReset}>
            <RefreshIcon className="h-3.5 w-3.5" />
            <span>Start New 10:00 Run</span>
          </Button>
        ) : p.timerRunning ? (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onReset}>
            Reset
          </Button>
        ) : (
          <Button className={BTN_PRIMARY} onClick={p.onStart}>
            Start 10:00 Timer
          </Button>
        )}
      </div>
    </div>
  );
}

interface IntroSlotsBodyProps {
  readonly isLocked: boolean;
  readonly line1: string;
  readonly line2: string;
  readonly line3: string;
  readonly line4: string;
  readonly validation: FourLineIntroValidation;
  readonly setLine1: (v: string) => void;
  readonly setLine2: (v: string) => void;
  readonly setLine3: (v: string) => void;
  readonly setLine4: (v: string) => void;
}

function IntroLockedBanner() {
  return (
    <div
      className="rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-4 py-3 text-[13px] font-semibold text-[#b31623]"
      data-testid="intro-locked-banner"
      role="alert"
    >
      10:00 timer expired — editor locked so minute 11 cannot polish away the splinter. Save and
      ship this version, or start a new 10:00 run.
    </div>
  );
}

function IntroSlotsBody(p: IntroSlotsBodyProps) {
  return (
    <div className="space-y-3 p-5">
      {p.isLocked ? <IntroLockedBanner /> : null}
      <IntroSlotField
        disabled={p.isLocked}
        label="Line 1 · Concrete fact with a number"
        name="introLine1"
        onChange={p.setLine1}
        placeholder="I'm 29"
        validation={p.validation.slots[0]}
        value={p.line1}
      />
      <IntroSlotField
        disabled={p.isLocked}
        extraBadge={`${String(p.validation.line2WordCount)} words`}
        label="Line 2 · Two-word role"
        name="introLine2"
        onChange={p.setLine2}
        placeholder="Solo founder"
        validation={p.validation.slots[1]}
        value={p.line2}
      />
      <IntroSlotField
        disabled={p.isLocked}
        extraBadge={p.validation.hasSplinter ? "Splinter detected" : "Add splinter"}
        label="Line 3 · What you're doing + honest splinter"
        name="introLine3"
        onChange={p.setLine3}
        placeholder="Learning to code between 3 and 5 am because Tuesdays are quiet"
        validation={p.validation.slots[2]}
        value={p.line3}
      />
      <IntroSlotField
        disabled={p.isLocked}
        label="Line 4 · Specific people you want to meet"
        name="introLine4"
        onChange={p.setLine4}
        placeholder="Looking for people who changed careers after 25"
        validation={p.validation.slots[3]}
        value={p.line4}
      />
    </div>
  );
}

interface IntroFooterProps {
  readonly totalWordCount: number;
  readonly valid: boolean;
  readonly savedNotice: string | null;
  readonly errorMessage: string | null;
  readonly combinedEmpty: boolean;
  readonly createPending: boolean;
  readonly onCopy: () => void;
  readonly onSave: () => void;
  readonly onShip: () => void;
}

function IntroFooter(p: IntroFooterProps) {
  const idle = `${String(p.totalWordCount)} total words · ${p.valid ? "Ready to save & ship" : "Resolve flagged slots"}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
      <FormStatusLine
        errorMessage={p.errorMessage}
        idleMessage={idle}
        savedMessage={p.savedNotice}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.combinedEmpty} onClick={p.onCopy}>
          <CopyIcon className="h-3.5 w-3.5" />
          <span>Copy 4 Lines</span>
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.createPending} onClick={p.onSave}>
          {p.createPending ? "Saving…" : "Save Version"}
        </Button>
        <Button className={BTN_PRIMARY} disabled={p.combinedEmpty} onClick={p.onShip}>
          <span>Ship in Composer</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export interface StudioIntroSectionProps {
  readonly versions: readonly IntroVersionDto[];
  readonly initialLockSeconds?: number;
  readonly onSendIntroToComposer: (body: string) => void;
}

export function StudioIntroSection({
  versions,
  initialLockSeconds = INTRO_LOCK_SECONDS,
  onSendIntroToComposer,
}: StudioIntroSectionProps) {
  const s = useIntroStudioController(versions.length, initialLockSeconds, onSendIntroToComposer);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className={PORCELAIN_CARD} data-testid="intro-studio-card">
        <IntroTimerHeader
          isLocked={s.timer.isLocked}
          onReset={s.timer.reset}
          onStart={s.timer.start}
          remainingSec={s.timer.remainingSec}
          timerRunning={s.timer.timerRunning}
        />
        <IntroSlotsBody
          isLocked={s.timer.isLocked}
          line1={s.line1}
          line2={s.line2}
          line3={s.line3}
          line4={s.line4}
          setLine1={s.setLine1}
          setLine2={s.setLine2}
          setLine3={s.setLine3}
          setLine4={s.setLine4}
          validation={s.validation}
        />
        <IntroFooter
          combinedEmpty={s.combinedText.length === 0}
          createPending={s.createPending}
          errorMessage={s.errorMessage}
          onCopy={s.handleCopy}
          onSave={s.handleSave}
          onShip={s.handleShip}
          savedNotice={s.savedNotice}
          totalWordCount={s.validation.totalWordCount}
          valid={s.validation.valid}
        />
      </section>
      <IntroVarianceHistoryCard
        onLoadToComposer={onSendIntroToComposer}
        onPin={s.handlePin}
        pinPending={s.pinPending}
        versions={versions}
      />
    </div>
  );
}
