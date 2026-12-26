import type { LiveSnapshot } from "@x-guru/server";
import type { SpacedQueueReminderItem, SprintBlockSnapshot } from "./types.js";

export interface ParsedSseFrame {
  readonly id?: string;
  readonly event: string;
  readonly data: string;
}

export interface SseFrameAccumulator {
  push(chunk: string): ParsedSseFrame[];
  reset(): void;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isLiveSnapshot(value: unknown): value is LiveSnapshot {
  if (!isPlainRecord(value)) {
    return false;
  }
  return (
    typeof value["xApiEnabled"] === "boolean" &&
    Array.isArray(value["activeAuditions"]) &&
    Array.isArray(value["breakoutAlerts"]) &&
    isPlainRecord(value["dailyReplyCap"])
  );
}

export function parseSprintSnapshot(raw: unknown): SprintBlockSnapshot | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  const sprint = isPlainRecord(raw["sprint"]) ? raw["sprint"] : null;
  if (sprint === null || typeof sprint["sprintDate"] !== "string") {
    return null;
  }
  const tomorrowLines = Array.isArray(sprint["tomorrowThreeLinesJson"])
    ? sprint["tomorrowThreeLinesJson"]
    : [];
  return {
    sprintDate: sprint["sprintDate"],
    block1Completed: sprint["block1Completed"] === true,
    block2Completed: sprint["block2Completed"] === true,
    block3Completed: sprint["block3Completed"] === true,
    tomorrowLinesCount: tomorrowLines.length,
    offlineAnchorCompleted: sprint["offlineAnchorCompleted"] === true,
  };
}

export function parseOfflineAnchor(raw: unknown): string {
  if (!isPlainRecord(raw) || !isPlainRecord(raw["profile"])) {
    return "";
  }
  const anchor = raw["profile"]["offlineAnchor"];
  return typeof anchor === "string" ? anchor : "";
}

export function parseSpacedQueue(raw: unknown): SpacedQueueReminderItem[] {
  if (!isPlainRecord(raw) || !Array.isArray(raw["posts"])) {
    return [];
  }
  const items: SpacedQueueReminderItem[] = [];
  for (const post of raw["posts"]) {
    if (!isPlainRecord(post)) {
      continue;
    }
    const id = post["id"];
    const body = post["body"];
    const scheduledFor = post["scheduledFor"];
    if (
      typeof id === "string" &&
      typeof body === "string" &&
      typeof scheduledFor === "string" &&
      scheduledFor.length > 0
    ) {
      items.push({
        id,
        bodyPreview: body.slice(0, 100),
        scheduledFor,
        gatePassed: post["gatePassed"] === true,
      });
    }
  }
  return items;
}

function parseSseBlock(rawBlock: string): ParsedSseFrame | null {
  const lines = rawBlock.split(/\r?\n/u);
  let id: string | undefined;
  let event = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.length === 0 || line.startsWith(":")) {
      continue;
    }
    const colonIdx = line.indexOf(":");
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    const rawValue = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
    const value = rawValue.startsWith(" ") ? rawValue.slice(1) : rawValue;

    if (field === "id") {
      id = value;
    } else if (field === "event") {
      event = value;
    } else if (field === "data") {
      dataLines.push(value);
    }
  }

  if (dataLines.length === 0 && id === undefined && event === "message") {
    return null;
  }
  return { id, event, data: dataLines.join("\n") };
}

export function createSseFrameAccumulator(): SseFrameAccumulator {
  let buffer = "";
  return {
    push(chunk) {
      buffer += chunk.replaceAll("\r\n", "\n");
      const frames: ParsedSseFrame[] = [];
      let separatorIndex = buffer.indexOf("\n\n");
      while (separatorIndex !== -1) {
        const frame = parseSseBlock(buffer.slice(0, separatorIndex));
        buffer = buffer.slice(separatorIndex + 2);
        if (frame !== null) {
          frames.push(frame);
        }
        separatorIndex = buffer.indexOf("\n\n");
      }
      return frames;
    },
    reset() {
      buffer = "";
    },
  };
}
