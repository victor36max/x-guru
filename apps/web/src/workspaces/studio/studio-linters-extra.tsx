import { type FailureMuseumFinding, lintFailureMuseum, splitExternalLinks } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import { useCallback, useMemo, useState } from "react";
import { BTN_PORCELAIN_SECONDARY, CheckboxField, ENAMEL_CARD } from "../../components/ui";

interface LinkSplitBannerProps {
  readonly count: number;
  readonly onSplit: () => void;
}

function LinkSplitBanner({ count, onSplit }: LinkSplitBannerProps) {
  return (
    <section
      className="rounded-[8px] border border-[#e21d2d] bg-[#111b3e] p-4 text-[#f8fafc]"
      data-testid="link-split-alert"
    >
      <h3 className="text-[14px] font-bold text-white">
        External Link Detected in Main Post (Ch 24)
      </h3>
      <p className="mt-1 text-[12px] text-[#dbe4f5]">
        Zero link posts crossed 100K views. Move {String(count)} link{count === 1 ? "" : "s"} out of
        the main post into Reply #1.
      </p>
      <div className="mt-3">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={onSplit}>
          Split Link to Reply #1
        </Button>
      </div>
    </section>
  );
}

function FailureMuseumFindings({
  findings,
}: {
  readonly findings: readonly FailureMuseumFinding[];
}) {
  if (findings.length === 0) {
    return (
      <p className="text-[12px] text-[#94a3b8]">
        Clear of premature essays (&lt;5K followers), vanity follower-begging, meta X-growth flops,
        V3 dead horses, and missing slides.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {findings.map((item) => (
        <li
          key={item.id}
          className="rounded-[6px] border border-[#e21d2d] bg-[#080e24] p-3 text-[12px]"
        >
          <p className="font-bold text-[#fcc2c7]">{item.title}</p>
          <p className="mt-0.5 text-[#dbe4f5]">{item.message}</p>
          <p className="mt-1 font-medium text-[#ffc20e]">Fix: {item.fix}</p>
        </li>
      ))}
    </ul>
  );
}

interface FailureMuseumTogglesState {
  readonly hasVideo: boolean;
  readonly videoShowsChange: boolean;
  readonly isV3Plus: boolean;
  readonly isCarousel: boolean;
  readonly carouselSlideTwoVerified: boolean;
  readonly abandoningAttemptOne: boolean;
}

interface FailureMuseumTogglesProps {
  readonly state: FailureMuseumTogglesState;
  readonly onToggleVideo: (c: CheckedState) => void;
  readonly onToggleVideoChange: (c: CheckedState) => void;
  readonly onToggleV3: (c: CheckedState) => void;
  readonly onToggleCarousel: (c: CheckedState) => void;
  readonly onToggleSlideTwo: (c: CheckedState) => void;
  readonly onToggleAbandoning: (c: CheckedState) => void;
}

const TOGGLE_ROW_CLS =
  "flex items-start gap-2 rounded-[6px] border border-[#24345e] bg-[#080e24] p-2.5";

function ToggleItem(p: {
  readonly checked: boolean;
  readonly label: string;
  readonly onChange: (c: CheckedState) => void;
}) {
  return (
    <CheckboxField
      checked={p.checked}
      className={TOGGLE_ROW_CLS}
      label={p.label}
      onCheckedChange={p.onChange}
      surface="enamel"
    />
  );
}

function FailureMuseumToggles(p: FailureMuseumTogglesProps) {
  const { state } = p;
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <ToggleItem checked={state.hasVideo} label="Attaching video" onChange={p.onToggleVideo} />
      {state.hasVideo ? (
        <ToggleItem
          checked={state.videoShowsChange}
          label="Shows real change over time"
          onChange={p.onToggleVideoChange}
        />
      ) : null}
      <ToggleItem checked={state.isV3Plus} label="V3+ of same joke" onChange={p.onToggleV3} />
      <ToggleItem
        checked={state.isCarousel}
        label="Carousel (check Slide 2)"
        onChange={p.onToggleCarousel}
      />
      {state.isCarousel ? (
        <ToggleItem
          checked={state.carouselSlideTwoVerified}
          label="Slide 2 verified"
          onChange={p.onToggleSlideTwo}
        />
      ) : null}
      <ToggleItem
        checked={state.abandoningAttemptOne}
        label="Attempt #1 — thinking of quitting"
        onChange={p.onToggleAbandoning}
      />
    </div>
  );
}

