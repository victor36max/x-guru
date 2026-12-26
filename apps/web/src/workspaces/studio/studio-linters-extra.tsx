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

interface FailureMuseumTogglesProps {
  readonly hasVideo: boolean;
  readonly videoShowsChange: boolean;
  readonly isV3Plus: boolean;
  readonly isCarousel: boolean;
  readonly onToggleVideo: (c: CheckedState) => void;
  readonly onToggleVideoChange: (c: CheckedState) => void;
  readonly onToggleV3: (c: CheckedState) => void;
  readonly onToggleCarousel: (c: CheckedState) => void;
}

const TOGGLE_ROW_CLS =
  "flex items-start gap-2 rounded-[6px] border border-[#24345e] bg-[#080e24] p-2.5";

function FailureMuseumToggles(p: FailureMuseumTogglesProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <CheckboxField
        checked={p.hasVideo}
        className={TOGGLE_ROW_CLS}
        label="Attaching video"
        onCheckedChange={p.onToggleVideo}
        surface="enamel"
      />
      {p.hasVideo ? (
        <CheckboxField
          checked={p.videoShowsChange}
          className={TOGGLE_ROW_CLS}
          label="Shows real change over time"
          onCheckedChange={p.onToggleVideoChange}
          surface="enamel"
        />
      ) : null}
      <CheckboxField
        checked={p.isV3Plus}
        className={TOGGLE_ROW_CLS}
        label="V3+ of same joke"
        onCheckedChange={p.onToggleV3}
        surface="enamel"
      />
      <CheckboxField
        checked={p.isCarousel}
        className={TOGGLE_ROW_CLS}
        label="Carousel (check Slide 2)"
        onCheckedChange={p.onToggleCarousel}
        surface="enamel"
      />
    </div>
  );
}

function useFailureMuseumState(body: string, followerCount: number, isBookmarkableList: boolean) {
  const [hasVideo, setHasVideo] = useState(false);
  const [videoShowsChange, setVideoShowsChange] = useState(true);
  const [isCarousel, setIsCarousel] = useState(false);
  const [isV3Plus, setIsV3Plus] = useState(false);
  const failure = useMemo(
    () =>
      lintFailureMuseum({
        text: body,
        followerCount,
        isBookmarkableList,
        hasVideo,
        videoShowsChangeOverTime: videoShowsChange,
        versionNumber: isV3Plus ? 3 : 1,
        isCarousel,
        expectedSlideCount: isCarousel ? 2 : undefined,
        slides: isCarousel ? [body] : undefined,
      }),
    [body, followerCount, hasVideo, isBookmarkableList, isCarousel, isV3Plus, videoShowsChange],
  );
  return {
    hasVideo,
    videoShowsChange,
    isCarousel,
    isV3Plus,
    failure,
    onToggleVideo: useCallback((c: CheckedState) => {
      setHasVideo(c === true);
    }, []),
    onToggleVideoChange: useCallback((c: CheckedState) => {
      setVideoShowsChange(c === true);
    }, []),
    onToggleV3: useCallback((c: CheckedState) => {
      setIsV3Plus(c === true);
    }, []),
    onToggleCarousel: useCallback((c: CheckedState) => {
      setIsCarousel(c === true);
    }, []),
  };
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
          <FailureMuseumToggles
            hasVideo={s.hasVideo}
            isCarousel={s.isCarousel}
            isV3Plus={s.isV3Plus}
            onToggleCarousel={s.onToggleCarousel}
            onToggleV3={s.onToggleV3}
            onToggleVideo={s.onToggleVideo}
            onToggleVideoChange={s.onToggleVideoChange}
            videoShowsChange={s.videoShowsChange}
          />
          <FailureMuseumFindings findings={s.failure.findings} />
        </div>
      </section>
    </>
  );
}
