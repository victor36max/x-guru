import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  BTN_PRIMARY,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SelectField,
  SparkleAgentIcon,
} from "../../components/ui";
import type { InterviewSessionDto, InterviewsResponseDto } from "../../lib";
import {
  LANGUAGE_OPTIONS,
  NO_STARTER_VALUE,
  useStartAgentInterview,
} from "./vault-interview-hooks";
import { ActiveInterviewSessionPanel } from "./vault-interview-transcript";

function AgentInterviewHeroCard({
  verbatimPrompt,
  onStartWithAgent,
}: {
  readonly verbatimPrompt: string;
  readonly onStartWithAgent: () => void;
}) {
  return (
    <section className={`${ENAMEL_CARD} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[70ch] space-y-1.5">
          <h2 className="text-[15px] font-bold text-[#f8fafc]">
            Ch 6 Agent-Driven Text Life-Interviewer
          </h2>
          <p className="text-[13px] leading-[1.55] text-[#dbe4f5]">
            &ldquo;{verbatimPrompt}&rdquo;
          </p>
          <p className="text-[12px] text-[#94a3b8]">
            1 sharp anti-sycophancy question at a time, zero compliments, logs turns via{" "}
            <code className="text-[#dbe4f5]">xguru_interview</code>, and saves distilled stories
            straight into your Story Bank. Text &amp; rough/bilingual brain-dump only (zero voice).
          </p>
        </div>
        <Button
          className={BTN_PRIMARY}
          data-testid="start-interview-hero-btn"
          onClick={onStartWithAgent}
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Start Interview with Agent</span>
        </Button>
      </div>
    </section>
  );
}

function SessionButton({
  session,
  selected,
  onSelect,
}: {
  readonly session: InterviewSessionDto;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}) {
  const handleClick = useCallback(() => {
    onSelect(session.id);
  }, [onSelect, session.id]);
  return (
    <Button
      className={
        selected
          ? "flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#1e5bff] bg-[#eff4ff] px-3 py-2.5 text-left text-[13px] font-bold text-[#0f172a]"
          : "flex w-full items-center justify-between gap-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3 py-2.5 text-left text-[13px] font-medium text-[#0f172a] hover:border-[#1e5bff]"
      }
      onClick={handleClick}
    >
      <span className="truncate">{session.title}</span>
      <span className="tnum shrink-0 text-[11px] font-semibold text-[#475569]">
        {String(session.turnsJson.length)} turns ·{" "}
        {session.status === "completed" ? "Done" : "Live"}
      </span>
    </Button>
  );
}

function LaunchAgentInterviewCard({
  starter,
  starterItems,
}: {
  readonly starter: ReturnType<typeof useStartAgentInterview>;
  readonly starterItems: { value: string; label: string }[];
}) {
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      starter.onStartWithAgent();
    },
    [starter],
  );
  return (
    <section className={`${PORCELAIN_CARD} p-5`}>
      <h3 className="text-[15px] font-bold text-[#0f172a]">Configure Starter &amp; Launch Agent</h3>
      <form className="mt-4 space-y-3.5" onSubmit={handleSubmit}>
        <SelectField
          description="Optional Ch 6 starter question (1–10)."
          items={starterItems}
          label="Starter Question (1–10)"
          onValueChange={starter.onStarterChange}
          value={starter.starterIndex}
        />
        <SelectField
          items={LANGUAGE_OPTIONS}
          label="Brain-Dump Language"
          onValueChange={starter.onLanguageChange}
          value={starter.sourceLanguage}
        />
        <Field className="space-y-1.5" name="interviewSessionTitle">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Session Title (optional)</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={starter.setTitle}
            placeholder="e.g. Money mistakes in my 20s"
            value={starter.title}
          />
        </Field>
        <Button className={BTN_PRIMARY} data-testid="start-interview-agent-btn" type="submit">
          <SparkleAgentIcon className="h-3.5 w-3.5" />
          <span>Start Interview with Agent</span>
        </Button>
      </form>
    </section>
  );
}

function SavedSessionsListCard({
  sessions,
  activeId,
  onSelect,
}: {
  readonly sessions: readonly InterviewSessionDto[];
  readonly activeId: string | undefined;
  readonly onSelect: (id: string) => void;
}) {
  return (
    <section className={`${PORCELAIN_CARD} p-5`} data-testid="saved-interviews-archive">
      <h3 className="text-[15px] font-bold text-[#0f172a]">
        Saved Interviews ({String(sessions.length)})
      </h3>
      {sessions.length === 0 ? (
        <p className="mt-2 text-[13px] text-[#475569]">
          No interview sessions yet. Pick a starter question above and click Start Interview with
          Agent to extract real life material.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {sessions.map((session) => (
            <SessionButton
              key={session.id}
              onSelect={onSelect}
              selected={activeId === session.id}
              session={session}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function VaultInterviewSection({ data }: { readonly data: InterviewsResponseDto }) {
  const [selectedId, setSelectedId] = useState<string | null>(() => data.sessions[0]?.id ?? null);
  const starter = useStartAgentInterview(data.starterQuestions);
  const starterItems = useMemo(
    () => [
      { value: NO_STARTER_VALUE, label: "None · Open-ended (let Agent start)" },
      ...data.starterQuestions.map((question, idx) => ({
        value: String(idx + 1),
        label: `Q${String(idx + 1)}: ${question}`,
      })),
    ],
    [data.starterQuestions],
  );
  const activeSession = useMemo(
    () => data.sessions.find((s) => s.id === selectedId) ?? data.sessions[0],
    [data.sessions, selectedId],
  );

  return (
    <div className="space-y-5">
      <AgentInterviewHeroCard
        onStartWithAgent={starter.onStartWithAgent}
        verbatimPrompt={data.verbatimPrompt}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
        <div className="space-y-5">
          <LaunchAgentInterviewCard starter={starter} starterItems={starterItems} />
          <SavedSessionsListCard
            activeId={activeSession?.id}
            onSelect={setSelectedId}
            sessions={data.sessions}
          />
        </div>
        <ActiveInterviewSessionPanel
          session={activeSession}
          starterQuestions={data.starterQuestions}
        />
      </div>
    </div>
  );
}
