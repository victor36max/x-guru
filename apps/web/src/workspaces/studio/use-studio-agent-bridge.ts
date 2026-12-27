import { POST_STARTERS, type StageTier } from "@x-guru/core";
import { useCallback, useEffect, useRef } from "react";
import {
  type PendingContextChange,
  type PendingPanelOpen,
  type PendingStudioStage,
  type PostDto,
  type StageStudioCommandPayload,
  consumeAgentBridgeSlot,
  consumeAgentStudioStages,
  ensureToolVisibleForNavigation,
  fetchPostDetails,
  pollForDomElementAndBeacon,
  useAgentRouteTab,
  useAgentUiBridgeStore,
} from "../../lib";
import { type StudioDraftState, type StudioTabId, draftFromPost } from "./studio-state";

const VALID_STUDIO_TABS: readonly StudioTabId[] = [
  "composer",
  "hooks",
  "intro",
  "list_cleaner",
  "visual_canvas",
  "story_series",
  "v2_studio",
  "multiplier",
  "queue",
];

function isStudioTab(value: string): value is StudioTabId {
  return (VALID_STUDIO_TABS as readonly string[]).includes(value);
}

export interface StudioAgentBridgeParams {
  readonly allPosts: readonly PostDto[];
  readonly stageTier: StageTier;
  readonly setActiveTab: (tab: StudioTabId) => void;
  readonly setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>;
  readonly setGateOpen: (open: boolean) => void;
  readonly setSavedMessage: (msg: string | null) => void;
  readonly setErrorMessage: (msg: string | null) => void;
}

function applyComposerStage(payload: StageStudioCommandPayload, p: StudioAgentBridgeParams): void {
  const content = payload.content?.trim() ?? "";
  if (content.length === 0) {
    return;
  }
  p.setDraft((prev) => ({ ...prev, body: content, numericQaVerified: false }));
  p.setActiveTab("composer");
  p.setErrorMessage(null);
  p.setSavedMessage(
    payload.title === undefined
      ? "Staged editable draft in Composer — review and edit before publishing."
      : `Staged "${payload.title}" in Composer — review and edit before publishing.`,
  );
}

function applyHooksStage(payload: StageStudioCommandPayload, p: StudioAgentBridgeParams): void {
  const lines = (payload.lines ?? []).map((line) => line.trim()).filter((line) => line.length > 0);
  if (lines.length === 0) {
    return;
  }
  p.setDraft((prev) => ({
    ...prev,
    hooks: prev.hooks.map((slot, idx) => ({
      ...slot,
      text: lines[idx] ?? slot.text,
      selected: false,
    })),
  }));
  p.setActiveTab("hooks");
  p.setErrorMessage(null);
  p.setSavedMessage(
    `Staged ${String(Math.min(5, lines.length))} candidate hooks in 5-Hook Lab — pick and edit your favorite.`,
  );
}

function applyStarterStage(payload: StageStudioCommandPayload, p: StudioAgentBridgeParams): void {
  const starterId = payload.starterId?.trim() ?? "";
  if (starterId.length === 0) {
    return;
  }
  const starter = POST_STARTERS.find((item) => item.id === starterId);
  const body =
    payload.content !== undefined && payload.content.trim().length > 0
      ? payload.content.trim()
      : (starter?.text ?? "");
  p.setDraft((prev) => ({
    ...prev,
    starterId,
    ...(body.length > 0 ? { body, numericQaVerified: false } : {}),
  }));
  p.setActiveTab("composer");
  p.setErrorMessage(null);
  p.setSavedMessage(
    starter === undefined
      ? `Staged starter (${starterId}) in Composer — fill in your lived detail.`
      : `Staged starter #${String(starter.number)} in Composer — fill in your lived detail.`,
  );
}

function loadPostForPanel(
  postId: string,
  allPosts: readonly PostDto[],
  setDraft: StudioAgentBridgeParams["setDraft"],
): void {
  const local = allPosts.find((item) => item.id === postId);
  if (local !== undefined) {
    setDraft(draftFromPost(local));
    return;
  }
  void (async () => {
    try {
      const details = await fetchPostDetails(postId);
      setDraft(draftFromPost(details.post, details.hooks));
    } catch {
      // Keep current draft if post lookup fails.
    }
  })();
}

