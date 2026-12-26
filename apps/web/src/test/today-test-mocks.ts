import { vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeQuestListResponse,
  makeSprint,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";

export interface TodayMockOpts {
  handle?: string;
  offlineAnchor?: string;
  todayFails?: boolean;
  sprintPatchFails?: boolean;
  addLineFails?: boolean;
  questPatchFails?: boolean;
  questComplete?: boolean;
  lines?: readonly string[];
}

interface TodayMockState {
  todayFailOnce: boolean;
  sprint: ReturnType<typeof makeSprint>;
  completedDays: number[];
  notesByDay: Map<number, string>;
}

function mergeSlots(base: ReturnType<typeof makeSprint>["slotsJson"], raw: unknown) {
  if (typeof raw !== "object" || raw === null) {
    return base;
  }
  const obj = { ...raw } as Record<string, unknown>;
  return {
    readAndSaveDone:
      typeof obj["readAndSaveDone"] === "boolean" ? obj["readAndSaveDone"] : base.readAndSaveDone,
    writeTwoPostsDone:
      typeof obj["writeTwoPostsDone"] === "boolean"
        ? obj["writeTwoPostsDone"]
        : base.writeTwoPostsDone,
    quoteClimbingDone:
      typeof obj["quoteClimbingDone"] === "boolean"
        ? obj["quoteClimbingDone"]
        : base.quoteClimbingDone,
    answerAndFiveRepliesDone:
      typeof obj["answerAndFiveRepliesDone"] === "boolean"
        ? obj["answerAndFiveRepliesDone"]
        : base.answerAndFiveRepliesDone,
    dailyLogDone:
      typeof obj["dailyLogDone"] === "boolean" ? obj["dailyLogDone"] : base.dailyLogDone,
    tomorrowThreeLinesDone:
      typeof obj["tomorrowThreeLinesDone"] === "boolean"
        ? obj["tomorrowThreeLinesDone"]
        : base.tomorrowThreeLinesDone,
  };
}

function applySprintPatch(sprint: ReturnType<typeof makeSprint>, body: Record<string, unknown>) {
  const rawLines = body["tomorrowThreeLinesJson"];
  const nextLines = Array.isArray(rawLines)
    ? rawLines.filter((item): item is string => typeof item === "string")
    : sprint.tomorrowThreeLinesJson;
  return {
    ...sprint,
    block1Completed:
      typeof body["block1Completed"] === "boolean"
        ? body["block1Completed"]
        : sprint.block1Completed,
    block2Completed:
      typeof body["block2Completed"] === "boolean"
        ? body["block2Completed"]
        : sprint.block2Completed,
    block3Completed:
      typeof body["block3Completed"] === "boolean"
        ? body["block3Completed"]
        : sprint.block3Completed,
    offlineAnchorCompleted:
      typeof body["offlineAnchorCompleted"] === "boolean"
        ? body["offlineAnchorCompleted"]
        : sprint.offlineAnchorCompleted,
    followersSnapshot:
      typeof body["followersSnapshot"] === "number" || body["followersSnapshot"] === null
        ? body["followersSnapshot"]
        : sprint.followersSnapshot,
    oneStrangeThing:
      typeof body["oneStrangeThing"] === "string" || body["oneStrangeThing"] === null
        ? body["oneStrangeThing"]
        : sprint.oneStrangeThing,
    slotsJson: mergeSlots(sprint.slotsJson, body["slotsJson"]),
    tomorrowThreeLinesJson: nextLines,
  };
}

function resolveQuestRoute(
  url: string,
  method: string,
  body: Record<string, unknown>,
  state: TodayMockState,
  opts?: TodayMockOpts,
): Response | null {
  if (url.includes("/api/today/quest/") && method === "PATCH") {
    if (opts?.questPatchFails === true) {
      return jsonResponse({ error: "Quest update denied" }, 500);
    }
    const dayNumber = Number(url.split("/").pop());
    const status = typeof body["status"] === "string" ? body["status"] : "pending";
    if (status === "completed" && !state.completedDays.includes(dayNumber)) {
      state.completedDays = [...state.completedDays, dayNumber];
    } else if (status !== "completed") {
      state.completedDays = state.completedDays.filter((d) => d !== dayNumber);
    }
    if (typeof body["notes"] === "string" && body["notes"].length > 0) {
      state.notesByDay.set(dayNumber, body["notes"]);
    }
    return jsonResponse({ day: { dayNumber, status } });
  }
  if (url.includes("/api/today/quest")) {
    const questList = makeQuestListResponse(state.completedDays);
    const days = questList.days.map((d) =>
      Object.assign({}, d, { notes: state.notesByDay.get(d.dayNumber) ?? null }),
    );
    return jsonResponse({ ...questList, days });
  }
  return null;
}

function resolveSprintRoute(
  url: string,
  method: string,
  body: Record<string, unknown>,
  state: TodayMockState,
  opts?: TodayMockOpts,
): Response | null {
  if (url.includes("/api/today/tomorrow-lines") && method === "POST") {
    if (opts?.addLineFails === true) {
      return jsonResponse({ error: "Line limit reached" }, 400);
    }
    const line = typeof body["line"] === "string" ? body["line"] : "";
    state.sprint = {
      ...state.sprint,
      tomorrowThreeLinesJson: [...state.sprint.tomorrowThreeLinesJson, line],
    };
    return jsonResponse({ sprint: state.sprint }, 201);
  }
  if (url.includes("/api/today/sprint") && method === "PATCH") {
    if (opts?.sprintPatchFails === true) {
      return jsonResponse({ error: "Sprint write failed" }, 500);
    }
    state.sprint = applySprintPatch(state.sprint, body);
    return jsonResponse({ sprint: state.sprint });
  }
  return null;
}

export function setupTodayFetch(opts?: TodayMockOpts) {
  const state: TodayMockState = {
    todayFailOnce: opts?.todayFails === true,
    sprint: makeSprint({ tomorrowThreeLinesJson: opts?.lines ?? ["Why $12 coffee beat $200 ads"] }),
    completedDays: opts?.questComplete === true ? Array.from({ length: 30 }, (_, i) => i + 1) : [1],
    notesByDay: new Map<number, string>(),
  };

  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (url.includes("/api/profile")) {
      return Promise.resolve(
        jsonResponse(
          makeProfileResponse({
            handle: opts?.handle ?? "builder_demo",
            offlineAnchor: opts?.offlineAnchor ?? "Close X after 60m.",
          }),
        ),
      );
    }
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(jsonResponse(makeXApiStatus()));
    }
    if (url.includes("/api/events/snapshot")) {
      return Promise.resolve(jsonResponse(makeLiveSnapshot()));
    }
    const body = parseJsonBody(init?.body);
    const matched =
      resolveQuestRoute(url, method, body, state, opts) ??
      resolveSprintRoute(url, method, body, state, opts);
    if (matched !== null) {
      return Promise.resolve(matched);
    }
    if (state.todayFailOnce) {
      state.todayFailOnce = false;
      return Promise.resolve(jsonResponse({ error: "db busy" }, 500));
    }
    const questSummary = makeQuestListResponse(state.completedDays).summary;
    return Promise.resolve(jsonResponse(makeTodayResponse({ sprint: state.sprint, questSummary })));
  });
}
