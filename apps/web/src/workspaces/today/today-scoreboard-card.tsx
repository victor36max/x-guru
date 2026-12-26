import { Button } from "@ui-sdk/react/button";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { useCallback, useState } from "react";
import {
  ArrowRightIcon,
  BTN_SECONDARY,
  ENAMEL_CARD,
  SKELETON_ENAMEL,
  SWITCH_THUMB,
  SWITCH_TRACK,
} from "../../components/ui";
import { type AccountProfileDto, type DailySprintDto, copyToClipboard } from "../../lib";

const GOAL_TARGETS = [
  { value: "1000", label: "1K" },
  { value: "10000", label: "10K" },
  { value: "100000", label: "100K" },
] as const;

const GOAL_SEGMENT_CLASS =
  "cursor-pointer rounded-[4px] border border-transparent px-2.5 py-1 text-[11px] font-semibold text-[#94a3b8] transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] data-checked:border-[#1e5bff] data-checked:bg-[#1e5bff] data-checked:text-white";

function buildGoalPostText(dayNum: number, followers: number, target: number): string {
  const pct = target > 0 ? Math.min(100, (followers / target) * 100) : 0;
  return `Day ${String(dayNum)}/30. Goal: ${target.toLocaleString("en-US")} followers — ${pct.toFixed(1)}% there (${followers.toLocaleString("en-US")} / ${target.toLocaleString("en-US")}).`;
}

interface ScoreboardBodyProps {
  readonly targetStr: string;
  readonly onTargetChange: (next: string | null) => void;
  readonly followers: number;
  readonly safeTarget: number;
  readonly pct: number;
  readonly updateText: string;
  readonly copied: boolean;
  readonly copyError: string | null;
  readonly onCopyGoal: () => void;
}

