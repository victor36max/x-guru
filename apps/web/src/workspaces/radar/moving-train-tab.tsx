import type { ReplyCapStatus, ReplyPaceEvaluation } from "@x-guru/core";
import { useCallback, useState } from "react";
import type { MovingTrainXApiItemDto, RadarPostDto, ReplyLogEntryDto } from "../../lib";
import { FirstTwentyTracker } from "./first-twenty-tracker";
import { XApiMovingTrainRadarCard } from "./moving-train-xapi-card";
import { NextDaySelfQuoteCard } from "./next-day-self-quote";
import { QuoteCoachCard, type QuoteCoachFormState } from "./quote-coach-card";

export interface MovingTrainTabProps {
  readonly xApiEnabled: boolean;
  readonly defaultTopic: string;
  readonly replies: readonly ReplyLogEntryDto[];
  readonly publishedPosts: readonly RadarPostDto[];
  readonly dailyReplyCount: number;
  readonly capStatus: ReplyCapStatus;
  readonly pace: ReplyPaceEvaluation | undefined;
  readonly nowMs: number;
}

function createInitialQuoteForm(defaultTopic: string): QuoteCoachFormState {
  return {
    sourceUrl: "",
    sourceText: "",
    sourceAgeMinutes: "35",
    sourceViews: "2400",
    topic: defaultTopic.trim().length > 0 ? defaultTopic : "money, startups",
    sourceIsClimbing: true,
    canStayForFirst20: true,
    quoteText: "",
    leftOutNote: "",
  };
}

function OfflineMovingTrainNotice() {
  return (
    <div
      className="rounded-[8px] border border-[#24345e] bg-[#111b3e] px-4 py-3 text-[13px] text-[#dbe4f5]"
      data-testid="moving-train-offline-notice"
    >
      <span className="font-bold text-white">Local Mode (X API OFF):</span> Paste any climbing
      post&rsquo;s URL, age in minutes, and views below to run the 6-Point Quote Preflight Coach,
      copy your quote, and launch directly into X.
    </div>
  );
}

function useMovingTrainForm(defaultTopic: string) {
  const [form, setForm] = useState<QuoteCoachFormState>(() => createInitialQuoteForm(defaultTopic));
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleUpdateField = useCallback(
    <K extends keyof QuoteCoachFormState>(key: K, value: QuoteCoachFormState[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );
  const handleSelectLiveTrain = useCallback((item: MovingTrainXApiItemDto) => {
    const resolvedUrl =
      item.postUrl.trim().length > 0 ? item.postUrl : `https://x.com/i/status/${item.id}`;
    setForm((prev) => ({
      ...prev,
      sourceUrl: resolvedUrl,
      sourceText: item.text,
      sourceAgeMinutes: String(item.ageMinutes),
      sourceViews: String(item.impressions),
      sourceIsClimbing: true,
    }));
    setErrorMessage(null);
    setStatusMessage(`Loaded ${String(item.ageMinutes)}m-old climbing post into Quote Coach.`);
  }, []);

  return {
    form,
    statusMessage,
    setStatusMessage,
    errorMessage,
    setErrorMessage,
    handleUpdateField,
    handleSelectLiveTrain,
  };
}

export function MovingTrainTab(p: MovingTrainTabProps) {
  const s = useMovingTrainForm(p.defaultTopic);
  return (
    <div className="space-y-5">
      {p.xApiEnabled ? (
        <XApiMovingTrainRadarCard
          defaultTopic={p.defaultTopic}
          onSelectTrain={s.handleSelectLiveTrain}
        />
      ) : (
        <OfflineMovingTrainNotice />
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <QuoteCoachCard
          errorMessage={s.errorMessage}
          form={s.form}
          onErrorMessage={s.setErrorMessage}
          onStatusMessage={s.setStatusMessage}
          onUpdateField={s.handleUpdateField}
          statusMessage={s.statusMessage}
        />
        <div className="space-y-5">
          <FirstTwentyTracker
            capStatus={p.capStatus}
            dailyReplyCount={p.dailyReplyCount}
            pace={p.pace}
            replies={p.replies}
          />
          <NextDaySelfQuoteCard
            leftOutDraft={s.form.leftOutNote}
            nowMs={p.nowMs}
            publishedPosts={p.publishedPosts}
          />
        </div>
      </div>
    </div>
  );
}
