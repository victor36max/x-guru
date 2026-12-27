import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import type { StageTier } from "@x-guru/core";
import { useEffect, useSyncExternalStore } from "react";
import {
  type AgentUiBridgeSnapshot,
  type PendingFocusRequest,
  type PendingNotification,
  type PendingRouteNav,
  agentUiToaster,
  consumeAgentBridgeSlot,
  consumeAgentNotifications,
  dispatchAgentUiCommand,
  getAgentUiBridgeSnapshot,
  pollForDomElementAndBeacon,
  subscribeAgentUiBridge,
} from "./agent-ui-bridge-store";
import type { AgentUiFocusKind, AgentUiRoute, NotifyCommandPayload } from "./agent-ui-bridge-types";
import { fetchProfile, queryKeys } from "./api-client";
import { copyToClipboard } from "./clipboard";
import { resolveStageTier } from "./stage-visibility";
import { ensureToolVisibleForNavigation } from "./stage-visibility-store";

export * from "./agent-ui-bridge-store";
export * from "./agent-ui-bridge-types";

export function useAgentUiBridgeStore(): AgentUiBridgeSnapshot {
  return useSyncExternalStore(
    subscribeAgentUiBridge,
    getAgentUiBridgeSnapshot,
    getAgentUiBridgeSnapshot,
  );
}

function preserveDrawerInputFocus(callback: () => void): void {
  const active =
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const shouldKeep = active !== null && active.closest("[data-agent-keep-focus]") !== null;
  callback();
  if (shouldKeep) {
    requestAnimationFrame(() => {
      if (active.isConnected && document.activeElement !== active) {
        active.focus({ preventScroll: true });
      }
    });
  }
}

function showAgentToast(
  payload: NotifyCommandPayload,
  onNavigateRoute: (route: AgentUiRoute) => void,
): void {
  const action =
    payload.action === undefined
      ? undefined
      : {
          label: payload.action.label,
          onAction: () => {
            if (payload.action?.route !== undefined) {
              onNavigateRoute(payload.action.route);
              return;
            }
            if (payload.action?.copyText !== undefined) {
              void copyToClipboard(payload.action.copyText);
            }
          },
        };
  const opts = { description: payload.detail, action, priority: "polite" as const };
  if (payload.tone === "success") {
    agentUiToaster.success(payload.title, opts);
    return;
  }
  if (payload.tone === "warning") {
    agentUiToaster.warning(payload.title, opts);
    return;
  }
  agentUiToaster.info(payload.title, opts);
}

function findAgentItemElement(kind: AgentUiFocusKind, id: string): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }
  const targetValue = `${kind}:${id}`;
  for (const el of document.querySelectorAll("[data-agent-item]")) {
    if (el instanceof HTMLElement && el.dataset.agentItem === targetValue) {
      return el;
    }
  }
  return null;
}

function useBridgeNavigationEffect(
  pendingNavigation: PendingRouteNav | null,
  pendingRouteTab: AgentUiBridgeSnapshot["pendingRouteTab"],
  stageTier: StageTier,
  currentPath: string,
  navigate: ReturnType<typeof useNavigate>,
): void {
  useEffect(() => {
    if (pendingNavigation === null) {
      return;
    }
    const { seq, route } = pendingNavigation;
    const matchingTab =
      pendingRouteTab !== null && pendingRouteTab.route === route ? pendingRouteTab.tab : undefined;
    ensureToolVisibleForNavigation(route, matchingTab, stageTier);
    consumeAgentBridgeSlot("pendingNavigation", seq);
    if (currentPath !== route) {
      preserveDrawerInputFocus(() => {
        void navigate({ to: route });
      });
    }
  }, [currentPath, navigate, pendingNavigation, pendingRouteTab, stageTier]);
}

function useResolvedStageTier(): StageTier {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
    retryOnMount: false,
  });
  return resolveStageTier(profileQuery.data);
}

function useBridgeNotificationEffect(
  pendingNotifications: readonly PendingNotification[],
  stageTier: StageTier,
  navigate: ReturnType<typeof useNavigate>,
): void {
  useEffect(() => {
    if (pendingNotifications.length === 0) {
      return;
    }
    const items = [...pendingNotifications];
    consumeAgentNotifications(items.map((item) => item.seq));
    for (const item of items) {
      showAgentToast(item.payload, (route) => {
        ensureToolVisibleForNavigation(route, undefined, stageTier);
        preserveDrawerInputFocus(() => {
          void navigate({ to: route });
        });
      });
    }
  }, [navigate, pendingNotifications, stageTier]);
}

