import { useCallback, useRef } from "react";
import { type PostDto, fetchPostDetails } from "../../lib";
import {
  type HookSlotDraft,
  type StudioDraftState,
  type StudioTabId,
  buildEmptyDraft,
  draftFromPost,
  replaceFirstLine,
} from "./studio-state";

const VALID_TABS: readonly StudioTabId[] = [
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
const isStudioTab = (value: string): value is StudioTabId =>
  (VALID_TABS as readonly string[]).includes(value);

function mergeDraftPatch(
  prev: StudioDraftState,
  patch: Partial<StudioDraftState>,
): StudioDraftState {
  const bodyChanged = patch.body !== undefined && patch.body !== prev.body;
  const resetNumericQa = bodyChanged && patch.numericQaVerified === undefined;
  return { ...prev, ...patch, ...(resetNumericQa ? { numericQaVerified: false } : {}) };
}

function promoteHookSlot(prev: StudioDraftState, slot: 1 | 2 | 3 | 4 | 5): StudioDraftState {
  const target = prev.hooks.find((h) => h.slot === slot);
  if (target === undefined || target.text.trim().length === 0) {
    return prev;
  }
  return mergeDraftPatch(prev, {
    hooks: prev.hooks.map((h) => ({ ...h, selected: h.slot === slot })),
    hookArchetype: target.archetype ?? prev.hookArchetype,
    body: replaceFirstLine(prev.body, target.text),
  });
}

export function useHookAndStarterCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setActiveTab: (tab: StudioTabId) => void,
  setSavedMessage: (m: string | null) => void,
) {
  const onPromoteHook = useCallback(
    (slot: 1 | 2 | 3 | 4 | 5) => {
      setDraft((prev) => promoteHookSlot(prev, slot));
      setActiveTab("composer");
      setSavedMessage(`Promoted Hook #${String(slot)} into Composer Line 1.`);
    },
    [setActiveTab, setDraft, setSavedMessage],
  );
  const onLaunchStarter = useCallback(
    (p: {
      readonly starterId: string;
      readonly filledLine: string;
      readonly storyId: string | null;
      readonly storyContext: string | null;
    }) => {
      setDraft((prev) =>
        mergeDraftPatch(prev, {
          starterId: p.starterId,
          storyId: p.storyId,
          body: p.storyContext === null ? p.filledLine : `${p.filledLine}\n\n${p.storyContext}`,
          hooks: prev.hooks.map((h) =>
            h.slot === 1 && h.text.trim().length === 0 ? { ...h, text: p.filledLine } : h,
          ),
        }),
      );
      setActiveTab("composer");
      setSavedMessage("Loaded starter into Composer.");
    },
    [setActiveTab, setDraft, setSavedMessage],
  );
  return { onPromoteHook, onLaunchStarter };
}

export function useLoadAndPatchCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setActiveTab: (tab: StudioTabId) => void,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  const loadRequestRef = useRef(0);
  const onPatchDraft = useCallback(
    (patch: Partial<StudioDraftState>) => {
      loadRequestRef.current += 1;
      setDraft((prev) => mergeDraftPatch(prev, patch));
      setSavedMessage(null);
      setErrorMessage(null);
    },
    [setDraft, setErrorMessage, setSavedMessage],
  );
  const onLoadPost = useCallback(
    (post: PostDto) => {
      loadRequestRef.current += 1;
      const reqId = loadRequestRef.current;
      setDraft(draftFromPost(post));
      setActiveTab("composer");
      setSavedMessage(null);
      setErrorMessage(null);
      void (async () => {
        try {
          const details = await fetchPostDetails(post.id);
          setDraft((prev) =>
            prev.postId === post.id && loadRequestRef.current === reqId
              ? draftFromPost(details.post, details.hooks)
              : prev,
          );
        } catch {
          // Keep list-level post already loaded.
        }
      })();
    },
    [setActiveTab, setDraft, setErrorMessage, setSavedMessage],
  );
  return { onPatchDraft, onLoadPost };
}

