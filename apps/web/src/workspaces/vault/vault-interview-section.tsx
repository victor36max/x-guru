import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useCallback, useMemo, useState } from "react";
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  ENAMEL_CARD,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  SelectField,
} from "../../components/ui";
import type { InterviewSessionDto, InterviewsResponseDto } from "../../lib";
import {
  LANGUAGE_OPTIONS,
  useCreateInterviewControls,
  useLifePromptCopier,
} from "./vault-interview-hooks";
import { ActiveInterviewSessionPanel } from "./vault-interview-transcript";

function PromptFeedbackLines({
  copyFeedback,
  copyError,
  promptText,
}: {
  readonly copyFeedback: string | null;
  readonly copyError: string | null;
  readonly promptText: string | null;
}) {
  return (
    <>
      {copyFeedback === null ? null : (
        <output className="mt-3 block text-[12px] font-semibold text-[#7ede99]">
          {copyFeedback}
        </output>
      )}
      {copyError === null ? null : (
        <output className="mt-3 block text-[12px] font-semibold text-[#fcc2c7]" role="alert">
          {copyError}
        </output>
      )}
      {promptText === null ? null : (
        <pre
          className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-[6px] border border-[#24345e] bg-[#080e24] p-3 text-[12px] leading-[1.5] text-[#dbe4f5]"
          data-testid="life-interview-prompt-box"
        >
          {promptText}
        </pre>
      )}
    </>
  );
}

function VerbatimPromptCard({
  verbatimPrompt,
  starterIndex,
  sourceLanguage,
}: {
  readonly verbatimPrompt: string;
  readonly starterIndex: string;
  readonly sourceLanguage: string;
}) {
  const copier = useLifePromptCopier();
  const handleCopyPrompt = useCallback(() => {
    copier.onGeneratePrompt(Number(starterIndex) || 1, sourceLanguage);
  }, [copier, sourceLanguage, starterIndex]);
  return (
    <section className={`${ENAMEL_CARD} p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[70ch] space-y-1.5">
          <h2 className="text-[15px] font-bold text-[#f8fafc]">
            Ch 6 Anti-Sycophancy Text Life-Interviewer
          </h2>
          <p className="text-[13px] leading-[1.55] text-[#dbe4f5]">
            &ldquo;{verbatimPrompt}&rdquo;
          </p>
          <p className="text-[12px] text-[#94a3b8]">
            Text &amp; rough/bilingual brain-dump only (zero voice or audio capture).
          </p>
        </div>
        <Button className={BTN_SECONDARY} disabled={copier.isPending} onClick={handleCopyPrompt}>
          {copier.isPending ? "Building…" : "Copy Context Interview Prompt"}
        </Button>
      </div>
      <PromptFeedbackLines
        copyError={copier.copyError}
        copyFeedback={copier.copyFeedback}
        promptText={copier.promptText}
      />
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

function StartSessionFormCard({
  creator,
  starterItems,
}: {
  readonly creator: ReturnType<typeof useCreateInterviewControls>;
  readonly starterItems: { value: string; label: string }[];
}) {
  return (
    <section className={`${PORCELAIN_CARD} p-5`}>
      <h3 className="text-[15px] font-bold text-[#0f172a]">Start Life Interview</h3>
      <form className="mt-4 space-y-3.5" onSubmit={creator.onSubmitSession}>
        <SelectField
          description="All 10 Ch 6 starter questions."
          items={starterItems}
          label="Starter Question (1–10)"
          onValueChange={creator.onStarterChange}
          value={creator.starterIndex}
        />
        <SelectField
          items={LANGUAGE_OPTIONS}
          label="Brain-Dump Language"
          onValueChange={creator.onLanguageChange}
          value={creator.sourceLanguage}
        />
        <Field className="space-y-1.5" name="interviewSessionTitle">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Session Title (optional)</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={creator.setTitle}
            placeholder="e.g. Money mistakes in my 20s"
            value={creator.title}
          />
        </Field>
        <Button className={BTN_PRIMARY} disabled={creator.isPending} type="submit">
          {creator.isPending ? "Starting…" : "Start Interview Session"}
        </Button>
        <div>
          <FormStatusLine
            errorMessage={creator.errorMessage}
            idleMessage="1 question at a time. No compliments."
            savedMessage={creator.statusMessage}
          />
        </div>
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
    <section className={`${PORCELAIN_CARD} p-5`}>
      <h3 className="text-[15px] font-bold text-[#0f172a]">
        Saved Sessions ({String(sessions.length)})
      </h3>
      {sessions.length === 0 ? (
        <p className="mt-2 text-[13px] text-[#475569]">
          No interview sessions yet. Pick Question #1 above to start extracting real life material.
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
  const creator = useCreateInterviewControls(setSelectedId);
  const starterItems = useMemo(
    () =>
      data.starterQuestions.map((question, idx) => ({
        value: String(idx + 1),
        label: `Q${String(idx + 1)}: ${question}`,
      })),
    [data.starterQuestions],
  );
  const activeSession = useMemo(
    () => data.sessions.find((s) => s.id === selectedId) ?? data.sessions[0],
    [data.sessions, selectedId],
  );

  return (
    <div className="space-y-5">
      <VerbatimPromptCard
        sourceLanguage={creator.sourceLanguage}
        starterIndex={creator.starterIndex}
        verbatimPrompt={data.verbatimPrompt}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
        <div className="space-y-5">
          <StartSessionFormCard creator={creator} starterItems={starterItems} />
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
