import type { ReplyCapStatus, ReplyPaceEvaluation } from "@x-guru/core";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useState } from "react";
import { BTN_PRIMARY, ENAMEL_CARD, SparkleAgentIcon } from "../../components/ui";
import {
  type MovingTrainXApiItemDto,
  type RadarPostDto,
  type ReplyLogEntryDto,
  buildMovingTrainsAgentPrompt,
  useAskAgent,
} from "../../lib";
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
    sourceQuotesCount: "",
    topic: defaultTopic.trim().length > 0 ? defaultTopic : "money, startups",
    sourceIsClimbing: true,
    canStayForFirst20: true,
    quoteText: "",
    leftOutNote: "",
  };
}

function AgentMovingTrainsBanner({
  defaultTopic,
  onFindWithAgent,
}: {
  readonly defaultTopic: string;
  readonly onFindWithAgent: () => void;
}) {
  return (
    <section
      className={`${ENAMEL_CARD} flex flex-wrap items-center justify-between gap-3 px-4 py-3.5`}
      data-testid="moving-train-agent-banner"
    >
      <div className="space-y-0.5">
        <p className="text-[14px] font-bold text-white">
          Ch 14 Moving-Train Radar (&lt;2h Climbing Posts)
        </p>
        <p className="text-[12px] text-[#dbe4f5]">
          Let Agent search live climbing posts across your 3 topics (
          <code className="font-mono">{defaultTopic || "your locked pillars"}</code>), score the
          6-point quote preflight, and output an <code className="font-mono">x.com/intent</code>{" "}
          link.
        </p>
      </div>
      <Button
        className={BTN_PRIMARY}
        data-testid="find-moving-trains-agent-btn"
        onClick={onFindWithAgent}
      >
        <SparkleAgentIcon className="h-3.5 w-3.5" />
        <span>Find Moving Trains with Agent</span>
      </Button>
    </section>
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
      sourceQuotesCount: String(item.quotes),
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
  const { askAgent } = useAskAgent();
  const s = useMovingTrainForm(p.defaultTopic);
  const handleFindMovingTrainsWithAgent = useCallback(() => {
    askAgent(buildMovingTrainsAgentPrompt(p.defaultTopic, p.dailyReplyCount));
  }, [askAgent, p.dailyReplyCount, p.defaultTopic]);
  return (
    <div className="space-y-5">
      <AgentMovingTrainsBanner
        defaultTopic={p.defaultTopic}
        onFindWithAgent={handleFindMovingTrainsWithAgent}
      />
      {p.xApiEnabled ? (
        <XApiMovingTrainRadarCard
          defaultTopic={p.defaultTopic}
          onSelectTrain={s.handleSelectLiveTrain}
        />
      ) : null}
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
