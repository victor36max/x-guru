import { useCallback } from "react";
import { type PostDto, fetchPostDetails } from "../../lib";
import {
  type HookSlotDraft,
  type StudioDraftState,
  type StudioTabId,
  buildEmptyDraft,
  draftFromPost,
  replaceFirstLine,
} from "./studio-state";

const VALID_TABS: readonly StudioTabId[] = ["composer", "hooks", "intro", "list_cleaner", "queue"];
const isStudioTab = (value: string): value is StudioTabId =>
  (VALID_TABS as readonly string[]).includes(value);

export function useHookAndStarterCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setActiveTab: (tab: StudioTabId) => void,
  setSavedMessage: (m: string | null) => void,
) {
  const onPromoteHook = useCallback(
    (slot: 1 | 2 | 3 | 4 | 5) => {
      setDraft((prev) => {
        const target = prev.hooks.find((h) => h.slot === slot);
        if (target === undefined || target.text.trim().length === 0) {
          return prev;
        }
        return {
          ...prev,
          hooks: prev.hooks.map((h) => ({ ...h, selected: h.slot === slot })),
          hookArchetype: target.archetype ?? prev.hookArchetype,
          body: replaceFirstLine(prev.body, target.text),
        };
      });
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
      setDraft((prev) => ({
        ...prev,
        starterId: p.starterId,
        storyId: p.storyId,
        body: p.storyContext === null ? p.filledLine : `${p.filledLine}\n\n${p.storyContext}`,
        hooks: prev.hooks.map((h) =>
          h.slot === 1 && h.text.trim().length === 0 ? { ...h, text: p.filledLine } : h,
        ),
      }));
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
  const onPatchDraft = useCallback(
    (patch: Partial<StudioDraftState>) => {
      setDraft((prev) => ({ ...prev, ...patch }));
      setSavedMessage(null);
      setErrorMessage(null);
    },
    [setDraft, setErrorMessage, setSavedMessage],
  );

  const onLoadPost = useCallback(
    (post: PostDto) => {
      setDraft(draftFromPost(post));
      setActiveTab("composer");
      setSavedMessage(null);
      setErrorMessage(null);
      void (async () => {
        try {
          const details = await fetchPostDetails(post.id);
          setDraft(draftFromPost(details.post, details.hooks));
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
      setSavedMessage("Post cleared the 5-Check Publish Gate.");
    }, [setSavedMessage]),
  };
}

export function useStudioTransferCallbacks(
  setDraft: React.Dispatch<React.SetStateAction<StudioDraftState>>,
  setActiveTab: (tab: StudioTabId) => void,
  setSavedMessage: (m: string | null) => void,
) {
  return {
    onSendIntro: useCallback(
      (body: string) => {
        setDraft((p) => ({ ...p, kind: "intro", body }));
        setActiveTab("composer");
        setSavedMessage("Loaded 4-line intro into Composer.");
      },
      [setActiveTab, setDraft, setSavedMessage],
    ),
    onUpdateListBody: useCallback(
      (body: string) => {
        setDraft((p) => ({ ...p, body }));
      },
      [setDraft],
    ),
    onUpdateOmission: useCallback(
      (deliberateOmission: string) => {
        setDraft((p) => ({ ...p, deliberateOmission }));
      },
      [setDraft],
    ),
    onLoadList: useCallback(
      (body: string, deliberateOmission: string) => {
        setDraft((p) => ({ ...p, shape: "list", body, deliberateOmission }));
        setActiveTab("composer");
        setSavedMessage("Loaded bookmarkable list into Composer.");
      },
      [setActiveTab, setDraft, setSavedMessage],
    ),
    onApplyCleaned: useCallback(
      (body: string) => {
        setDraft((p) => ({ ...p, body }));
        setActiveTab("composer");
        setSavedMessage("Applied plain human English copy to Composer.");
      },
      [setActiveTab, setDraft, setSavedMessage],
    ),
  };
}