export function useStudioViewCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setActiveTab: (tab: StudioTabId) => void,
  setGateOpen: (v: boolean) => void,
  setSavedMessage: (m: string | null) => void,
  setErrorMessage: (m: string | null) => void,
) {
  return {
    onTabChange: useCallback(
      (v: string | null) => {
        if (v !== null && isStudioTab(v)) {
          setActiveTab(v);
        }
      },
      [setActiveTab],
    ),
    onStartFresh: useCallback(() => {
      setDraft(buildEmptyDraft());
      setSavedMessage(null);
      setErrorMessage(null);
    }, [setDraft, setErrorMessage, setSavedMessage]),
    onOpenHookLab: useCallback(() => {
      setActiveTab("hooks");
    }, [setActiveTab]),
    onOpenPublishGate: useCallback(() => {
      setGateOpen(true);
    }, [setGateOpen]),
    onUpdateHooks: useCallback(
      (hooks: readonly HookSlotDraft[]) => {
        setDraft((p) => ({ ...p, hooks }));
      },
      [setDraft],
    ),
    onPublishedOrQueued: useCallback(() => {
      setDraft(buildEmptyDraft());
      setErrorMessage(null);
      setSavedMessage("Post cleared the 5-Check Publish Gate — Composer reset for your next post.");
    }, [setDraft, setErrorMessage, setSavedMessage]),
  };
}

function buildGeneratedDraft(prev: StudioDraftState, patch: Partial<StudioDraftState>) {
  return mergeDraftPatch({ ...buildEmptyDraft(), topicPillarId: prev.topicPillarId }, patch);
}

function useListTransferCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  applyAndSwitch: (patch: Partial<StudioDraftState>, message: string) => void,
) {
  const onUpdateListBody = useCallback(
    (body: string) => {
      setDraft((prev) => mergeDraftPatch(prev, { body }));
    },
    [setDraft],
  );
  const onUpdateOmission = useCallback(
    (deliberateOmission: string) => {
      setDraft((p) => ({ ...p, deliberateOmission }));
    },
    [setDraft],
  );
  const onLoadList = useCallback(
    (body: string, deliberateOmission: string) => {
      applyAndSwitch(
        { shape: "list", body, deliberateOmission },
        "Loaded bookmarkable list into Composer.",
      );
    },
    [applyAndSwitch],
  );
  return { onUpdateListBody, onUpdateOmission, onLoadList };
}

export function useStudioTransferCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setActiveTab: (tab: StudioTabId) => void,
  setSavedMessage: (m: string | null) => void,
) {
  const applyAndSwitch = useCallback(
    (patch: Partial<StudioDraftState>, message: string) => {
      setDraft((prev) => mergeDraftPatch(prev, patch));
      setActiveTab("composer");
      setSavedMessage(message);
    },
    [setActiveTab, setDraft, setSavedMessage],
  );
  const onSendIntro = useCallback(
    (body: string) => {
      applyAndSwitch({ kind: "intro", body }, "Loaded 4-line intro into Composer.");
    },
    [applyAndSwitch],
  );
  const onApplyCleaned = useCallback(
    (body: string) => {
      applyAndSwitch({ body }, "Applied plain human English copy to Composer.");
    },
    [applyAndSwitch],
  );
  const onLoadGeneratedDraft = useCallback(
    (patch: Partial<StudioDraftState>, message: string) => {
      setDraft((prev) => buildGeneratedDraft(prev, patch));
      setActiveTab("composer");
      setSavedMessage(message);
    },
    [setActiveTab, setDraft, setSavedMessage],
  );
  return {
    onSendIntro,
    onApplyCleaned,
    onLoadGeneratedDraft,
    ...useListTransferCallbacks(setDraft, applyAndSwitch),
  };
}
