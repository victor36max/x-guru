import { vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
} from "../test/test-helpers";
import type { AgentUiCommandEnvelope } from "./agent-ui-bridge";

export class MockBridgeEventSource {
  static instances: MockBridgeEventSource[] = [];
  readonly url: string;
  readonly listeners = new Map<string, Set<EventListener>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockBridgeEventSource.instances.push(this);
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

export function makeUiEnvelope(
  commandId: string,
  action: AgentUiCommandEnvelope["action"],
  payload: Readonly<Record<string, unknown>>,
): AgentUiCommandEnvelope {
  return {
    commandId,
    action,
    payload,
    sessionId: "ag_test_session",
    issuedAt: "2026-12-26T12:00:00.000Z",
  };
}

export function readTextareaValue(element: HTMLElement): string {
  return element instanceof HTMLTextAreaElement ? element.value : "";
}

export function readAgentFocusedAttr(element: Element | null): string | undefined {
  return element instanceof HTMLElement ? element.dataset.agentFocused : undefined;
}

const STATIC_MOCK_ROUTES: readonly (readonly [string, () => unknown])[] = [
  ["/api/profile", () => makeProfileResponse({ handle: "bridge_dev" })],
  ["/api/xapi/status", () => makeXApiStatus()],
  ["/api/events/snapshot", () => makeLiveSnapshot()],
  ["/api/today/quest", () => ({ days: [] })],
  ["/api/today", () => makeTodayResponse()],
  ["/api/posts", () => ({ posts: [] })],
  ["/api/studio/starters", () => ({ starters: [], categories: [] })],
  ["/api/studio/intros", () => ({ versions: [], pinned: null })],
  [
    "/api/studio/visual-assets",
    () => ({
      assets: [
        {
          id: "va-custom-1",
          postId: null,
          templateType: "price_breakdown",
          title: "Saved VPS Cost Breakdown",
          specJson: {
            subtitle: "Hydrated from Studio DB",
            theme: "porcelain_white",
            items: [
              {
                label: "Single VPS",
                amount: 12,
                formattedValue: "$12",
                shareLabel: "60%",
                totalLabel: "Monthly Total",
                totalValue: "$20",
              },
              {
                label: "Backups",
                amount: 8,
                formattedValue: "$8",
                shareLabel: "40%",
                totalLabel: "Monthly Total",
                totalValue: "$20",
              },
            ],
          },
          watermarkHandle: "@bridge_dev",
          disclaimerText: "Measured on local VPS.",
          widthPx: 2000,
          heightPx: 2000,
          renderedPngPath: null,
          carouselSlideOrder: 1,
          numericQaVerified: true,
          createdAt: "2026-12-26T09:00:00.000Z",
          updatedAt: "2026-12-26T09:00:00.000Z",
        },
      ],
    }),
  ],
  [
    "/api/vault/stories",
    () => ({
      stories: [
        {
          id: "st-99",
          title: "Cold Coffee SQLite Benchmark",
          rawNote: "Benchmarked on M2.",
          sharpDetail: "3ms WAL writes",
          onlyIKnowFact: "Measured at 6:10 AM",
          topicPillarId: null,
          interviewSessionId: null,
          usedCount: 1,
          createdAt: "2026-12-26T08:00:00.000Z",
        },
      ],
    }),
  ],
  [
    "/api/vault/interviews",
    () => ({ sessions: [], starterQuestions: [], verbatimPrompt: "Ask one question." }),
  ],
  [
    "/api/lab/repair",
    () => ({
      rows: [
        {
          key: "under_200_views",
          symptom: "Under 200 views",
          probableCause: "Weak first line",
          whatToChange: "Rewrite Line 1 for strangers",
        },
      ],
    }),
  ],
  [
    "/api/lab/batches",
    () => ({
      totalPublished: 0,
      batches: [],
      hitCurve: [],
      dualEngine: { reachCount: 0, conversionCount: 0, reachFollows: 0, conversionFollows: 0 },
    }),
  ],
  ["/api/lab/experiments", () => ({ active: null, history: [] })],
  ["/api/lab/health", () => ({ latest: null, history: [] })],
  ["/api/lab/resurrection", () => ({ posts: [] })],
  ["/api/lab/matrix", () => ({ topics: [], shapes: [], matrix: [], winner: null })],
  ["/api/lab/conversions", () => ({ conversions: [] })],
  ["/api/radar/crm", () => ({ dailyTargets: [], regulars: [], allContacts: [] })],
  ["/api/radar/replies", () => ({ replies: [], count: 0, capStatus: "ok" })],
  ["/api/radar/triage", () => ({ items: [] })],
];

export function mockWorkspaceFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = extractUrl(input);
    const match = STATIC_MOCK_ROUTES.find(([fragment]) => url.includes(fragment));
    return Promise.resolve(jsonResponse(match === undefined ? {} : match[1]()));
  });
}
