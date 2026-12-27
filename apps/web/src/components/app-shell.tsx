import { useRouterState } from "@tanstack/react-router";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { OverlayHost } from "@ui-sdk/react/overlays";
import { type ReactNode, useCallback, useState } from "react";
import { useAgentUiBridge } from "../lib/agent-ui-bridge";
import { AskAgentDrawer } from "./agent";
import { AgentUiToastRegion } from "./agent-ui-toast-region";
import { TopStatusStrip } from "./top-status-strip";
import { CloseIcon } from "./ui";
import { DesktopRail, RailFooter, RailLinks } from "./workspace-rail";

interface MobileDrawerProps {
  readonly open: boolean;
  readonly currentPath: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onClose: () => void;
}

function MobileNavigationDrawer({ open, currentPath, onOpenChange, onClose }: MobileDrawerProps) {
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[#f8fafc] hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          >
            <CloseIcon className="h-4 w-4" />
          </DrawerClose>
        </div>
        <RailLinks collapsed={false} currentPath={currentPath} onNavigate={onClose} />
        <RailFooter collapsed={false} />
      </DrawerContent>
    </Drawer>
  );
}

export function AppShell({ children }: { readonly children: ReactNode }) {
  useAgentUiBridge();
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentPath = useRouterState({ select: (state) => state.location.pathname });

  const handleToggleRail = useCallback(() => {
    setRailCollapsed((prev) => !prev);
  }, []);
  const handleOpenMobileMenu = useCallback(() => {
    setMobileMenuOpen(true);
  }, []);
  const handleCloseMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  return (
    <div className="flex min-h-screen bg-[#0b1230] text-[#f8fafc]">
      <DesktopRail
        collapsed={railCollapsed}
        currentPath={currentPath}
        onToggle={handleToggleRail}
      />
      <MobileNavigationDrawer
        currentPath={currentPath}
        onClose={handleCloseMobileMenu}
        onOpenChange={setMobileMenuOpen}
        open={mobileMenuOpen}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopStatusStrip onOpenMobileMenu={handleOpenMobileMenu} />
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-5 lg:px-6 lg:py-6">
          {children}
        </main>
      </div>
      <AskAgentDrawer />
      <AgentUiToastRegion />
      <OverlayHost />
    </div>
  );
}
