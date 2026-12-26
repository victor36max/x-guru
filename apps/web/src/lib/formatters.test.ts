import { describe, expect, it } from "vitest";
import {
  formatCountdownMs,
  formatHandle,
  formatPlanLabel,
  formatStageLabel,
  recommendStageFromFollowers,
  splitPastedPosts,
} from "./formatters";

describe("web formatters", () => {
  it("formats account stages and plan tiers", () => {
    expect(formatStageLabel("pre_1k")).toBe("Pre-1K");
    expect(formatStageLabel("1k_10k")).toBe("1K–10K");
    expect(formatStageLabel("10k_plus")).toBe("10K+");
    expect(formatPlanLabel("free")).toBe("Free");
    expect(formatPlanLabel("premium")).toBe("Premium");
    expect(formatPlanLabel("premium_plus")).toBe("Premium+");
  });

  it("recommends stage from follower counts", () => {
    expect(recommendStageFromFollowers(0)).toBe("pre_1k");
    expect(recommendStageFromFollowers(999)).toBe("pre_1k");
    expect(recommendStageFromFollowers(1000)).toBe("1k_10k");
    expect(recommendStageFromFollowers(10_000)).toBe("10k_plus");
  });

  it("formats countdown milliseconds into HH:MM:SS", () => {
    expect(formatCountdownMs(-100)).toBe("00:00:00");
    expect(formatCountdownMs(3_661_000)).toBe("01:01:01");
    expect(formatCountdownMs(7_200_000)).toBe("02:00:00");
  });

  it("splits pasted posts cleanly and caps at 10", () => {
    expect(splitPastedPosts("   ")).toStrictEqual([]);
    expect(splitPastedPosts("Post one\n\nPost two\n---\nPost three")).toStrictEqual([
      "Post one",
      "Post two",
      "Post three",
    ]);
    const twelve = Array.from({ length: 12 }, (_, idx) => `Post ${String(idx + 1)}`).join("\n\n");
    expect(splitPastedPosts(twelve)).toHaveLength(10);
  });

  it("normalizes handles with a single leading @", () => {
    expect(formatHandle("")).toBe("@uncalibrated");
    expect(formatHandle("@@victor")).toBe("@victor");
    expect(formatHandle("alice")).toBe("@alice");
  });
});
