import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { SyntheticEvent } from "react";
import {
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  PORCELAIN_INPUT,
  PlusIcon,
  SKELETON_ENAMEL,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type DailySprintDto,
  type LiveSnapshotDto,
  formatCountdownMs,
} from "../../lib";

function TelemetryTile({
  label,
  value,
  hint,
}: {
  readonly label: string;
  readonly value: string;
  readonly hint: string;
}) {
  return (
    <div className="rounded-[6px] border border-[#24345e] bg-[#080e24] p-3">
      <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94a3b8] uppercase">
        {label}
      </p>
      <p className="tnum mt-1 text-[20px] font-bold leading-[1.2] text-[#f8fafc]">{value}</p>
      <p className="tnum mt-1 text-[12px] text-[#94a3b8]">{hint}</p>
    </div>
  );
}

interface GuardrailsProps {
  readonly live: LiveSnapshotDto | undefined;
  readonly nowMs: number;
  readonly expiredScratchCount: number;
  readonly selfQuoteDueCount: number;
  readonly isLoading: boolean;
}

function GuardrailsGrid({
  live,
  nowMs,
  expiredScratchCount,
  selfQuoteDueCount,
}: Omit<GuardrailsProps, "isLoading">) {
  const active = live?.activeAuditions[0];
  const remaining =
    active === undefined ? 0 : Math.max(0, Date.parse(active.auditionEndsAt) - nowMs);
  const capHint =
    live?.dailyReplyCap.capStatus === "friction"
      ? "Hard cap active"
      : live?.dailyReplyCap.capStatus === "amber"
        ? "Near 80/day cap"
        : "Pace healthy";
  return (
    <div className="mt-3 grid grid-cols-2 gap-3">
      <TelemetryTile
        hint={active === undefined ? "Post when free 2h" : `${String(active.views)} / 200 views`}
        label="2h Audition"
        value={active === undefined ? "Idle" : formatCountdownMs(remaining)}
      />
      <TelemetryTile
        hint={capHint}
        label="Reply Cap"
        value={`${String(live?.dailyReplyCap.count ?? 0)} / 80`}
      />
      <TelemetryTile
        hint="Ship-or-Trash due"
        label="24h Scratchpad"
        value={String(expiredScratchCount)}
      />
      <TelemetryTile
        hint="Ready to resurface"
        label="Day +4–7 Quotes"
        value={String(selfQuoteDueCount)}
      />
    </div>
  );
}

export function TodayGuardrailsCard(props: GuardrailsProps) {
  return (
    <section aria-label="Live Guardrail Telemetry" className={`${ENAMEL_CARD} p-4`}>
      <h2 className="text-[15px] font-bold text-[#f8fafc]">Live Guardrails</h2>
      {props.isLoading ? (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className={`h-20 ${SKELETON_ENAMEL}`} />
          <div className={`h-20 ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <GuardrailsGrid
          expiredScratchCount={props.expiredScratchCount}
          live={props.live}
          nowMs={props.nowMs}
          selfQuoteDueCount={props.selfQuoteDueCount}
        />
      )}
    </section>
  );
}

function TomorrowLinesList({ lines }: { readonly lines: readonly string[] }) {
  if (lines.length === 0) {
    return (
      <p className="mt-2.5 text-[13px] leading-[1.5] text-[#94a3b8]">
        Capture 3 raw lines from real life today so tomorrow never starts on a blank page.
      </p>
    );
  }
  return (
    <ul className="mt-3 space-y-2">
      {lines.map((line) => (
        <li
          key={line}
          className="rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[13px] leading-[1.45] text-[#dbe4f5]"
        >
          {line}
        </li>
      ))}
    </ul>
  );
}

interface TomorrowCardProps {
  readonly lines: readonly string[];
  readonly lineDraft: string;
  readonly lineError: string | null;
  readonly isPending: boolean;
  readonly onDraftChange: (value: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function TomorrowLinesCard(props: TomorrowCardProps) {
  return (
    <section aria-label="Tomorrow's 3 Lines" className={`${ENAMEL_CARD} p-4`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Tomorrow&apos;s 3 Lines</h2>
        <span className="tnum text-[12px] font-semibold text-[#94a3b8]">
          {String(props.lines.length)} / 3
        </span>
      </div>
      <TomorrowLinesList lines={props.lines} />
      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={props.onSubmit}>
        <Field className="min-w-0 flex-1" invalid={props.lineError !== null}>
          <FieldLabel className="sr-only">Line for tomorrow</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={props.onDraftChange}
            placeholder="Add one specific detail from today…"
            value={props.lineDraft}
          />
          {props.lineError === null ? null : (
            <FieldError className="mt-1 text-[12px] font-semibold text-[#fcc2c7]" match>
              {props.lineError}
            </FieldError>
          )}
        </Field>
        <Button className={BTN_PRIMARY} disabled={props.isPending} type="submit">
          <PlusIcon className="h-3.5 w-3.5" />
          <span>Add</span>
        </Button>
      </form>
    </section>
  );
}

interface AnchorCardProps {
  readonly profile: AccountProfileDto | undefined;
  readonly sprint: DailySprintDto | undefined;
  readonly isPending: boolean;
  readonly onToggleAnchor: (checked: CheckedState) => void;
}

export function OfflineAnchorCard({ profile, sprint, isPending, onToggleAnchor }: AnchorCardProps) {
  const anchorText =
    profile === undefined || profile.offlineAnchor.trim().length === 0
      ? "No offline anchor configured yet. Set a concrete post-sprint boundary in Settings."
      : profile.offlineAnchor;
  return (
    <section aria-label="Offline Grounding Anchor" className={`${ENAMEL_CARD} p-4`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Offline Grounding Anchor</h2>
        <Link className="text-[12px] font-semibold text-[#80a4ff] hover:text-white" to="/settings">
          Edit
        </Link>
      </div>
      <p className="mt-2 text-[13px] leading-[1.5] text-[#dbe4f5]">{anchorText}</p>
      {sprint === undefined ? null : (
        <CheckboxField
          checked={sprint.offlineAnchorCompleted}
          className="mt-3 flex items-start gap-2.5"
          disabled={isPending}
          label="60 minutes done — stepped away from X today"
          onCheckedChange={onToggleAnchor}
          surface="enamel"
        />
      )}
    </section>
  );
}
