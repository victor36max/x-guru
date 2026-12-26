import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, makeLiveSnapshot, renderWithQuery } from "../test/test-helpers";
import { LiveEventsProvider, useLiveEvents } from "./live-events";

class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  readonly listeners = new Map<string, Set<EventListener>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: string, event: Event) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  close() {
    this.closed = true;
  }
}

function LiveProbe() {
  const { snapshot, sseConnected, nowMs } = useLiveEvents();
  return (
    <div>
      <span data-testid="sse-status">{sseConnected ? "connected" : "disconnected"}</span>
      <span data-testid="reply-count">{String(snapshot?.dailyReplyCap.count ?? -1)}</span>
      <span data-testid="now-ms">{String(nowMs)}</span>
    </div>
  );
}

function makeSnapshotReply(count: number) {
  return jsonResponse(
    makeLiveSnapshot({
      dailyReplyCap: { replyDate: "2026-12-26", count, capStatus: "ok" },
    }),
  );
}

async function runSseLifecycle(): Promise<boolean> {
  Reflect.set(globalThis, "EventSource", MockEventSource);
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(makeSnapshotReply(5));

  const { unmount } = renderWithQuery(
    <LiveEventsProvider>
      <LiveProbe />
    </LiveEventsProvider>,
  );
  await waitFor(() => {
    expect(screen.getByTestId("reply-count").textContent).toBe("5");
  });

  const source = MockEventSource.instances[0];
  expect(source?.url).toBe("/api/events/stream");

  const connectedData = JSON.stringify(
    makeLiveSnapshot({ dailyReplyCap: { replyDate: "2026-12-26", count: 22, capStatus: "ok" } }),
  );
  act(() => {
    source?.emit("connected", new MessageEvent("connected", { data: connectedData }));
    source?.emit("connected", new MessageEvent("connected", { data: "{bad json" }));
  });
  expect(screen.getByTestId("sse-status").textContent).toBe("connected");
  expect(screen.getByTestId("reply-count").textContent).toBe("22");

  fetchMock.mockResolvedValueOnce(makeSnapshotReply(31));
  act(() => {
    source?.emit("db.changed", new Event("db.changed"));
  });
  await waitFor(() => {
    expect(screen.getByTestId("reply-count").textContent).toBe("31");
  });

  act(() => {
    source?.emit("error", new Event("error"));
  });
  expect(screen.getByTestId("sse-status").textContent).toBe("disconnected");

  unmount();
  return source?.closed === true;
}

describe("LiveEventsProvider", () => {
  const originalEventSource = globalThis.EventSource;

  afterEach(() => {
    MockEventSource.instances = [];
    Reflect.set(globalThis, "EventSource", originalEventSource);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("throws when useLiveEvents is called outside provider", () => {
    expect(() => renderWithQuery(<LiveProbe />)).toThrow(
      "useLiveEvents must be used inside LiveEventsProvider",
    );
  });

  it("subscribes to SSE, applies connected snapshot, handles errors, and invalidates on db.changed", async () => {
    expect(await runSseLifecycle()).toBe(true);
  });
});
