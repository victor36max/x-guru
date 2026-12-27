import { useQuery } from "@tanstack/react-query";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import {
  countHiddenWorkspaces,
  fetchProfile,
  formatHandle,
  formatPlanLabel,
  formatStageTierBadge,
  queryKeys,
  resolveStageTier,
  useShowAllTools,
} from "../lib";
import { SWITCH_THUMB, SWITCH_TRACK } from "./ui";

function RailShowAllToggle({
  showAllTools,
  hiddenCount,
  onCheckedChange,
}: {
  readonly showAllTools: boolean;
  readonly hiddenCount: number;
  readonly onCheckedChange: (checked: boolean) => void;
}) {
  const hint = showAllTools
    ? "All workspaces & tabs visible"
    : hiddenCount > 0
      ? `${String(hiddenCount)} stage-gated tucked`
      : "Full cockpit unlocked";
  return (
    <div
      className="mb-3 flex items-center justify-between gap-2 rounded-[6px] border border-[#24345e] bg-[#111b3e] px-2.5 py-2"
      data-testid="rail-show-all-tools"
    >
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-[#f8fafc]">Show all tools</p>
        <p className="truncate text-[10px] text-[#94a3b8]">{hint}</p>
      </div>
      <Switch
        aria-label="Show all tools"
        checked={showAllTools}
        className={SWITCH_TRACK}
        data-testid="show-all-tools-switch"
        onCheckedChange={onCheckedChange}
      >
        <SwitchThumb className={SWITCH_THUMB} />
      </Switch>
    </div>
  );
}

export function RailFooter({ collapsed }: { readonly collapsed: boolean }) {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
    retryOnMount: false,
  });
  const [showAllTools, setShowAllTools] = useShowAllTools();
  if (collapsed) return null;
  const profile = profileQuery.data?.profile;
  const stageTier = resolveStageTier(profileQuery.data);
  const anchor =
    profile === undefined || profile.offlineAnchor.trim().length === 0
      ? "Set offline anchor in Settings"
      : profile.offlineAnchor;
  return (
    <div className="border-t border-[#24345e] px-3.5 py-3">
      <RailShowAllToggle
        hiddenCount={countHiddenWorkspaces(stageTier)}
        onCheckedChange={setShowAllTools}
        showAllTools={showAllTools}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-bold text-[#f8fafc]">
          {profile === undefined ? "@uncalibrated" : formatHandle(profile.handle)}
        </span>
        <span className="tnum shrink-0 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-1.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]">
          {profile === undefined ? "Free" : formatPlanLabel(profile.planTier)}
        </span>
      </div>
      <p className="tnum mt-1 text-[12px] text-[#94a3b8]">
        {formatStageTierBadge(stageTier)} · {String(profile?.followerCount ?? 0)} followers
      </p>
      <p className="mt-2 line-clamp-2 border-t border-[#24345e] pt-2 text-[11px] leading-[1.45] text-[#94a3b8]">
        Anchor: {anchor}
      </p>
    </div>
  );
}