function ScoreboardTargetRow({
  targetStr,
  onTargetChange,
}: {
  readonly targetStr: string;
  readonly onTargetChange: (next: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[12px] font-semibold text-[#dbe4f5]">Target Milestone</span>
      <SegmentedControl
        aria-label="Public goal follower target"
        className="inline-flex items-center gap-1 rounded-[6px] border border-[#24345e] bg-[#080e24] p-0.5"
        onValueChange={onTargetChange}
        value={targetStr}
      >
        {GOAL_TARGETS.map((item) => (
          <SegmentedControlItem key={item.value} className={GOAL_SEGMENT_CLASS} value={item.value}>
            {item.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

function ScoreboardBody(p: ScoreboardBodyProps) {
  const intentUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(p.updateText)}`;
  const getValueLabel = useCallback(
    (_value: number | null, details: { readonly max: number }) =>
      `${p.followers.toLocaleString("en-US")} of ${details.max.toLocaleString("en-US")} followers, ${p.pct.toFixed(1)} percent`,
    [p.followers, p.pct],
  );

  return (
    <div className="mt-3 space-y-3">
      <ScoreboardTargetRow onTargetChange={p.onTargetChange} targetStr={p.targetStr} />
      <Progress
        className="space-y-1.5"
        getValueLabel={getValueLabel}
        max={p.safeTarget}
        value={Math.min(p.followers, p.safeTarget)}
      >
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <ProgressLabel className="tnum font-semibold text-[#dbe4f5]">
            Goal: {p.safeTarget.toLocaleString("en-US")} followers
          </ProgressLabel>
          <ProgressValue className="tnum font-bold text-[#f8fafc]">
            {p.pct.toFixed(1)}% there
          </ProgressValue>
        </div>
        <ProgressTrack className="h-2.5 w-full overflow-hidden rounded-full bg-[#080e24]">
          <ProgressIndicator className="h-full rounded-full bg-[#1e5bff] transition-[width] duration-200 data-complete:bg-[#22b14c]" />
        </ProgressTrack>
      </Progress>
      <p className="tnum rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[12px] leading-[1.45] text-[#dbe4f5]">
        {p.updateText}
      </p>
      {p.copyError === null ? null : (
        <p className="text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {p.copyError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_SECONDARY} onClick={p.onCopyGoal}>
          {p.copied ? "Copied Update" : "Copy Scoreboard Line"}
        </Button>
        <a className={BTN_SECONDARY} href={intentUrl} rel="noopener noreferrer" target="_blank">
          <span>Open X Intent</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}

export interface PublicGoalScoreboardProps {
  readonly profile: AccountProfileDto | undefined;
  readonly sprint: DailySprintDto | undefined;
  readonly currentQuestDay: number;
  readonly isLoading: boolean;
}

function useGoalScoreboardState(p: PublicGoalScoreboardProps) {
  const [userOverride, setUserOverride] = useState<boolean | null>(null);
  const [targetStr, setTargetStr] = useState("1000");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const enabled = userOverride ?? p.profile?.currentStage === "pre_1k";
  const onTargetChange = useCallback((next: string | null) => {
    if (next !== null) {
      setTargetStr(next);
      setCopied(false);
      setCopyError(null);
    }
  }, []);
  const followers = p.sprint?.followersSnapshot ?? p.profile?.followerCount ?? 0;
  const parsed = Number(targetStr);
  const safeTarget = Number.isFinite(parsed) && parsed > 0 ? parsed : 1000;
  const pct = Math.min(100, (followers / safeTarget) * 100);
  const updateText = buildGoalPostText(p.currentQuestDay, followers, safeTarget);
  const onCopyGoal = useCallback(() => {
    setCopyError(null);
    void copyToClipboard(updateText).then((ok) => {
      setCopied(ok);
      setCopyError(ok ? null : "Clipboard unavailable. Select and copy the update line manually.");
      return ok;
    });
  }, [updateText]);
  return {
    enabled,
    onToggleEnabled: setUserOverride,
    targetStr,
    onTargetChange,
    followers,
    safeTarget,
    pct,
    updateText,
    copied,
    copyError,
    onCopyGoal,
  };
}

function ScoreboardPanelContent({
  isLoading,
  s,
}: {
  readonly isLoading: boolean;
  readonly s: ReturnType<typeof useGoalScoreboardState>;
}) {
  if (isLoading) {
    return (
      <div className="mt-3 space-y-2.5">
        <div className={`h-8 w-full ${SKELETON_ENAMEL}`} />
        <div className={`h-12 w-full ${SKELETON_ENAMEL}`} />
      </div>
    );
  }
  if (!s.enabled) {
    return (
      <p className="mt-2.5 text-[12px] text-[#94a3b8]">
        Turn on when you want a simple public goal line (e.g. &ldquo;Goal: 1,000, 6.7% there&rdquo;)
        for your bio or milestone check-ins.
      </p>
    );
  }
  return (
    <ScoreboardBody
      copied={s.copied}
      copyError={s.copyError}
      followers={s.followers}
      onCopyGoal={s.onCopyGoal}
      onTargetChange={s.onTargetChange}
      pct={s.pct}
      safeTarget={s.safeTarget}
      targetStr={s.targetStr}
      updateText={s.updateText}
    />
  );
}

export function PublicGoalScoreboardCard(props: PublicGoalScoreboardProps) {
  const s = useGoalScoreboardState(props);
  return (
    <section
      aria-label="Pre-1K Public Goal Scoreboard"
      className={`${ENAMEL_CARD} p-4`}
      data-testid="public-goal-scoreboard"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-[#f8fafc]">Public Goal Scoreboard</h2>
          <p className="text-[11px] text-[#94a3b8]">Optional Pre-1K build-in-public progress bar</p>
        </div>
        {props.isLoading ? null : (
          <Switch
            aria-label="Enable Public Goal Scoreboard"
            checked={s.enabled}
            className={SWITCH_TRACK}
            onCheckedChange={s.onToggleEnabled}
          >
            <SwitchThumb className={SWITCH_THUMB} />
          </Switch>
        )}
      </div>
      <ScoreboardPanelContent isLoading={props.isLoading} s={s} />
    </section>
  );
}
