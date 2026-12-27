import type {
  AgentUiContextMode,
  AgentUiFocusKind,
  AgentUiPanel,
  AgentUiRoute,
  NotifyCommandPayload,
  ParsedAgentUiCommand,
  StageStudioCommandPayload,
} from "./agent-ui-bridge-types";

export interface PendingRouteNav {
  readonly seq: number;
  readonly commandId: string;
  readonly route: AgentUiRoute;
}

export interface PendingStudioStage {
  readonly seq: number;
  readonly commandId: string;
  readonly payload: StageStudioCommandPayload;
}

export interface PendingPanelOpen {
  readonly seq: number;
  readonly commandId: string;
  readonly panel: AgentUiPanel;
  readonly postId?: string;
}

export interface PendingFocusRequest {
  readonly seq: number;
  readonly commandId: string;
  readonly kind: AgentUiFocusKind;
  readonly id: string;
}

export interface PendingContextChange {
  readonly seq: number;
  readonly commandId: string;
  readonly mode: AgentUiContextMode;
  readonly value: string | number;
}

export interface PendingNotification {
  readonly seq: number;
  readonly commandId: string;
  readonly payload: NotifyCommandPayload;
}

export interface AgentUiBridgeSnapshot {
  readonly pendingNavigation: PendingRouteNav | null;
  readonly pendingRouteTab: {
    readonly seq: number;
    readonly commandId: string;
    readonly route: AgentUiRoute;
    readonly tab: string;
  } | null;
  readonly pendingStudioStage: PendingStudioStage | null;
  readonly pendingIntroStage: {
    readonly seq: number;
    readonly commandId: string;
    readonly lines: readonly string[];
    readonly title?: string;
  } | null;
  readonly pendingChartStage: {
    readonly seq: number;
    readonly commandId: string;
    readonly chartAssetId: string;
    readonly title?: string;
  } | null;
  readonly pendingPanel: PendingPanelOpen | null;
  readonly pendingFocus: PendingFocusRequest | null;
  readonly pendingContext: PendingContextChange | null;
  readonly pendingNotifications: readonly PendingNotification[];
  readonly hasNotified: boolean;
  readonly activeBeaconKey: string | null;
  readonly lastCommand: ParsedAgentUiCommand | null;
}

export const EMPTY_BRIDGE_SNAPSHOT: AgentUiBridgeSnapshot = {
  pendingNavigation: null,
  pendingRouteTab: null,
  pendingStudioStage: null,
  pendingIntroStage: null,
  pendingChartStage: null,
  pendingPanel: null,
  pendingFocus: null,
  pendingContext: null,
  pendingNotifications: [],
  hasNotified: false,
  activeBeaconKey: null,
  lastCommand: null,
};

export type BridgeSlotKey =
  | "pendingNavigation"
  | "pendingRouteTab"
  | "pendingStudioStage"
  | "pendingIntroStage"
  | "pendingChartStage"
  | "pendingPanel"
  | "pendingFocus"
  | "pendingContext";
