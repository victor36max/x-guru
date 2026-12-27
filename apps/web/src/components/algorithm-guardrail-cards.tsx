import {
  type BioPinnedLinkScanResult,
  type MutualCircleEvaluation,
  type WeeklyTopBookmarksResult,
  X_UNDER_THE_HOOD_URL,
} from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback } from "react";
import { buildTopBookmarksFollowupPrompt, useAskAgent } from "../lib";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  PORCELAIN_CARD,
  ProgressBarField,
  SparkleAgentIcon,
} from "./ui";

function resolveLinkBannerStyles(surface: "porcelain" | "enamel", scan: BioPinnedLinkScanResult) {
  const isPorcelain = surface === "porcelain";
  const isPinned = scan.severity === "pinned_label_risk";
  const hasRisk = scan.hasAnyRisk;
  const container = isPorcelain
    ? isPinned
      ? "rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] p-3.5 text-[#0f172a]"
      : hasRisk
        ? "rounded-[6px] border border-[#b45309] bg-[#fffbeb] p-3.5 text-[#0f172a]"
        : "rounded-[6px] border border-[#cbd5e1] bg-white p-3.5 text-[#0f172a]"
    : isPinned
      ? "rounded-[6px] border border-[#e21d2d] bg-[#080e24] p-3.5 text-[#f8fafc]"
      : hasRisk
        ? "rounded-[6px] border border-[#ffc20e] bg-[#080e24] p-3.5 text-[#f8fafc]"
        : "rounded-[6px] border border-[#24345e] bg-[#080e24] p-3.5 text-[#f8fafc]";
  const title = isPorcelain
    ? isPinned
      ? "text-[13px] font-bold text-[#b31623]"
      : hasRisk
        ? "text-[13px] font-bold text-[#b45309]"
        : "text-[13px] font-bold text-[#0f172a]"
    : isPinned
      ? "text-[13px] font-bold text-[#fcc2c7]"
      : hasRisk
        ? "text-[13px] font-bold text-[#fde07a]"
        : "text-[13px] font-bold text-white";
  return {
    container,
    title,
    body: isPorcelain ? "text-[12px] text-[#475569]" : "text-[12px] text-[#dbe4f5]",
    btn: isPorcelain ? BTN_PORCELAIN_SECONDARY : BTN_SECONDARY,
  };
}

