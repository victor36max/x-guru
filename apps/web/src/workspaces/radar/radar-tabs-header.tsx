import { Button } from "@ui-sdk/react/button";
import { TabsList, TabsTab } from "@ui-sdk/react/tabs";
import type { RadarStageTabId } from "../../lib";

const TAB_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-3.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-selected:border-[#1e5bff] data-selected:bg-[#1e5bff] data-selected:text-white";

const RADAR_TAB_LABELS: Readonly<Record<RadarStageTabId, string>> = {
  trains: "Moving-Train Quotes (<2h)",
  rooms: "Stranger Rooms & Let’s Connect",
  why: "“Why?” Inbox, Triage & CRM",
};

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