const INITIAL_TOGGLES: FailureMuseumTogglesState = {
  hasVideo: false,
  videoShowsChange: true,
  isV3Plus: false,
  isCarousel: false,
  carouselSlideTwoVerified: false,
  abandoningAttemptOne: false,
};

function useFailureMuseumHandlers(
  setState: React.Dispatch<React.SetStateAction<FailureMuseumTogglesState>>,
) {
  return {
    onToggleVideo: useCallback(
      (c: CheckedState) => {
        setState((s) => ({ ...s, hasVideo: c === true }));
      },
      [setState],
    ),
    onToggleVideoChange: useCallback(
      (c: CheckedState) => {
        setState((s) => ({ ...s, videoShowsChange: c === true }));
      },
      [setState],
    ),
    onToggleV3: useCallback(
      (c: CheckedState) => {
        setState((s) => ({ ...s, isV3Plus: c === true }));
      },
      [setState],
    ),
    onToggleCarousel: useCallback(
      (c: CheckedState) => {
        setState((s) => ({
          ...s,
          isCarousel: c === true,
          carouselSlideTwoVerified: c === true ? s.carouselSlideTwoVerified : false,
        }));
      },
      [setState],
    ),
    onToggleSlideTwo: useCallback(
      (c: CheckedState) => {
        setState((s) => ({ ...s, carouselSlideTwoVerified: c === true }));
      },
      [setState],
    ),
    onToggleAbandoning: useCallback(
      (c: CheckedState) => {
        setState((s) => ({ ...s, abandoningAttemptOne: c === true }));
      },
      [setState],
    ),
  };
}

function useFailureMuseumState(body: string, followerCount: number, isBookmarkableList: boolean) {
  const [state, setState] = useState<FailureMuseumTogglesState>(INITIAL_TOGGLES);
  const handlers = useFailureMuseumHandlers(setState);
  const failure = useMemo(
    () =>
      lintFailureMuseum({
        text: body,
        followerCount,
        isBookmarkableList,
        attemptCount: state.abandoningAttemptOne ? 1 : undefined,
        abandoningIdea: state.abandoningAttemptOne,
        hasVideo: state.hasVideo,
        videoShowsChangeOverTime: state.videoShowsChange,
        versionNumber: state.isV3Plus ? 3 : 1,
        isCarousel: state.isCarousel,
        expectedSlideCount: state.isCarousel ? 2 : undefined,
        slides: state.isCarousel
          ? state.carouselSlideTwoVerified
            ? [body.trim().length > 0 ? body : "Slide 1", "Slide 2 verified"]
            : [body]
          : undefined,
      }),
    [body, followerCount, isBookmarkableList, state],
  );
  return { state, failure, handlers };
}

interface FailureMuseumCardProps {
  readonly body: string;
  readonly followerCount: number;
  readonly isBookmarkableList: boolean;
  readonly onSplitLinksToReply: (mainPost: string, replyText: string) => void;
}

export function FailureMuseumAndLinksCard(p: FailureMuseumCardProps) {
  const links = useMemo(() => splitExternalLinks(p.body), [p.body]);
  const s = useFailureMuseumState(p.body, p.followerCount, p.isBookmarkableList);
  const handleSplit = useCallback(() => {
    if (links.hasLinks && links.replyText !== null) {
      p.onSplitLinksToReply(links.mainPost, links.replyText);
    }
  }, [links.hasLinks, links.mainPost, links.replyText, p]);
  const badgeCls = s.failure.hasAntiPatterns
    ? "tnum shrink-0 whitespace-nowrap rounded-full border border-[#e21d2d] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#fcc2c7]"
    : "tnum shrink-0 whitespace-nowrap rounded-full border border-[#22b14c] bg-[#080e24] px-2.5 py-0.5 text-[11px] font-bold text-[#86efac]";

  return (
    <>
      {links.hasLinks ? (
        <LinkSplitBanner count={links.extractedLinks.length} onSplit={handleSplit} />
      ) : null}
      <section className={ENAMEL_CARD} data-testid="linter-failure-museum">
        <div className="flex items-center justify-between gap-2 border-b border-[#24345e] px-4 py-3">
          <h3 className="text-[14px] font-bold text-white">
            Failure Museum Linter (7 Checks · Ch 18)
          </h3>
          <span className={badgeCls}>
            {s.failure.hasAntiPatterns
              ? `${String(s.failure.findings.length)} flagged`
              : "7/7 clear"}
          </span>
        </div>
        <div className="space-y-3 p-4">
          <FailureMuseumToggles {...s.handlers} state={s.state} />
          <FailureMuseumFindings findings={s.failure.findings} />
        </div>
      </section>
    </>
  );
}