export function UnderTheHoodLinkBanner({
  linkScan,
  surface = "porcelain",
}: {
  readonly linkScan: BioPinnedLinkScanResult;
  readonly surface?: "porcelain" | "enamel";
}) {
  const st = resolveLinkBannerStyles(surface, linkScan);
  const heading =
    linkScan.severity === "pinned_label_risk"
      ? "Pinned-Post Bad-Link Risk (1-Week Account Label Warning)"
      : linkScan.hasAnyRisk
        ? "Bio External Link / Shortener Detected"
        : 'X "Under the Hood" Label Check & Bio/Pinned Link Scanner';
  const summary = linkScan.hasAnyRisk
    ? "External URLs or shorteners (t.co, bit.ly, raw http://) in your pinned post or bio can trigger a 1-week visibility label (followers see posts, strangers don't)."
    : "No raw external links or shorteners detected in your synced bio or pinned post. Verify active account labels directly on X anytime.";

  return (
    <div
      className={`${st.container} space-y-2.5`}
      data-testid="under-the-hood-link-banner"
      role={linkScan.hasAnyRisk ? "alert" : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className={st.title}>{heading}</p>
          <p className={st.body}>{summary}</p>
        </div>
        <a
          className={st.btn}
          data-testid="open-under-the-hood-link"
          href={linkScan.underTheHoodUrl || X_UNDER_THE_HOOD_URL}
          rel="noopener noreferrer"
          target="_blank"
        >
          Open X &ldquo;Under the Hood&rdquo;
        </a>
      </div>
      {linkScan.warnings.length > 0 ? (
        <ul className="list-disc space-y-1 pl-4 text-[12px] font-medium">
          {linkScan.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function PostsBeforeRepliesNudge({ compact = false }: { readonly compact?: boolean }) {
  return (
    <section
      aria-label="Posts before replies daily ordering guardrail"
      className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-2.5 ${compact ? "px-4 py-3" : "px-4 py-3.5"}`}
      data-testid="posts-before-replies-nudge"
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#ffc20e]"
        />
        <div className="space-y-0.5">
          <p className="text-[13px] font-bold text-white">
            Write your posts before opening replies
          </p>
          <p className="text-[12px] leading-[1.45] text-[#dbe4f5]">
            X removes stranger replies from For You and scores follower replies at 75%. Ship your
            original posts first, then promote your sharpest reply of the day into a standalone
            post.
          </p>
        </div>
      </div>
      <span className="tnum rounded-full border border-[#ffc20e] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#fde07a]">
        Posts First · 75% Reply Score
      </span>
    </section>
  );
}

function CircleOfFiftyHeader({
  mutualCircle,
  isPorcelain,
}: {
  readonly mutualCircle: MutualCircleEvaluation;
  readonly isPorcelain: boolean;
}) {
  const pillCls = mutualCircle.reachedTarget
    ? "tnum rounded-full border border-[#22b14c] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#7ede99]"
    : "tnum rounded-full border border-[#1e5bff] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#bfdbfe]";
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <h3
          className={`tnum text-[15px] font-bold ${isPorcelain ? "text-[#0f172a]" : "text-white"}`}
        >
          Circle of 50 Mutuals ({String(mutualCircle.mutualCount)} / {String(mutualCircle.target)})
        </h3>
        <p
          className={`tnum mt-0.5 text-[12px] ${isPorcelain ? "text-[#475569]" : "text-[#94a3b8]"}`}
        >
          Mutual replies carry{" "}
          <strong className={isPorcelain ? "text-[#1548cc]" : "text-[#93c5fd]"}>
            4x ranking weight (20 vs 5)
          </strong>
          . {String(mutualCircle.activeWeeklyMutuals)} weekly-active mutual
          {mutualCircle.activeWeeklyMutuals === 1 ? "" : "s"}.
        </p>
      </div>
      <span className={pillCls}>{String(mutualCircle.progressPct)}% · 4x Weight</span>
    </div>
  );
}

export function CircleOfFiftyCard({
  mutualCircle,
  surface = "enamel",
}: {
  readonly mutualCircle: MutualCircleEvaluation;
  readonly surface?: "enamel" | "porcelain";
}) {
  const isPorcelain = surface === "porcelain";
  const alertCls = isPorcelain
    ? "rounded-[6px] border border-[#b45309] bg-[#fffbeb] px-3 py-2 text-[12px] font-medium text-[#92400e]"
    : "rounded-[6px] border border-[#ffc20e] bg-[#080e24] px-3 py-2 text-[12px] font-medium text-[#fde07a]";
  return (
    <section
      aria-label="Circle of 50 Mutuals milestone tracker"
      className={isPorcelain ? `${PORCELAIN_CARD} space-y-3 p-4` : `${ENAMEL_CARD} space-y-3 p-4`}
      data-testid="circle-of-50-card"
    >
      <CircleOfFiftyHeader isPorcelain={isPorcelain} mutualCircle={mutualCircle} />
      <ProgressBarField
        label="Circle of 50 Progress"
        max={mutualCircle.target}
        surface={surface}
        tone={mutualCircle.reachedTarget ? "green" : "cobalt"}
        value={Math.min(mutualCircle.target, mutualCircle.mutualCount)}
        valueText={`${String(mutualCircle.mutualCount)} / ${String(mutualCircle.target)} mutuals`}
      />
      <p
        className={`text-[12px] leading-[1.45] ${isPorcelain ? "text-[#475569]" : "text-[#dbe4f5]"}`}
      >
        {mutualCircle.guidance}
      </p>
      {mutualCircle.lowMutualDensityWarning === null ? null : (
        <p className={alertCls} data-testid="low-mutual-density-warning" role="alert">
          {mutualCircle.lowMutualDensityWarning}
        </p>
      )}
    </section>
  );
}

function TopBookmarksList({ items }: { readonly items: WeeklyTopBookmarksResult["items"] }) {
  if (items.length === 0) {
    return (
      <p className="rounded-[6px] border border-[#cbd5e1] bg-white p-3 text-[12px] text-[#475569]">
        No synced posts with bookmarks yet. Ship one bookmarkable checklist or breakdown this week
        and sync to see your top 3 saved posts here.
      </p>
    );
  }
  return (
    <ol className="space-y-2">
      {items.map((item, idx) => (
        <li
          key={item.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2"
        >
          <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#0f172a]">
            #{String(idx + 1)} · {item.preview}
          </p>
          <div className="tnum flex shrink-0 items-center gap-2 text-[11px] font-bold">
            <span className="rounded-full border border-[#1e5bff] bg-[#eff6ff] px-2 py-0.5 text-[#1548cc]">
              {String(item.bookmarks)} bookmarks
            </span>
            <span className="text-[#475569]">{item.views.toLocaleString()} views</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function formatTopBookmarksWindowLabel(window: WeeklyTopBookmarksResult["window"]): string {
  if (window === "last_7_days") return "Last 7 Days";
  if (window === "all_time_fallback") return "All-Time Top 3 (0 in last 7d)";
  return "No Bookmarked Posts Yet";
}

export function WeeklyTopBookmarksCard({
  topBookmarks,
  workspace,
}: {
  readonly topBookmarks: WeeklyTopBookmarksResult;
  readonly workspace: "today" | "lab";
}) {
  const { askAgent } = useAskAgent();
  const windowLabel = formatTopBookmarksWindowLabel(topBookmarks.window);
  const handleAskFollowups = useCallback(() => {
    askAgent(
      buildTopBookmarksFollowupPrompt({ workspace, windowLabel, items: topBookmarks.items }),
    );
  }, [askAgent, topBookmarks.items, windowLabel, workspace]);
  return (
    <section
      aria-label="Weekly Top 3 Bookmarked Posts"
      className={`${PORCELAIN_CARD} space-y-3 p-4`}
      data-testid="weekly-top-bookmarks-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#cbd5e1] pb-2.5">
        <div>
          <h3 className="text-[15px] font-bold text-[#0f172a]">
            Top 3 Bookmarked Posts ({windowLabel})
          </h3>
          <p className="mt-0.5 text-[12px] text-[#475569]">
            Check your bookmarks weekly. Make more of the top 3.
          </p>
        </div>
        <Button
          className={BTN_PRIMARY}
          data-testid="top-bookmarks-ask-agent-btn"
          onClick={handleAskFollowups}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Ask Agent to build follow-ups from my top 3 bookmarks</span>
        </Button>
      </div>
      <TopBookmarksList items={topBookmarks.items} />
    </section>
  );
}
