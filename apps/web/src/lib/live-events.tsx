import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { fetchLiveSnapshot, queryKeys } from "./api-client";
import type { LiveSnapshotDto } from "./api-types";

export interface LiveEventsState {
  readonly snapshot: LiveSnapshotDto | undefined;
  readonly isLoading: boolean;
  readonly sseConnected: boolean;
  readonly nowMs: number;
}

const LiveEventsContext = createContext<LiveEventsState | null>(null);

const INVALIDATION_EVENTS = [
  "audition.update",
  "breakout.alert",
  "reply_cap.updated",
  "xapi.toggle_changed",
  "db.changed",
] as const;

function isLiveSnapshot(raw: unknown): raw is LiveSnapshotDto {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "xApiEnabled" in raw &&
    "activeAuditions" in raw &&
    "dailyReplyCap" in raw
  );
}

function attachSseSubscription(
  queryClient: QueryClient,
  onConnectedChange: (connected: boolean) => void,
): () => void {
  const source = new EventSource("/api/events/stream");

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    void queryClient.invalidateQueries({ queryKey: queryKeys.todayQuest });
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
    void queryClient.invalidateQueries({ queryKey: queryKeys.radarReplies });
    void queryClient.invalidateQueries({ queryKey: queryKeys.radarCrm });
    void queryClient.invalidateQueries({ queryKey: queryKeys.radarTriage });
    void queryClient.invalidateQueries({ queryKey: queryKeys.publishedPosts });
  };

  const handleConnected = (event: Event) => {
    onConnectedChange(true);
    if (event instanceof MessageEvent && typeof event.data === "string") {
      try {
        const parsed: unknown = JSON.parse(event.data);
        if (isLiveSnapshot(parsed)) {
          queryClient.setQueryData(queryKeys.liveSnapshot, parsed);
        }
      } catch {
        // Ignore malformed SSE frame and keep existing query snapshot.
      }
    }
  };

  const handleError = () => {
    onConnectedChange(false);
  };

  source.addEventListener("connected", handleConnected);
  for (const eventName of INVALIDATION_EVENTS) {
    source.addEventListener(eventName, invalidateAll);
  }
  source.addEventListener("error", handleError);

  return () => {
    source.removeEventListener("connected", handleConnected);
    for (const eventName of INVALIDATION_EVENTS) {
      source.removeEventListener(eventName, invalidateAll);
    }
    source.removeEventListener("error", handleError);
    source.close();
  };
}

export function LiveEventsProvider({ children }: { readonly children: ReactNode }) {
  const queryClient = useQueryClient();
  const [sseConnected, setSseConnected] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const snapshotQuery = useQuery({
    queryKey: queryKeys.liveSnapshot,
    queryFn: fetchLiveSnapshot,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const cleanup =
      typeof EventSource === "undefined"
        ? undefined
        : attachSseSubscription(queryClient, setSseConnected);
    return cleanup;
  }, [queryClient]);

  const activeAuditionCount = snapshotQuery.data?.activeAuditions.length ?? 0;

  useEffect(() => {
    const timer =
      activeAuditionCount === 0
        ? undefined
        : window.setInterval(() => {
            setNowMs(Date.now());
          }, 1000);
    return timer === undefined
      ? undefined
      : () => {
          window.clearInterval(timer);
        };
  }, [activeAuditionCount]);

  const value = useMemo<LiveEventsState>(
    () => ({
      snapshot: snapshotQuery.data,
      isLoading: snapshotQuery.isLoading,
      sseConnected,
      nowMs,
    }),
    [snapshotQuery.data, snapshotQuery.isLoading, sseConnected, nowMs],
  );

  return <LiveEventsContext.Provider value={value}>{children}</LiveEventsContext.Provider>;
}

export function useLiveEvents(): LiveEventsState {
  const ctx = useContext(LiveEventsContext);
  if (ctx === null) {
    throw new Error("useLiveEvents must be used inside LiveEventsProvider");
  }
  return ctx;
}
