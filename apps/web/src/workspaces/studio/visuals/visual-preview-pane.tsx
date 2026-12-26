import { CHART_DIMENSION_PX, type ChartQaReport, type ChartSpec } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { useMemo } from "react";
import { BTN_PRIMARY, BTN_SECONDARY, CheckboxField, ENAMEL_CARD } from "../../../components/ui";

function PreviewStageFrame({
  svgDataUrl,
  title,
  watermark,
  mobilePreview,
}: {
  readonly svgDataUrl: string;
  readonly title: string;
  readonly watermark: string;
  readonly mobilePreview: boolean;
}) {
  return (
    <div className="flex justify-center rounded-[8px] border border-[#24345e] bg-[#080e24] p-3">
      <div
        className={
          mobilePreview
            ? "w-[310px] max-w-full rounded-[14px] border border-[#36497a] bg-[#0b1230] p-2.5"
            : "w-full max-w-[440px]"
        }
        data-testid={mobilePreview ? "ios-mobile-preview-frame" : "full-square-preview-frame"}
      >
        {mobilePreview ? (
          <div className="mb-2 flex items-center justify-between text-[11px] text-[#94a3b8]">
            <span className="font-bold text-[#f8fafc]">{watermark}</span>
            <span>iOS 390px Feed Card</span>
          </div>
        ) : null}
        <img
          alt={`${title} 2000 by 2000 chart preview`}
          className="aspect-square w-full rounded-[6px] border border-[#24345e] bg-[#0b1230] object-contain"
          data-testid="visual-canvas-svg-preview"
          src={svgDataUrl}
        />
        {mobilePreview ? (
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#94a3b8]">
            <span>Reply · Repost · Like</span>
            <span>Save / Share</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PreviewActionBar(props: {
  readonly qaOk: boolean;
  readonly exportPending: boolean;
  readonly savePending: boolean;
  readonly onExportPng: () => void;
  readonly onCopySvg: () => void;
  readonly onSaveAsset: () => void;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className={BTN_PRIMARY}
          disabled={!props.qaOk || props.exportPending}
          onClick={props.onExportPng}
        >
          {props.exportPending ? "Exporting 2000×2000 PNG…" : "Export 2,000×2,000px PNG"}
        </Button>
        <Button className={BTN_SECONDARY} onClick={props.onCopySvg}>
          Copy SVG
        </Button>
        <Button
          className={BTN_SECONDARY}
          disabled={!props.qaOk || props.savePending}
          onClick={props.onSaveAsset}
        >
          {props.savePending ? "Saving…" : "Save to Studio DB"}
        </Button>
      </div>
      {props.statusMessage === null ? null : (
        <output
          className="block rounded-[6px] border border-[#22b14c] bg-[#080e24] px-3 py-2 text-[12px] font-semibold text-[#86efac]"
          data-testid="visual-export-status"
        >
          {props.statusMessage}
        </output>
      )}
      {props.errorMessage === null ? null : (
        <output
          className="block rounded-[6px] border border-[#e21d2d] bg-[#080e24] px-3 py-2 text-[12px] font-semibold text-[#fcc2c7]"
          role="alert"
        >
          {props.errorMessage}
        </output>
      )}
    </>
  );
}

function PreviewQaSummary({
  qaReport,
  numericQaConfirmed,
  onNumericQaChange,
}: {
  readonly qaReport: ChartQaReport;
  readonly numericQaConfirmed: boolean;
  readonly onNumericQaChange: (checked: boolean | "indeterminate") => void;
}) {
  const numericCount = qaReport.numericItems.length;
  return (
    <div className="space-y-2 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#f8fafc]">Chart QA &amp; Numeric Audit</span>
        <span
          className={
            qaReport.ok ? "tnum font-bold text-[#86efac]" : "tnum font-bold text-[#fcc2c7]"
          }
        >
          {qaReport.ok ? "Ready · 2000×2000" : "Fix Errors"} · {String(numericCount)} numbers
          detected
        </span>
      </div>
      {qaReport.issues.length === 0 ? (
        <p className="text-[#94a3b8]">
          Watermark ({qaReport.normalizedWatermark}) and disclaimer verified. Double-check every
          number before posting (Ch 16).
        </p>
      ) : (
        <ul className="space-y-1 text-[#fde047]">
          {qaReport.issues.map((issue) => (
            <li key={`${issue.code}-${issue.message}`}>
              [{issue.severity.toUpperCase()}] {issue.message}
            </li>
          ))}
        </ul>
      )}
      {numericCount > 0 ? (
        <CheckboxField
          checked={numericQaConfirmed}
          className="flex items-start gap-2.5 rounded-[6px] border border-[#ffc20e]/60 bg-[#111b3e] p-2.5"
          description='~2% ("every 50th chart") numeric error rule — check every number, date, and label because your name is on it.'
          label={`Verify all ${String(numericCount)} numeric item(s) before shipping (Ch 16)`}
          onCheckedChange={onNumericQaChange}
          surface="enamel"
        />
      ) : null}
    </div>
  );
}

export interface VisualPreviewPaneProps {
  readonly svg: string;
  readonly spec: ChartSpec;
  readonly qaReport: ChartQaReport;
  readonly numericQaConfirmed: boolean;
  readonly onNumericQaChange: (checked: boolean | "indeterminate") => void;
  readonly mobilePreview: boolean;
  readonly onToggleMobile: () => void;
  readonly onExportPng: () => void;
  readonly onCopySvg: () => void;
  readonly onSaveAsset: () => void;
  readonly exportPending: boolean;
  readonly savePending: boolean;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
}

export function VisualPreviewPane(props: VisualPreviewPaneProps) {
  const { qaReport } = props;
  const svgDataUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(props.svg)}`,
    [props.svg],
  );
  return (
    <div className={`${ENAMEL_CARD} space-y-3 p-4`} data-testid="visual-canvas-preview-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#f8fafc]">
            Live Preview ({String(CHART_DIMENSION_PX)}×{String(CHART_DIMENSION_PX)}px)
          </h3>
          <p className="text-[12px] text-[#94a3b8]">
            &gt;90% of X impressions happen on iOS — verify corner watermark &amp; mobile
            legibility.
          </p>
        </div>
        <Button className={BTN_SECONDARY} onClick={props.onToggleMobile}>
          {props.mobilePreview ? "Full Square View" : "iOS Mobile Feed Frame"}
        </Button>
      </div>
      <PreviewStageFrame
        mobilePreview={props.mobilePreview}
        svgDataUrl={svgDataUrl}
        title={props.spec.title}
        watermark={qaReport.normalizedWatermark}
      />
      <PreviewActionBar
        errorMessage={props.errorMessage}
        exportPending={props.exportPending}
        onCopySvg={props.onCopySvg}
        onExportPng={props.onExportPng}
        onSaveAsset={props.onSaveAsset}
        qaOk={qaReport.ok}
        savePending={props.savePending}
        statusMessage={props.statusMessage}
      />
      <PreviewQaSummary
        numericQaConfirmed={props.numericQaConfirmed}
        onNumericQaChange={props.onNumericQaChange}
        qaReport={qaReport}
      />
    </div>
  );
}