function useBridgeFocusEffect(pendingFocus: PendingFocusRequest | null): void {
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    if (pendingFocus !== null) {
      const { seq, kind, id } = pendingFocus;
      cleanup = pollForDomElementAndBeacon(
        `${kind}:${id}`,
        () => findAgentItemElement(kind, id),
        () => {
          consumeAgentBridgeSlot("pendingFocus", seq);
        },
      );
    }
    return cleanup;
  }, [pendingFocus]);
}

export function useAgentUiBridge(): void {
  const navigate = useNavigate();
  const currentPath = useRouterState({ select: (state) => state.location.pathname });
  const snap = useAgentUiBridgeStore();
  const stageTier = useResolvedStageTier();
  useBridgeNavigationEffect(
    snap.pendingNavigation,
    snap.pendingRouteTab,
    stageTier,
    currentPath,
    navigate,
  );
  useBridgeNotificationEffect(snap.pendingNotifications, stageTier, navigate);
  useBridgeFocusEffect(snap.pendingFocus);
}

export function useAgentRouteTab(route: AgentUiRoute, onTab: (tab: string) => void): void {
  const pendingRouteTab = useAgentUiBridgeStore().pendingRouteTab;
  const stageTier = useResolvedStageTier();
  useEffect(() => {
    if (pendingRouteTab === null || pendingRouteTab.route !== route) {
      return;
    }
    ensureToolVisibleForNavigation(route, pendingRouteTab.tab, stageTier);
    consumeAgentBridgeSlot("pendingRouteTab", pendingRouteTab.seq);
    onTab(pendingRouteTab.tab);
  }, [onTab, pendingRouteTab, route, stageTier]);
}

export function useAgentIntroStage(
  onStage: (lines: readonly string[], title?: string) => void,
): void {
  const pendingIntroStage = useAgentUiBridgeStore().pendingIntroStage;
  useEffect(() => {
    if (pendingIntroStage === null) {
      return;
    }
    consumeAgentBridgeSlot("pendingIntroStage", pendingIntroStage.seq);
    onStage(pendingIntroStage.lines, pendingIntroStage.title);
  }, [onStage, pendingIntroStage]);
}

export function useAgentChartStage(onStage: (chartAssetId: string, title?: string) => void): void {
  const pendingChartStage = useAgentUiBridgeStore().pendingChartStage;
  const stageTier = useResolvedStageTier();
  useEffect(() => {
    if (pendingChartStage === null) {
      return;
    }
    ensureToolVisibleForNavigation("/studio", "visual_canvas", stageTier);
    consumeAgentBridgeSlot("pendingChartStage", pendingChartStage.seq);
    onStage(pendingChartStage.chartAssetId, pendingChartStage.title);
  }, [onStage, pendingChartStage, stageTier]);
}

export function useAgentCommandPaletteOpen(onOpen: () => void): void {
  const pendingPanel = useAgentUiBridgeStore().pendingPanel;
  useEffect(() => {
    if (pendingPanel?.panel !== "command_palette") {
      return;
    }
    consumeAgentBridgeSlot("pendingPanel", pendingPanel.seq);
    onOpen();
  }, [onOpen, pendingPanel]);
}

export function useAgentCalibrationStep(onStep: (step: 1 | 2 | 3 | 4) => void): void {
  const pendingContext = useAgentUiBridgeStore().pendingContext;
  const stageTier = useResolvedStageTier();
  useEffect(() => {
    if (pendingContext?.mode !== "calibration_step") {
      return;
    }
    ensureToolVisibleForNavigation("/calibration", undefined, stageTier);
    const raw = Number(pendingContext.value);
    consumeAgentBridgeSlot("pendingContext", pendingContext.seq);
    if (raw === 1 || raw === 2 || raw === 3 || raw === 4) {
      onStep(raw);
    }
  }, [onStep, pendingContext, stageTier]);
}

export function promoteReplyToStudio(replyText: string, sourceLabel?: string): boolean {
  const trimmed = replyText.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return dispatchAgentUiCommand(
    {
      commandId: `promote-reply-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`,
      action: "stage_studio",
      sessionId: null,
      issuedAt: new Date().toISOString(),
      payload: {
        target: "composer",
        content: trimmed,
        title: sourceLabel ?? "Promoted from Reply",
      },
    },
    { bypassDedupe: true },
  );
}

export function useAgentQuestDay(onDay: (day: number) => void): void {
  const pendingContext = useAgentUiBridgeStore().pendingContext;
  useEffect(() => {
    if (pendingContext?.mode !== "quest_day") {
      return;
    }
    const raw = Number(pendingContext.value);
    consumeAgentBridgeSlot("pendingContext", pendingContext.seq);
    if (Number.isInteger(raw) && raw >= 1 && raw <= 30) {
      onDay(raw);
    }
  }, [onDay, pendingContext]);
}