function findShipOrTrashStrip(): Element | null {
  return (
    document.querySelector('[data-testid="ship-or-trash-banner"]') ??
    document.querySelector('[data-testid="studio-scratchpad-strip"]')
  );
}

function useStudioContextEffect(
  pendingContext: PendingContextChange | null,
  stageTier: StageTier,
  setActiveTab: (tab: StudioTabId) => void,
): void {
  useEffect(() => {
    if (pendingContext?.mode !== "studio_mode") {
      return;
    }
    const modeValue = String(pendingContext.value);
    consumeAgentBridgeSlot("pendingContext", pendingContext.seq);
    if (isStudioTab(modeValue)) {
      ensureToolVisibleForNavigation("/studio", modeValue, stageTier);
      setActiveTab(modeValue);
    }
  }, [pendingContext, setActiveTab, stageTier]);
}

function applyStudioStageItem(
  payload: StageStudioCommandPayload,
  deps: StudioAgentBridgeParams,
): void {
  if (payload.target === "composer") {
    applyComposerStage(payload, deps);
  } else if (payload.target === "hooks") {
    ensureToolVisibleForNavigation("/studio", "hooks", deps.stageTier);
    applyHooksStage(payload, deps);
  } else if (payload.target === "starter") {
    applyStarterStage(payload, deps);
  } else if (payload.target === "intro") {
    deps.setActiveTab("intro");
  } else {
    ensureToolVisibleForNavigation("/studio", "visual_canvas", deps.stageTier);
    deps.setActiveTab("visual_canvas");
  }
}

function useStudioStageEffect(
  pendingStudioStages: readonly PendingStudioStage[],
  p: StudioAgentBridgeParams,
): void {
  const {
    allPosts,
    stageTier,
    setActiveTab,
    setDraft,
    setGateOpen,
    setSavedMessage,
    setErrorMessage,
  } = p;
  useEffect(() => {
    if (pendingStudioStages.length === 0) {
      return;
    }
    const items = [...pendingStudioStages];
    consumeAgentStudioStages(items.map((item) => item.seq));
    const deps = {
      allPosts,
      stageTier,
      setActiveTab,
      setDraft,
      setGateOpen,
      setSavedMessage,
      setErrorMessage,
    };
    for (const item of items) {
      applyStudioStageItem(item.payload, deps);
    }
  }, [
    allPosts,
    pendingStudioStages,
    setActiveTab,
    setDraft,
    setErrorMessage,
    setGateOpen,
    setSavedMessage,
    stageTier,
  ]);
}

function useStudioPanelEffect(
  pendingPanel: PendingPanelOpen | null,
  allPosts: readonly PostDto[],
  setDraft: StudioAgentBridgeParams["setDraft"],
  setActiveTab: (tab: StudioTabId) => void,
  setGateOpen: (open: boolean) => void,
): void {
  const cancelPollRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      cancelPollRef.current?.();
      cancelPollRef.current = null;
    },
    [],
  );
  useEffect(() => {
    if (pendingPanel === null) {
      return;
    }
    const { seq, panel, postId } = pendingPanel;
    if (panel !== "publish_gate" && panel !== "ship_or_trash") {
      return;
    }
    consumeAgentBridgeSlot("pendingPanel", seq);
    if (postId !== undefined) {
      loadPostForPanel(postId, allPosts, setDraft);
    }
    if (panel === "publish_gate") {
      setGateOpen(true);
      return;
    }
    setActiveTab("composer");
    cancelPollRef.current?.();
    cancelPollRef.current = pollForDomElementAndBeacon("panel:ship_or_trash", findShipOrTrashStrip);
  }, [allPosts, pendingPanel, setActiveTab, setDraft, setGateOpen]);
}

export function useStudioAgentBridge(p: StudioAgentBridgeParams): void {
  const snap = useAgentUiBridgeStore();
  const { setActiveTab } = p;
  const handleRouteTab = useCallback(
    (tab: string) => {
      if (isStudioTab(tab)) {
        setActiveTab(tab);
      }
    },
    [setActiveTab],
  );
  useAgentRouteTab("/studio", handleRouteTab);
  useStudioContextEffect(snap.pendingContext, p.stageTier, setActiveTab);
  useStudioStageEffect(snap.pendingStudioStages, p);
  useStudioPanelEffect(snap.pendingPanel, p.allPosts, p.setDraft, setActiveTab, p.setGateOpen);
}
