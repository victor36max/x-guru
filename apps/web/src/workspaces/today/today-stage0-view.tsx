import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import type { ReactNode } from "react";
import { ChevronDownIcon, ENAMEL_CARD } from "../../components/ui";
import type { AccountProfileDto, LiveSnapshotDto, TodayResponseDto } from "../../lib";
import type { useTodayGuardrailMutations } from "./today-guardrail-hooks";
import type { useTodaySprintActions } from "./today-hooks";
import { ReplyCapPaceCard } from "./today-reply-cap-hud";
import { OfflineAnchorCard } from "./today-telemetry-cards";

interface Stage0FocusedSectionProps {
  readonly todayData: TodayResponseDto | undefined;
  readonly profile: AccountProfileDto | undefined;
  readonly live: LiveSnapshotDto | undefined;
  readonly isLoading: boolean;
  readonly isProfileLoading: boolean;
  readonly sprintActions: ReturnType<typeof useTodaySprintActions>;
  readonly guardrails: ReturnType<typeof useTodayGuardrailMutations>;
  readonly children: ReactNode;
}

export function Stage0FocusedSection({
  todayData,
  profile,
  live,
  isLoading,
  isProfileLoading,
  sprintActions,
  guardrails,
  children,
}: Stage0FocusedSectionProps) {
  const effectiveLive = live ?? todayData?.live;
  return (
    <div className="space-y-5" data-testid="stage0-focused-today">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ReplyCapPaceCard
          errorMessage={guardrails.replyError}
          isLoading={isLoading}
          isPending={guardrails.replyPending}
          live={effectiveLive}
          onLogReply={guardrails.onLogReply}
          replyPace={todayData?.replyPace}
        />
        <OfflineAnchorCard
          isLoading={isLoading || isProfileLoading}
          isPending={sprintActions.sprintPending}
          onToggleAnchor={sprintActions.onToggleAnchor}
          profile={profile}
          sprint={todayData?.sprint}
        />
      </div>
      <Collapsible className={ENAMEL_CARD} data-testid="stage0-advanced-today-collapsible">
        <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left text-[13px] font-bold text-[#dbe4f5] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]">
          <span>
            Full Daily Cockpit (60m Sprint, 30-Day Quest, 2h Audition HUD &amp; Month 2–3 Guard) —
            unlocks at Stage 1 (100+ followers)
          </span>
          <ChevronDownIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
        </CollapsibleTrigger>
        <CollapsiblePanel className="space-y-5 border-t border-[#24345e] p-5">
          {children}
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
}
