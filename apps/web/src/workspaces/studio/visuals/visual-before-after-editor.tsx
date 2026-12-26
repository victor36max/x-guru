import type { BeforeAfterChartSpec, BeforeAfterPanel } from "@x-guru/charts";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { useCallback, useState } from "react";
import { FIELD_LABEL_PORCELAIN, PORCELAIN_INPUT, PORCELAIN_TEXTAREA } from "../../../components/ui";

function useBeforeAfterSideHandlers(
  panel: BeforeAfterPanel,
  onChange: (next: BeforeAfterPanel) => void,
) {
  const [pointsRaw, setPointsRaw] = useState(() => panel.points.join("\n"));
  const handleDate = useCallback(
    (date: string) => {
      onChange({ ...panel, date });
    },
    [onChange, panel],
  );
  const handleHeadline = useCallback(
    (headline: string) => {
      onChange({ ...panel, headline });
    },
    [onChange, panel],
  );
  const handlePoints = useCallback(
    (v: string) => {
      setPointsRaw(v);
      onChange({
        ...panel,
        points: v
          .split(/\r?\n/u)
          .map((l) => l.trim())
          .filter((l) => l.length > 0),
      });
    },
    [onChange, panel],
  );
  return { pointsRaw, handleDate, handleHeadline, handlePoints };
}

function BeforeAfterSideEditor({
  sideLabel,
  panel,
  onChange,
}: {
  readonly sideLabel: string;
  readonly panel: BeforeAfterPanel;
  readonly onChange: (next: BeforeAfterPanel) => void;
}) {
  const h = useBeforeAfterSideHandlers(panel, onChange);
  return (
    <div className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white p-3">
      <p className="text-[12px] font-bold text-[#0f172a]">{sideLabel} Panel</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>{sideLabel} Date</FieldLabel>
          <Input className={PORCELAIN_INPUT} onValueChange={h.handleDate} value={panel.date} />
        </Field>
        <Field className="space-y-1 sm:col-span-2">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>{sideLabel} Headline</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleHeadline}
            value={panel.headline}
          />
        </Field>
      </div>
      <Field className="space-y-1">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>{sideLabel} Bullet Points</FieldLabel>
        <Textarea
          className={`${PORCELAIN_TEXTAREA} min-h-[72px]`}
          onValueChange={h.handlePoints}
          value={h.pointsRaw}
        />
      </Field>
    </div>
  );
}

function useBeforeAfterHandlers(
  spec: BeforeAfterChartSpec,
  onChange: (next: BeforeAfterChartSpec) => void,
) {
  const handleBefore = useCallback(
    (before: BeforeAfterPanel) => {
      onChange({ ...spec, before });
    },
    [onChange, spec],
  );
  const handleAfter = useCallback(
    (after: BeforeAfterPanel) => {
      onChange({ ...spec, after });
    },
    [onChange, spec],
  );
  const handleDelta = useCallback(
    (deltaBadge: string) => {
      onChange({ ...spec, deltaBadge });
    },
    [onChange, spec],
  );
  const handleTakeaway = useCallback(
    (takeaway: string) => {
      onChange({ ...spec, takeaway });
    },
    [onChange, spec],
  );
  return { handleBefore, handleAfter, handleDelta, handleTakeaway };
}

export function BeforeAfterEditor({
  spec,
  onChange,
}: {
  readonly spec: BeforeAfterChartSpec;
  readonly onChange: (next: BeforeAfterChartSpec) => void;
}) {
  const h = useBeforeAfterHandlers(spec, onChange);
  return (
    <div className="space-y-2.5">
      <BeforeAfterSideEditor onChange={h.handleBefore} panel={spec.before} sideLabel="Before" />
      <BeforeAfterSideEditor onChange={h.handleAfter} panel={spec.after} sideLabel="After" />
      <div className="grid gap-2 sm:grid-cols-2">
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Delta Badge</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleDelta}
            value={spec.deltaBadge ?? ""}
          />
        </Field>
        <Field className="space-y-1">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Bottom Takeaway</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={h.handleTakeaway}
            value={spec.takeaway ?? ""}
          />
        </Field>
      </div>
    </div>
  );
}
