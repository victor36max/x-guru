import { Button } from "@ui-sdk/react/button";
import { TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { BTN_SECONDARY } from "../../components/ui";
import type { RadarStageTabId } from "../../lib";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";

const RADAR_TAB_LABELS: Readonly<Record<RadarStageTabId, string>> = {
  trains: "Moving-Train Quotes (<2h)",
  rooms: "Stranger Rooms & Daily 5 Replies",
  why: "“Why?” Inbox, Triage & CRM",
};

export function RadarErrorBanner({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#e21d2d] bg-[#111b3e] px-4 py-3 text-[13px] text-[#fcc2c7]"
      role="alert"
    >
      <span>Could not load Radar &amp; Rooms data from the local X-Guru server.</span>
      <Button className={BTN_SECONDARY} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

export function RadarHeader({
  subtitle,
  xApiEnabled,
}: {
  readonly subtitle: string;
  readonly xApiEnabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#ffc20e]" />
          <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
            Radar &amp; Rooms
          </h1>
        </div>
        <p className="mt-1 text-[14px] text-[#94a3b8]">{subtitle}</p>
      </div>
      <span
        className="inline-flex items-center gap-2 rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1.5 text-[12px] font-semibold text-[#dbe4f5]"
        data-testid="radar-xapi-mode"
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${xApiEnabled ? "bg-[#22b14c]" : "bg-[#94a3b8]"}`}
        />
        {xApiEnabled ? "X API ON · Manual Radar Sync" : "X API OFF · Local Mode"}
      </span>
    </div>
  );
}

export function RadarTabsHeader({
  visibleTabs,
  hiddenCount,
  showAllTools,
  onRevealAll,
}: {
  readonly visibleTabs: readonly RadarStageTabId[];
  readonly hiddenCount: number;
  readonly showAllTools: boolean;
  readonly onRevealAll: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5">
      <TabsList aria-label="Radar & Rooms sections" className="flex flex-wrap gap-1.5">
        {visibleTabs.map((tabId) => (
          <TabsTab key={tabId} className={TAB_CLASS} value={tabId}>
            {RADAR_TAB_LABELS[tabId]}
          </TabsTab>
        ))}
      </TabsList>
      {!showAllTools && hiddenCount > 0 ? (
        <Button
          className="cursor-pointer rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 py-1.5 text-[11px] font-semibold text-[#94a3b8] transition-colors hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          data-testid="radar-reveal-all-tabs"
          onClick={onRevealAll}
        >
          +{String(hiddenCount)} stage-gated tabs · Show all
        </Button>
      ) : null}
    </div>
  );
}
