import { type ChartQaReport, type ChartSpec, getChartDimensions } from "@x-guru/charts";
import { Button } from "@ui-sdk/react/button";
import { useMemo } from "react";
import { BTN_PRIMARY, BTN_SECONDARY, CheckboxField, ENAMEL_CARD } from "../../../components/ui";

interface FrameDims {
  readonly width: number;
  readonly height: number;
}

function PreviewStageFrame(p: {
  readonly svgDataUrl: string;
  readonly title: string;
  readonly watermark: string;
  readonly mobilePreview: boolean;
  readonly dims: FrameDims;
}) {
  const isPortrait = p.dims.width < p.dims.height;
  const imgClass = isPortrait
    ? "aspect-[4/5] w-full rounded-[6px] border border-[#24345e] bg-[#0b1230] object-contain"
    : "aspect-square w-full rounded-[6px] border border-[#24345e] bg-[#0b1230] object-contain";
  return (
    <div className="flex justify-center rounded-[8px] border border-[#24345e] bg-[#080e24] p-3">
      <div
        className={
          p.mobilePreview
            ? "w-[310px] max-w-full rounded-[14px] border border-[#36497a] bg-[#0b1230] p-2.5"
            : "w-full max-w-[440px]"
        }
        data-testid={p.mobilePreview ? "ios-mobile-preview-frame" : "full-square-preview-frame"}
      >
        {p.mobilePreview ? (
          <div className="mb-2 flex items-center justify-between text-[11px] text-[#94a3b8]">
            <span className="font-bold text-[#f8fafc]">{p.watermark}</span>
            <span>iOS 390px Feed Card</span>
          </div>
        ) : null}
        <img
          alt={`${p.title} ${String(p.dims.width)} by ${String(p.dims.height)} chart preview`}
          className={imgClass}
          data-testid="visual-canvas-svg-preview"
          src={p.svgDataUrl}
        />
        {p.mobilePreview ? (
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#94a3b8]">
            <span>Reply · Repost · Like</span>
            <span>Save / Share</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface PreviewActionBarProps {
  readonly qaOk: boolean;
  readonly dims: FrameDims;
  readonly exportPending: boolean;
  readonly savePending: boolean;
  readonly onExportPng: () => void;
  readonly onCopySvg: () => void;
  readonly onSaveAsset: () => void;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
}

function PreviewActionBar(props: PreviewActionBarProps) {
  const dimLabel = `${props.dims.width.toLocaleString("en-US")}×${props.dims.height.toLocaleString("en-US")}px`;
  const compact = `${String(props.dims.width)}×${String(props.dims.height)}`;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className={BTN_PRIMARY}
          disabled={!props.qaOk || props.exportPending}
          onClick={props.onExportPng}
        >
          {props.exportPending ? `Exporting ${compact} PNG…` : `Export ${dimLabel} PNG`}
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

function PreviewQaSummary(p: {
  readonly qaReport: ChartQaReport;
  readonly dims: FrameDims;
  readonly numericQaConfirmed: boolean;
  readonly onNumericQaChange: (checked: boolean | "indeterminate") => void;
}) {
  const numericCount = p.qaReport.numericItems.length;
  const readyLabel = `Ready · ${String(p.dims.width)}×${String(p.dims.height)}`;
  return (
    <div className="space-y-2 rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#f8fafc]">Chart QA &amp; Numeric Audit</span>
        <span
          className={
            p.qaReport.ok ? "tnum font-bold text-[#86efac]" : "tnum font-bold text-[#fcc2c7]"
          }
        >
          {p.qaReport.ok ? readyLabel : "Fix Errors"} · {String(numericCount)} numbers detected
        </span>
      </div>
      {p.qaReport.issues.length === 0 ? (
        <p className="text-[#94a3b8]">
          Watermark ({p.qaReport.normalizedWatermark}) and disclaimer verified. Double-check every
          number before posting (Ch 16).
        </p>
      ) : (
        <ul className="space-y-1 text-[#fde047]">
          {p.qaReport.issues.map((issue) => (
            <li key={`${issue.code}-${issue.message}`}>
              [{issue.severity.toUpperCase()}] {issue.message}
            </li>
          ))}
        </ul>
      )}
      {numericCount > 0 ? (
        <CheckboxField
          checked={p.numericQaConfirmed}
          className="flex items-start gap-2.5 rounded-[6px] border border-[#ffc20e]/60 bg-[#111b3e] p-2.5"
          description='~2% ("every 50th chart") numeric error rule — check every number, date, and label because your name is on it.'
          label={`Verify all ${String(numericCount)} numeric item(s) before shipping (Ch 16)`}
          onCheckedChange={p.onNumericQaChange}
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
  const dims = useMemo(() => getChartDimensions(props.spec), [props.spec]);
  const svgDataUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(props.svg)}`,
    [props.svg],
  );
  return (
    <div className={`${ENAMEL_CARD} space-y-3 p-4`} data-testid="visual-canvas-preview-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-[#f8fafc]">
            Live Preview ({String(dims.width)}×{String(dims.height)}px)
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
        dims={dims}
        mobilePreview={props.mobilePreview}
        svgDataUrl={svgDataUrl}
        title={props.spec.title}
        watermark={props.qaReport.normalizedWatermark}
      />
      <PreviewActionBar
        dims={dims}
        errorMessage={props.errorMessage}
        exportPending={props.exportPending}
        onCopySvg={props.onCopySvg}
        onExportPng={props.onExportPng}
        onSaveAsset={props.onSaveAsset}
        qaOk={props.qaReport.ok}
        savePending={props.savePending}
        statusMessage={props.statusMessage}
      />
      <PreviewQaSummary
        dims={dims}
        numericQaConfirmed={props.numericQaConfirmed}
        onNumericQaChange={props.onNumericQaChange}
        qaReport={props.qaReport}
      />
    </div>
  );
}
