import type { StageTier } from "@x-guru/core";
import { useSyncExternalStore } from "react";
import type { AgentUiRoute } from "./agent-ui-bridge-types";
import {
  ROUTE_TO_WORKSPACE,
  type TabbedWorkspaceId,
  isRouteVisible,
  isTabVisible,
} from "./stage-visibility";

export const SHOW_ALL_TOOLS_STORAGE_KEY = "xguru.ui.showAllTools";
export const ONBOARDING_BYPASSED_STORAGE_KEY = "xguru.ui.onboardingBypassed";

interface StageUiStoreState {
  readonly showAllTools: boolean;
  readonly onboardingBypassed: boolean;
}

function readStoredBoolean(key: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function writeStoredBoolean(key: string, value: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (value) {
      window.localStorage.setItem(key, "true");
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage write restrictions in sandboxed environments.
  }
}

function readInitialState(): StageUiStoreState {
  return {
    showAllTools: readStoredBoolean(SHOW_ALL_TOOLS_STORAGE_KEY),
    onboardingBypassed: readStoredBoolean(ONBOARDING_BYPASSED_STORAGE_KEY),
  };
}

let state: StageUiStoreState = readInitialState();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeStageUiStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getStageUiStoreSnapshot(): StageUiStoreState {
  return state;
}

export function getShowAllTools(): boolean {
  return state.showAllTools;
}

export function setShowAllTools(value: boolean): void {
  if (state.showAllTools === value) {
    return;
  }
  writeStoredBoolean(SHOW_ALL_TOOLS_STORAGE_KEY, value);
  state = { ...state, showAllTools: value };
  notify();
}

export function getOnboardingBypassed(): boolean {
  return state.onboardingBypassed;
}

export function setOnboardingBypassed(value: boolean): void {
  if (state.onboardingBypassed === value) {
    return;
  }
  writeStoredBoolean(ONBOARDING_BYPASSED_STORAGE_KEY, value);
  state = { ...state, onboardingBypassed: value };
  notify();
}

export function syncStageUiStoreFromStorage(): void {
  const next = readInitialState();
  if (
    next.showAllTools !== state.showAllTools ||
    next.onboardingBypassed !== state.onboardingBypassed
  ) {
    state = next;
    notify();
  }
}

export function resetStageVisibilityStore(): void {
  writeStoredBoolean(SHOW_ALL_TOOLS_STORAGE_KEY, false);
  writeStoredBoolean(ONBOARDING_BYPASSED_STORAGE_KEY, false);
  state = { showAllTools: false, onboardingBypassed: false };
  notify();
}

function isTabbedWorkspace(value: string): value is TabbedWorkspaceId {
  return value === "studio" || value === "radar" || value === "vault" || value === "lab";
}

export function ensureToolVisibleForNavigation(
  route: AgentUiRoute,
  tab: string | undefined,
  stage: StageTier,
): boolean {
  if (state.showAllTools) {
    return false;
  }
  if (!isRouteVisible(route, stage, false)) {
    setShowAllTools(true);
    return true;
  }
  const workspace = ROUTE_TO_WORKSPACE[route];
  if (
    tab !== undefined &&
    isTabbedWorkspace(workspace) &&
    !isTabVisible(workspace, tab, stage, false)
  ) {
    setShowAllTools(true);
    return true;
  }
  return false;
}

export function useShowAllTools(): readonly [boolean, (next: boolean) => void] {
  const snap = useSyncExternalStore(
    subscribeStageUiStore,
    getStageUiStoreSnapshot,
    getStageUiStoreSnapshot,
  );
  return [snap.showAllTools, setShowAllTools];
}

export function useOnboardingBypassed(): readonly [boolean, (next: boolean) => void] {
  const snap = useSyncExternalStore(
    subscribeStageUiStore,
    getStageUiStoreSnapshot,
    getStageUiStoreSnapshot,
  );
  return [snap.onboardingBypassed, setOnboardingBypassed];
}
