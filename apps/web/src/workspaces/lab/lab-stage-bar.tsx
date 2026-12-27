import type { StageTier } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { TabsList, TabsTab } from "@ui-sdk/react/tabs";
import { BTN_PRIMARY, ENAMEL_CARD, TAB_ITEM_ENAMEL } from "../../components/ui";
import { type LabStageTabId, formatStageTierBadge } from "../../lib";

const LAB_TAB_LABELS: Readonly<Record<LabStageTabId, string>> = {
  batches: "Batches & S/F",
  funnels: "Funnels & Split",
  repair: "Stall, Repair & Retry",
  health: "Health & Shadowban",
  monetization: "Monetization & Runway",
};

export function LabStageGatedNotice({
  stageTier,
  onRevealAll,
}: {
  readonly stageTier: StageTier;
  readonly onRevealAll: () => void;
}) {
  return (
    <section
      className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-4 p-5`}
      data-testid="lab-stage-gated-notice"
    >
      <div className="max-w-[66ch] space-y-1">
        <h2 className="text-[16px] font-bold text-white">
          Lab unlocks automatically at Stage 2 (1,000+ followers)
        </h2>
        <p className="text-[13px] leading-[1.55] text-[#dbe4f5]">
          Batch-of-30 retros, stall diagnosis, 8-row repair, health audits, and monetization are
          tucked away during {formatStageTierBadge(stageTier)} so you stay focused on writing,
          Stranger Rooms, and building your Story Bank.
        </p>
      </div>
      <Button className={BTN_PRIMARY} onClick={onRevealAll}>
        Show all tools
      </Button>
    </section>
  );
}

export function LabTabListBar({
  visibleTabs,
  hiddenCount,
  showAllTools,
  onRevealAll,
}: {
  readonly visibleTabs: readonly LabStageTabId[];
  readonly hiddenCount: number;
  readonly showAllTools: boolean;
  readonly onRevealAll: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#24345e] bg-[#080e24] p-1.5">
      <TabsList aria-label="Lab workspaces" className="flex flex-wrap gap-1.5">
        {visibleTabs.map((tabId) => (
          <TabsTab key={tabId} className={TAB_ITEM_ENAMEL} value={tabId}>
            {LAB_TAB_LABELS[tabId]}
          </TabsTab>
        ))}
      </TabsList>
      {!showAllTools && hiddenCount > 0 ? (
        <Button
          className="cursor-pointer rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 py-1.5 text-[11px] font-semibold text-[#94a3b8] transition-colors hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          data-testid="lab-reveal-all-tabs"
          onClick={onRevealAll}
        >
          +{String(hiddenCount)} stage-gated tabs · Show all
        </Button>
      ) : null}
    </div>
  );
}
