import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import {
  fetchProfile,
  isWorkspaceVisible,
  queryKeys,
  resolveStageTier,
  useShowAllTools,
} from "../lib";
import { ChevronLeftIcon, ChevronRightIcon, CompassIcon, SettingsIcon } from "./ui";
import { PRIMARY_WORKSPACES, type WorkspaceNavItem } from "./workspace-nav-config";
import { RailFooter } from "./workspace-rail-footer";

export { RailFooter };

const ACTIVE_LINK_CLASS =
  "flex items-center justify-between gap-2.5 rounded-[4px] border border-[#1e5bff] bg-[#111b3e] px-2.5 py-2 text-[13px] font-bold text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]";
const IDLE_LINK_CLASS =
  "flex items-center justify-between gap-2.5 rounded-[4px] border border-transparent px-2.5 py-2 text-[13px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#24345e] hover:bg-[#111b3e] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]";

function UtilityLinkRow({
  to,
  label,
  active,
  collapsed,
  icon,
  onNavigate,
}: {
  readonly to: "/calibration" | "/settings";
  readonly label: string;
  readonly active: boolean;
  readonly collapsed: boolean;
  readonly icon: "compass" | "settings";
  readonly onNavigate?: () => void;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={active ? ACTIVE_LINK_CLASS : IDLE_LINK_CLASS}
      onClick={onNavigate}
      title={collapsed ? label : undefined}
      to={to}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {icon === "compass" ? (
          <CompassIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
        ) : (
          <SettingsIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
        )}
        {collapsed ? (
          <span className="sr-only">{label}</span>
        ) : (
          <span className="truncate">{label}</span>
        )}
      </span>
    </Link>
  );
}

function PrimaryRailItem({
  ws,
  displayLabel,
  isActive,
  collapsed,
  onNavigate,
}: {
  readonly ws: WorkspaceNavItem;
  readonly displayLabel: string;
  readonly isActive: boolean;
  readonly collapsed: boolean;
  readonly onNavigate?: () => void;
}) {
  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className={isActive ? ACTIVE_LINK_CLASS : IDLE_LINK_CLASS}
      onClick={onNavigate}
      title={collapsed ? displayLabel : undefined}
      to={ws.path}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${ws.lineDotClass}`}
        />
        {collapsed ? (
          <span className="sr-only">{displayLabel}</span>
        ) : (
          <span className="truncate">{displayLabel}</span>
        )}
      </span>
      {collapsed ? null : (
        <span className="tnum shrink-0 text-[11px] font-semibold text-[#94a3b8]">
          {ws.shortCode}
        </span>
      )}
    </Link>
  );
}

function RailUtilityGroup({
  currentPath,
  collapsed,
  showCalibration,
  onNavigate,
}: {
  readonly currentPath: string;
  readonly collapsed: boolean;
  readonly showCalibration: boolean;
  readonly onNavigate?: () => void;
}) {
  return (
    <>
      <hr className="my-3 border-0 border-t border-[#24345e]" />
      {showCalibration ? (
        <UtilityLinkRow
          active={currentPath.startsWith("/calibration")}
          collapsed={collapsed}
          icon="compass"
          label="Day-Zero Calibration"
          onNavigate={onNavigate}
          to="/calibration"
        />
      ) : null}
      <UtilityLinkRow
        active={currentPath.startsWith("/settings")}
        collapsed={collapsed}
        icon="settings"
        label="Settings"
        onNavigate={onNavigate}
        to="/settings"
      />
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
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
    retryOnMount: false,
  });
  const [showAllTools] = useShowAllTools();
  const stageTier = resolveStageTier(profileQuery.data);
  const visibleWorkspaces = PRIMARY_WORKSPACES.filter((ws) =>
    isWorkspaceVisible(ws.id, stageTier, showAllTools),
  );
  return (
    <nav aria-label="Workspaces" className="flex-1 space-y-1 px-2.5 py-3">
      {visibleWorkspaces.map((ws) => (
        <PrimaryRailItem
          key={ws.id}
          collapsed={collapsed}
          displayLabel={
            ws.id === "today" && stageTier === "stage_0_foundation" && !showAllTools
              ? "Today (My Stage)"
              : ws.label
          }
          isActive={ws.path === "/" ? currentPath === "/" : currentPath.startsWith(ws.path)}
          onNavigate={onNavigate}
          ws={ws}
        />
      ))}
      <RailUtilityGroup
        collapsed={collapsed}
        currentPath={currentPath}
        onNavigate={onNavigate}
        showCalibration={isWorkspaceVisible("calibration", stageTier, showAllTools)}
      />
    </nav>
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

export function MobileNavigationDrawer({
  open,
  currentPath,
  onOpenChange,
  onClose,
}: {
  readonly open: boolean;
  readonly currentPath: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onClose: () => void;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} side="left">
      <DrawerBackdrop />
      <DrawerContent className="flex h-full w-[264px] max-w-[85vw] flex-col border-r border-[#24345e] bg-[#080e24] text-[#f8fafc]">
        <div className="flex h-[54px] items-center justify-between border-b border-[#24345e] px-4">
          <DrawerTitle className="flex items-center gap-2 text-[15px] font-bold text-white">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full border-2 border-[#1e5bff] bg-white"
            />
            <span>X-Guru</span>
          </DrawerTitle>
          <DrawerClose
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[14px] font-bold text-[#f8fafc] hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          >
            ×
          </DrawerClose>
        </div>
        <RailLinks collapsed={false} currentPath={currentPath} onNavigate={onClose} />
        <RailFooter collapsed={false} />
      </DrawerContent>
    </Drawer>
  );
}
