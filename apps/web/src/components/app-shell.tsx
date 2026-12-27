import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { OverlayHost } from "@ui-sdk/react/overlays";
import { type ReactNode, useCallback, useState } from "react";
import {
  fetchProfile,
  queryKeys,
  shouldShowOnboardingGate,
  useAgentUiBridge,
  useOnboardingBypassed,
} from "../lib";
import { AskAgentDrawer } from "./agent";
import { AgentUiToastRegion } from "./agent-ui-toast-region";
import { OnboardingGate } from "./onboarding-gate";
import { TopStatusStrip } from "./top-status-strip";
import { DesktopRail, MobileNavigationDrawer } from "./workspace-rail";

function useOnboardingGateState(currentPath: string) {
  const navigate = useNavigate();
  const [onboardingInProgress, setOnboardingInProgress] = useState(false);
  const [onboardingBypassed, setOnboardingBypassed] = useOnboardingBypassed();
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
  });
  const onSyncComplete = useCallback(() => {
    setOnboardingInProgress(true);
  }, []);
  const onFinish = useCallback(() => {
    setOnboardingInProgress(false);
    if (currentPath !== "/") void navigate({ to: "/" });
  }, [currentPath, navigate]);
  const onSkipOffline = useCallback(() => {
    setOnboardingInProgress(false);
    setOnboardingBypassed(true);
  }, [setOnboardingBypassed]);
  const showGate = shouldShowOnboardingGate({
    profileData: profileQuery.data,
    currentPath,
    onboardingBypassed,
    onboardingInProgress,
  });
  return { profileData: profileQuery.data, showGate, onSyncComplete, onFinish, onSkipOffline };
}

function AppShellLayout({
  children,
  currentPath,
}: {
  readonly children: ReactNode;
  readonly currentPath: string;
}) {
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

export function AppShell({ children }: { readonly children: ReactNode }) {
  useAgentUiBridge();
  const currentPath = useRouterState({ select: (state) => state.location.pathname });
  const gate = useOnboardingGateState(currentPath);
  if (gate.showGate) {
    return (
      <>
        <OnboardingGate
          onFinish={gate.onFinish}
          onSkipOffline={gate.onSkipOffline}
          onSyncComplete={gate.onSyncComplete}
          profileData={gate.profileData}
        />
        <OverlayHost />
      </>
    );
  }
  return <AppShellLayout currentPath={currentPath}>{children}</AppShellLayout>;
}
