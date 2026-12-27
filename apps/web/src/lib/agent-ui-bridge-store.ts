import { createToaster } from "@ui-sdk/react/toast";
import {
  type AgentUiBridgeSnapshot,
  type BridgeSlotKey,
  EMPTY_BRIDGE_SNAPSHOT,
} from "./agent-ui-bridge-state";
import {
  type AgentUiCommandEnvelope,
  type AgentUiContextMode,
  type AgentUiFocusKind,
  type AgentUiPanel,
  type AgentUiRoute,
  type ParsedAgentUiCommand,
  type StageStudioCommandPayload,
  parseAgentUiCommandEnvelope,
} from "./agent-ui-bridge-types";

export * from "./agent-ui-bridge-state";

export const agentUiToaster = createToaster({ duration: 8000 });

const MAX_SEEN_COMMANDS = 200;
const BEACON_DURATION_MS = 3500;
const DOM_POLL_INTERVAL_MS = 50;
const DOM_POLL_MAX_ATTEMPTS = 50;
const FOCUS_DESTINATIONS: Readonly<
  Record<AgentUiFocusKind, { readonly route: AgentUiRoute; readonly tab: string }>
> = {
  story: { route: "/vault", tab: "stories" },
  post: { route: "/studio", tab: "composer" },
  quote_candidate: { route: "/radar", tab: "trains" },
  crm_contact: { route: "/radar", tab: "why" },
  repair_row: { route: "/lab", tab: "repair" },
  experiment: { route: "/lab", tab: "repair" },
};

let storeState: AgentUiBridgeSnapshot = EMPTY_BRIDGE_SNAPSHOT;
let commandSeq = 0;
let beaconClearTimer: ReturnType<typeof setTimeout> | null = null;
const activePollTimers = new Set<ReturnType<typeof setInterval>>();
const seenCommandIds = new Set<string>();
const seenOrder: string[] = [];
const listeners = new Set<() => void>();

function setStoreState(patch: Partial<AgentUiBridgeSnapshot>): void {
  storeState = { ...storeState, ...patch };
  for (const listener of listeners) {
    listener();
  }
}

function rememberCommandId(commandId: string): boolean {
  if (seenCommandIds.has(commandId)) {
    return false;
  }
  seenCommandIds.add(commandId);
  seenOrder.push(commandId);
  while (seenOrder.length > MAX_SEEN_COMMANDS) {
    const oldest = seenOrder.shift();
    if (oldest !== undefined) {
      seenCommandIds.delete(oldest);
    }
  }
  return true;
}

function applyStageStudio(
  seq: number,
  commandId: string,
  payload: StageStudioCommandPayload,
): Partial<AgentUiBridgeSnapshot> {
  const base: Partial<AgentUiBridgeSnapshot> = {
    pendingNavigation: { seq, commandId, route: "/studio" },
    pendingStudioStages: [...storeState.pendingStudioStages, { seq, commandId, payload }],
  };
  if (payload.target === "intro") {
    const fallback = payload.content === undefined ? [] : payload.content.split(/\r?\n/u);
    return {
      ...base,
      pendingIntroStage: { seq, commandId, lines: payload.lines ?? fallback, title: payload.title },
    };
  }
  if (payload.target === "chart" && payload.chartAssetId !== undefined) {
    return {
      ...base,
      pendingChartStage: {
        seq,
        commandId,
        chartAssetId: payload.chartAssetId,
        title: payload.title,
      },
    };
  }
  return base;
}

function applyOpenPanel(
  seq: number,
  commandId: string,
  panel: AgentUiPanel,
  postId?: string,
): Partial<AgentUiBridgeSnapshot> {
  if (panel === "publish_gate" || panel === "ship_or_trash") {
    return {
      pendingNavigation: { seq, commandId, route: "/studio" },
      pendingPanel: { seq, commandId, panel, postId },
    };
  }
  if (panel === "provider_settings") {
    return {
      pendingNavigation: { seq, commandId, route: "/settings" },
      pendingRouteTab: { seq, commandId, route: "/settings", tab: "ai-providers" },
    };
  }
  return { pendingPanel: { seq, commandId, panel } };
}

function applySetContext(
  seq: number,
  commandId: string,
  mode: AgentUiContextMode,
  value: string | number,
): Partial<AgentUiBridgeSnapshot> {
  const route: AgentUiRoute =
    mode === "calibration_step" ? "/calibration" : mode === "quest_day" ? "/" : "/studio";
  return {
    pendingNavigation: { seq, commandId, route },
    pendingContext: { seq, commandId, mode, value },
  };
}

