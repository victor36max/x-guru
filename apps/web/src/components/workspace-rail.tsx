import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { fetchProfile, queryKeys } from "../lib/api-client";
import { formatHandle, formatPlanLabel, formatStageLabel } from "../lib/formatters";
import { ChevronLeftIcon, ChevronRightIcon, CompassIcon, SettingsIcon } from "./ui";
import { PRIMARY_WORKSPACES } from "./workspace-nav-config";

const ACTIVE_LINK_CLASS =
  "flex items-center justify-between gap-2.5 rounded-[4px] border border-[#1e5bff] bg-[#111b3e] px-2.5 py-2 text-[13px] font-bold text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]";
const IDLE_LINK_CLASS =
  "flex items-center justify-between gap-2.5 rounded-[4px] border border-transparent px-2.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]";

function UtilityLinks({
  currentPath,
  collapsed,
  onNavigate,
}: {
  readonly currentPath: string;
  readonly collapsed: boolean;
  readonly onNavigate?: () => void;
}) {
  const calActive = currentPath.startsWith("/calibration");
  const setActive = currentPath.startsWith("/settings");

  return (
    <>
      <hr className="my-3 border-0 border-t border-[#24345e]" />
      <Link
        aria-current={calActive ? "page" : undefined}
        className={calActive ? ACTIVE_LINK_CLASS : IDLE_LINK_CLASS}
        onClick={onNavigate}
        title={collapsed ? "Day-Zero Calibration" : undefined}
        to="/calibration"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <CompassIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
          {collapsed ? (
            <span className="sr-only">Day-Zero Calibration</span>
          ) : (
            <span className="truncate">Day-Zero Calibration</span>
          )}
        </span>
      </Link>
      <Link
        aria-current={setActive ? "page" : undefined}
        className={setActive ? ACTIVE_LINK_CLASS : IDLE_LINK_CLASS}
        onClick={onNavigate}
        title={collapsed ? "Settings" : undefined}
        to="/settings"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <SettingsIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
          {collapsed ? (
            <span className="sr-only">Settings</span>
          ) : (
            <span className="truncate">Settings</span>
          )}
        </span>
      </Link>
    </>
  );
}

export function RailLinks({
  currentPath,
  collapsed,
  onNavigate,
}: {
  readonly currentPath: string;
  readonly collapsed: boolean;
  readonly onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Workspaces" className="flex-1 space-y-1 px-2.5 py-3">
      {PRIMARY_WORKSPACES.map((ws) => {
        const isActive = ws.path === "/" ? currentPath === "/" : currentPath.startsWith(ws.path);
        return (
          <Link
            key={ws.id}
            aria-current={isActive ? "page" : undefined}
            className={isActive ? ACTIVE_LINK_CLASS : IDLE_LINK_CLASS}
            onClick={onNavigate}
            title={collapsed ? ws.label : undefined}
            to={ws.path}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${ws.lineDotClass}`}
              />
              {collapsed ? (
                <span className="sr-only">{ws.label}</span>
              ) : (
                <span className="truncate">{ws.label}</span>
              )}
            </span>
            {collapsed ? null : (
              <span className="tnum shrink-0 text-[11px] font-semibold text-[#94a3b8]">
                {ws.shortCode}
              </span>
            )}
          </Link>
        );
      })}
      <UtilityLinks collapsed={collapsed} currentPath={currentPath} onNavigate={onNavigate} />
    </nav>
  );
}

export function RailFooter({ collapsed }: { readonly collapsed: boolean }) {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
  });
  if (collapsed) {
    return null;
  }
  const profile = profileQuery.data?.profile;
  const handle = profile === undefined ? "@uncalibrated" : formatHandle(profile.handle);
  const stageLabel = profile === undefined ? "Pre-1K" : formatStageLabel(profile.currentStage);
  const planLabel = profile === undefined ? "Free" : formatPlanLabel(profile.planTier);
  const anchor =
    profile === undefined || profile.offlineAnchor.trim().length === 0
      ? "Set offline anchor in Settings"
      : profile.offlineAnchor;

  return (
    <div className="border-t border-[#24345e] px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-bold text-[#f8fafc]">{handle}</span>
        <span className="tnum shrink-0 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-1.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]">
          {planLabel}
        </span>
      </div>
      <p className="tnum mt-1 text-[12px] text-[#94a3b8]">
        {stageLabel} · {String(profile?.followerCount ?? 0)} followers
      </p>
      <p className="mt-2 line-clamp-2 border-t border-[#24345e] pt-2 text-[11px] leading-[1.45] text-[#94a3b8]">
        Anchor: {anchor}
      </p>
    </div>
  );
}

export function DesktopRail({
  collapsed,
  currentPath,
  onToggle,
}: {
  readonly collapsed: boolean;
  readonly currentPath: string;
  readonly onToggle: () => void;
}) {
  return (
    <aside
      aria-label="Primary workspace navigation"
      className={
        collapsed
          ? "hidden w-[68px] shrink-0 flex-col border-r border-[#24345e] bg-[#080e24] transition-[width] duration-200 lg:flex"
          : "hidden w-[232px] shrink-0 flex-col border-r border-[#24345e] bg-[#080e24] transition-[width] duration-200 lg:flex"
      }
    >
      <div className="flex h-[54px] items-center justify-between border-b border-[#24345e] px-3.5">
        {collapsed ? (
          <span className="text-[14px] font-bold tracking-[-0.02em] text-white">XG</span>
        ) : (
          <Link
            className="flex items-center gap-2 text-[15px] font-bold tracking-[-0.015em] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
            to="/"
          >
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full border-2 border-[#1e5bff] bg-white"
            />
            <span>X-Guru</span>
          </Link>
        )}
        <Button
          aria-label={collapsed ? "Expand workspace rail" : "Collapse workspace rail"}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[#dbe4f5] transition-colors duration-150 hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          onClick={onToggle}
        >
          {collapsed ? (
            <ChevronRightIcon className="h-3.5 w-3.5" />
          ) : (
            <ChevronLeftIcon className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>
      <RailLinks collapsed={collapsed} currentPath={currentPath} />
      <RailFooter collapsed={collapsed} />
    </aside>
  );
}
