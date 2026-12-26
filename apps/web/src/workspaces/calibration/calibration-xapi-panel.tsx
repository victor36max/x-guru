import { Button } from "@ui-sdk/react/button";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY } from "../../components/ui";
import type { XApiCallEstimateDto } from "../../lib";

function EstimatePreviewBox({ estimate }: { readonly estimate: XApiCallEstimateDto }) {
  return (
    <div
      className="rounded-[6px] border border-[#24345e] bg-[#111b3e] p-3 text-[12px]"
      data-testid="xapi-estimate-preview"
    >
      <p className="tnum font-bold text-white">
        Pre-Fetch Preview: {String(estimate.estimatedCalls)} calls ·{" "}
        {String(estimate.billableUnits)} billable units · {String(estimate.cacheHits)} cache hits ·{" "}
        {String(estimate.remainingBudget)} remaining today
      </p>
      <ul className="mt-2 space-y-1 text-[#94a3b8]">
        {estimate.endpoints.map((ep) => (
          <li key={ep.endpoint} className="tnum truncate">
            {ep.method} {ep.endpoint} ({ep.cached ? "cached" : `${String(ep.estimatedUnits)} unit`})
          </li>
        ))}
      </ul>
    </div>
  );
}

function XApiEnabledControls(props: {
  readonly estimate: XApiCallEstimateDto | null;
  readonly estimatePending: boolean;
  readonly syncPending: boolean;
  readonly onPreview: () => void;
  readonly onRunSync: () => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-[1.5] text-[#dbe4f5]">
        Preview exact X API endpoints and credit units first, then confirm the 2-call import.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          className={BTN_PORCELAIN_SECONDARY}
          disabled={props.estimatePending}
          onClick={props.onPreview}
        >
          {props.estimatePending ? "Estimating…" : "Preview 2-Call Estimate"}
        </Button>
        <Button
          className={BTN_PRIMARY}
          disabled={props.syncPending || props.estimate === null || !props.estimate.withinBudget}
          onClick={props.onRunSync}
        >
          {props.syncPending ? "Importing…" : "Confirm & Import (2 Calls)"}
        </Button>
      </div>
      {props.estimate === null ? null : <EstimatePreviewBox estimate={props.estimate} />}
    </div>
  );
}

function XApiDisabledControls({
  isPending,
  onEnable,
}: {
  readonly isPending: boolean;
  readonly onEnable: () => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-[1.5] text-[#dbe4f5]">
        X API is OFF (Local Mode). No requests will be made unless you turn Manual Sync ON and
        confirm the 2-call estimate preview.
      </p>
      <Button className={BTN_PRIMARY} disabled={isPending} onClick={onEnable}>
        {isPending ? "Enabling…" : "Enable X API Manual Sync"}
      </Button>
    </div>
  );
}

export function XApiImportPanel(props: {
  readonly xApiEnabled: boolean;
  readonly estimate: XApiCallEstimateDto | null;
  readonly enablePending: boolean;
  readonly estimatePending: boolean;
  readonly syncPending: boolean;
  readonly importNotice: string | null;
  readonly importError: string | null;
  readonly onEnable: () => void;
  readonly onPreview: () => void;
  readonly onRunSync: () => void;
}) {
  const pillClass = props.xApiEnabled
    ? "rounded-full border border-[#1e5bff] bg-[#111b3e] px-2 py-0.5 text-[11px] font-semibold text-[#bfdbfe]"
    : "rounded-full border border-[#24345e] bg-[#111b3e] px-2 py-0.5 text-[11px] font-semibold text-[#94a3b8]";

  return (
    <div className="flex flex-col justify-between space-y-3 rounded-[6px] border border-[#24345e] bg-[#0b1230] p-4 text-[#f8fafc]">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-bold text-white">
            Option B · Optional 2-Call X API Import
          </h3>
          <span className={pillClass}>{props.xApiEnabled ? "X API ON" : "X API OFF"}</span>
        </div>
        {props.xApiEnabled ? (
          <XApiEnabledControls
            estimate={props.estimate}
            estimatePending={props.estimatePending}
            onPreview={props.onPreview}
            onRunSync={props.onRunSync}
            syncPending={props.syncPending}
          />
        ) : (
          <XApiDisabledControls isPending={props.enablePending} onEnable={props.onEnable} />
        )}
      </div>
      {props.importNotice === null ? null : (
        <output className="text-[12px] font-semibold text-[#7ede99]">{props.importNotice}</output>
      )}
      {props.importError === null ? null : (
        <output className="text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {props.importError}
        </output>
      )}
    </div>
  );
}