function buildPatchForCommand(
  seq: number,
  cmd: ParsedAgentUiCommand,
): Partial<AgentUiBridgeSnapshot> {
  if (cmd.action === "navigate") {
    const tab = cmd.payload.tab;
    return {
      pendingNavigation: { seq, commandId: cmd.commandId, route: cmd.payload.route },
      ...(tab === undefined
        ? {}
        : { pendingRouteTab: { seq, commandId: cmd.commandId, route: cmd.payload.route, tab } }),
    };
  }
  if (cmd.action === "stage_studio") {
    return applyStageStudio(seq, cmd.commandId, cmd.payload);
  }
  if (cmd.action === "open_panel") {
    return applyOpenPanel(seq, cmd.commandId, cmd.payload.panel, cmd.payload.postId);
  }
  if (cmd.action === "focus_item") {
    const dest = FOCUS_DESTINATIONS[cmd.payload.kind];
    return {
      pendingNavigation: { seq, commandId: cmd.commandId, route: dest.route },
      pendingRouteTab: { seq, commandId: cmd.commandId, route: dest.route, tab: dest.tab },
      pendingFocus: { seq, commandId: cmd.commandId, kind: cmd.payload.kind, id: cmd.payload.id },
    };
  }
  if (cmd.action === "set_context") {
    return applySetContext(seq, cmd.commandId, cmd.payload.mode, cmd.payload.value);
  }
  return {
    pendingNotifications: [
      ...storeState.pendingNotifications,
      { seq, commandId: cmd.commandId, payload: cmd.payload },
    ],
  };
}

function clearFocusedDomBeacons(): void {
  if (typeof document === "undefined") return;
  for (const prev of document.querySelectorAll('[data-agent-focused="true"]')) {
    if (prev instanceof HTMLElement) delete prev.dataset.agentFocused;
  }
}

export function dispatchAgentUiCommand(
  raw: unknown,
  options: { readonly bypassDedupe?: boolean } = {},
): boolean {
  const parsed = parseAgentUiCommandEnvelope(raw);
  if (parsed === null || (options.bypassDedupe !== true && !rememberCommandId(parsed.commandId))) {
    return false;
  }
  commandSeq += 1;
  setStoreState({ ...buildPatchForCommand(commandSeq, parsed), lastCommand: parsed });
  return true;
}

export function replayAgentUiCommand(
  command: AgentUiCommandEnvelope | ParsedAgentUiCommand,
): boolean {
  return dispatchAgentUiCommand(command, { bypassDedupe: true });
}

export function triggerAgentFocusBeacon(key: string, element?: Element | null): void {
  if (beaconClearTimer !== null) clearTimeout(beaconClearTimer);
  clearFocusedDomBeacons();
  if (element instanceof HTMLElement) {
    if (typeof element.scrollIntoView === "function") {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    element.dataset.agentFocused = "true";
  }
  setStoreState({ activeBeaconKey: key });
  beaconClearTimer = setTimeout(() => {
    beaconClearTimer = null;
    clearFocusedDomBeacons();
    setStoreState({ activeBeaconKey: null });
  }, BEACON_DURATION_MS);
}

export function pollForDomElementAndBeacon(
  beaconKey: string,
  findElement: () => Element | null,
  onSettled?: () => void,
): () => void {
  const immediate = findElement();
  if (immediate !== null) {
    onSettled?.();
    triggerAgentFocusBeacon(beaconKey, immediate);
    return () => {};
  }
  let attempts = 0;
  const timer = setInterval(() => {
    attempts += 1;
    const found = findElement();
    if (found !== null) {
      clearInterval(timer);
      activePollTimers.delete(timer);
      onSettled?.();
      triggerAgentFocusBeacon(beaconKey, found);
      return;
    }
    if (attempts >= DOM_POLL_MAX_ATTEMPTS) {
      clearInterval(timer);
      activePollTimers.delete(timer);
      onSettled?.();
    }
  }, DOM_POLL_INTERVAL_MS);
  activePollTimers.add(timer);
  return () => {
    clearInterval(timer);
    activePollTimers.delete(timer);
  };
}

export function consumeAgentBridgeSlot(slot: BridgeSlotKey, seq: number): void {
  if (storeState[slot]?.seq === seq) setStoreState({ [slot]: null });
}

export function consumeAgentStudioStages(seqs: readonly number[]): void {
  if (seqs.length === 0 || storeState.pendingStudioStages.length === 0) return;
  const consumed = new Set(seqs);
  const remaining = storeState.pendingStudioStages.filter((item) => !consumed.has(item.seq));
  if (remaining.length !== storeState.pendingStudioStages.length) {
    setStoreState({ pendingStudioStages: remaining });
  }
}

export function consumeAgentNotifications(seqs: readonly number[]): void {
  if (seqs.length === 0 || storeState.pendingNotifications.length === 0) return;
  const consumed = new Set(seqs);
  const remaining = storeState.pendingNotifications.filter((item) => !consumed.has(item.seq));
  if (remaining.length !== storeState.pendingNotifications.length) {
    setStoreState({ pendingNotifications: remaining });
  }
}

export function resetAgentUiBridgeStore(): void {
  if (beaconClearTimer !== null) clearTimeout(beaconClearTimer);
  beaconClearTimer = null;
  for (const timer of activePollTimers) {
    clearInterval(timer);
  }
  activePollTimers.clear();
  seenCommandIds.clear();
  seenOrder.length = 0;
  commandSeq = 0;
  storeState = EMPTY_BRIDGE_SNAPSHOT;
  agentUiToaster.dismiss();
  setStoreState({});
}

export function subscribeAgentUiBridge(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAgentUiBridgeSnapshot(): AgentUiBridgeSnapshot {
  return storeState;
}
