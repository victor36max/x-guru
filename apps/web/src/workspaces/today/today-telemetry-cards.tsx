import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { SyntheticEvent } from "react";
import { useCallback } from "react";
import {
  BTN_PRIMARY,
  CheckboxField,
  ENAMEL_CARD,
  PORCELAIN_INPUT,
  PlusIcon,
  SKELETON_ENAMEL,
  TrashIcon,
} from "../../components/ui";
import type { AccountProfileDto, DailySprintDto } from "../../lib";

function TomorrowLineItem({
  line,
  index,
  isPending,
  onRemove,
}: {
  readonly line: string;
  readonly index: number;
  readonly isPending: boolean;
  readonly onRemove: (index: number) => void;
}) {
  const handleRemove = useCallback(() => {
    onRemove(index);
  }, [index, onRemove]);

  return (
    <li className="flex items-start justify-between gap-2 rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[13px] leading-[1.45] text-[#dbe4f5]">
      <span className="min-w-0 flex-1">{line}</span>
      <Button
        aria-label={`Remove line: ${line}`}
        className="shrink-0 rounded-[4px] p-1 text-[#94a3b8] transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45 data-disabled:cursor-not-allowed data-disabled:opacity-45"
        disabled={isPending}
        focusableWhenDisabled
        onClick={handleRemove}
      >
        <TrashIcon className="h-3.5 w-3.5" />
      </Button>
    </li>
  );
}

interface TomorrowCardProps {
  readonly lines: readonly string[];
  readonly lineDraft: string;
  readonly lineError: string | null;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly onDraftChange: (value: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
  readonly onRemoveLine: (index: number) => void;
}

function TomorrowLinesContent(props: Omit<TomorrowCardProps, "isLoading">) {
  return (
    <>
      {props.lines.length === 0 ? (
        <p className="mt-2.5 text-[13px] leading-[1.5] text-[#94a3b8]">
          Capture 3 raw lines from real life today so tomorrow never starts on a blank page.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {props.lines.map((line, index) => (
            <TomorrowLineItem
              key={`${String(index)}-${line}`}
              index={index}
              isPending={props.isPending}
              line={line}
              onRemove={props.onRemoveLine}
            />
          ))}
        </ul>
      )}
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
        <Button
          className={BTN_PRIMARY}
          disabled={props.isPending}
          focusableWhenDisabled
          type="submit"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>Add</span>
        </Button>
      </form>
    </>
  );
}

export function TomorrowLinesCard(props: TomorrowCardProps) {
  return (
    <section
      aria-label="Tomorrow's 3 Lines"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="tomorrow-lines-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Tomorrow&apos;s 3 Lines</h2>
        {props.isLoading ? null : (
          <span className="tnum text-[12px] font-semibold text-[#94a3b8]">
            {String(props.lines.length)} / 3
          </span>
        )}
      </div>
      {props.isLoading ? (
        <div className="mt-3 space-y-2">
          <div className={`h-10 w-full ${SKELETON_ENAMEL}`} />
          <div className={`h-10 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <TomorrowLinesContent
          isPending={props.isPending}
          lineDraft={props.lineDraft}
          lineError={props.lineError}
          lines={props.lines}
          onDraftChange={props.onDraftChange}
          onRemoveLine={props.onRemoveLine}
          onSubmit={props.onSubmit}
        />
      )}
    </section>
  );
}

interface AnchorCardProps {
  readonly profile: AccountProfileDto | undefined;
  readonly sprint: DailySprintDto | undefined;
  readonly isLoading: boolean;
  readonly isPending: boolean;
  readonly onToggleAnchor: (checked: CheckedState) => void;
}

export function OfflineAnchorCard({
  profile,
  sprint,
  isLoading,
  isPending,
  onToggleAnchor,
}: AnchorCardProps) {
  const anchorText =
    profile === undefined || profile.offlineAnchor.trim().length === 0
      ? "No offline anchor configured yet. Set a concrete post-sprint boundary in Settings."
      : profile.offlineAnchor;
  return (
    <section
      aria-label="Offline Grounding Anchor"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="offline-anchor-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold text-[#f8fafc]">Offline Grounding Anchor</h2>
        <Link
          className="rounded-[4px] text-[12px] font-semibold text-[#80a4ff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          to="/settings"
        >
          Edit
        </Link>
      </div>
      {isLoading ? (
        <div className="mt-3 space-y-2">
          <div className={`h-10 w-full ${SKELETON_ENAMEL}`} />
          <div className={`h-6 w-3/4 ${SKELETON_ENAMEL}`} />
        </div>
      ) : (
        <>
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
        </>
      )}
    </section>
  );
}
