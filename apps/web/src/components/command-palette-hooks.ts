import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { fetchStarters, fetchStories, queryKeys, toggleXApi, useAskAgent } from "../lib";
import type { WorkspaceRoutePath } from "./workspace-nav-config";

const VALID_PATHS: readonly WorkspaceRoutePath[] = [
  "/",
  "/studio",
  "/radar",
  "/vault",
  "/lab",
  "/calibration",
  "/settings",
];

export interface PreparedStarter {
  readonly id: string;
  readonly number: number;
  readonly text: string;
  readonly keywords: string[];
}

export interface PreparedStory {
  readonly id: string;
  readonly title: string;
  readonly keywords: string[];
}

function resolvePaletteError(startersErr: boolean, storiesErr: boolean): string | null {
  if (startersErr && storiesErr) {
    return "Could not load Post Starters or Story Bank.";
  }
  if (startersErr) {
    return "Could not load Post Starters.";
  }
  if (storiesErr) {
    return "Could not load Story Bank.";
  }
  return null;
}

export function usePaletteQueries(open: boolean) {
  const startersQuery = useQuery({
    queryKey: queryKeys.starters,
    queryFn: fetchStarters,
    enabled: open,
    staleTime: 300_000,
  });
  const storiesQuery = useQuery({
    queryKey: queryKeys.stories,
    queryFn: fetchStories,
    enabled: open,
    staleTime: 60_000,
  });
  const starterItems = useMemo<PreparedStarter[]>(
    () =>
      (startersQuery.data?.starters ?? []).map((s) => ({
        id: s.id,
        number: s.number,
        text: s.text,
        keywords: [s.category, `starter ${String(s.number)}`],
      })),
    [startersQuery.data],
  );
  const storyItems = useMemo<PreparedStory[]>(
    () =>
      (storiesQuery.data?.stories ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        keywords: [s.sharpDetail, s.onlyIKnowFact],
      })),
    [storiesQuery.data],
  );
  const retryQueries = useCallback(() => {
    if (startersQuery.isError) {
      void startersQuery.refetch();
    }
    if (storiesQuery.isError) {
      void storiesQuery.refetch();
    }
  }, [startersQuery, storiesQuery]);
  return {
    starterItems,
    storyItems,
    isLoading: startersQuery.isLoading || storiesQuery.isLoading,
    errorMessage: resolvePaletteError(startersQuery.isError, storiesQuery.isError),
    retryQueries,
  };
}

export function usePaletteAction(
  xApiEnabled: boolean,
  closePalette: () => void,
  setToggleError: (msg: string | null) => void,
) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openDrawer } = useAskAgent();
  const toggleMutation = useMutation({
    mutationFn: (nextEnabled: boolean) => toggleXApi(nextEnabled),
    onSuccess: () => {
      setToggleError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
    onError: (err) => {
      setToggleError(err instanceof Error ? err.message : "Could not update X API toggle.");
    },
  });
  const handleAction = useCallback(
    (value: string) => {
      closePalette();
      if (value === "action:ask-agent") {
        openDrawer();
        return;
      }
      if (value === "action:toggle-xapi") {
        setToggleError(null);
        toggleMutation.mutate(!xApiEnabled);
        return;
      }
      if (value.startsWith("route:")) {
        const matched = VALID_PATHS.find((path) => path === value.slice("route:".length));
        if (matched !== undefined) void navigate({ to: matched });
        return;
      }
      if (value.startsWith("starter:")) void navigate({ to: "/studio" });
      else if (value.startsWith("story:")) void navigate({ to: "/vault" });
    },
    [closePalette, navigate, openDrawer, setToggleError, toggleMutation, xApiEnabled],
  );
  return { handleAction, togglePending: toggleMutation.isPending };
}
