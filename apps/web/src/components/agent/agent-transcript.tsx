import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useCallback, useEffect, useRef } from "react";
import type { Ch16QuickActionDto, TranscriptMessage } from "../../lib";
import { ArrowRightIcon, ChevronDownIcon } from "../icons";
import { BTN_PRIMARY, SKELETON_ENAMEL } from "../ui-styles";
import { AgentToolCard } from "./agent-tool-card";

function ThinkingDisclosure({
  thinking,
  isStreaming,
}: {
  readonly thinking: string;
  readonly isStreaming: boolean;
}) {
  if (thinking.length === 0) return null;
  return (
    <Collapsible defaultOpen={isStreaming}>
      <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#24345e] bg-[#080e24] px-2.5 py-1 text-[11px] font-semibold text-[#94a3b8] hover:border-[#4c7eff] hover:text-[#f8fafc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]">
        <ChevronDownIcon className="h-3 w-3 transition-transform duration-150 group-data-open:rotate-180" />
        <span>{isStreaming ? "Thinking…" : "Reasoning"}</span>
      </CollapsibleTrigger>
      <CollapsiblePanel className="mt-1.5 whitespace-pre-wrap rounded-[6px] border border-[#24345e] bg-[#080e24] px-3 py-2 text-[12px] leading-[1.5] text-[#94a3b8]">
        {thinking}
      </CollapsiblePanel>
    </Collapsible>
  );
}

function AssistantErrorBox({
  errorMessage,
  onNavigateSettings,
}: {
  readonly errorMessage: string | null;
  readonly onNavigateSettings: () => void;
}) {
  if (errorMessage === null) return null;
  const needsProviderCta = /provider|configured|settings/iu.test(errorMessage);
  return (
    <div
      className="space-y-2 rounded-[6px] border border-[#e21d2d] bg-[#080e24] px-3 py-2.5 text-[12px] text-[#fcc2c7]"
      role="alert"
    >
      <p className="font-semibold">{errorMessage}</p>
      {needsProviderCta ? (
        <Button className={BTN_PRIMARY} onClick={onNavigateSettings}>
          <span>Connect AI Provider (Subscription / API Key / Ollama)</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Button>
      ) : null}
    </div>
  );
}

function AssistantMessageBubble({
  message,
  onNavigateSettings,
}: {
  readonly message: TranscriptMessage;
  readonly onNavigateSettings: () => void;
}) {
  const showPendingHint =
    message.text.length === 0 &&
    message.isStreaming &&
    message.toolCalls.length === 0 &&
    message.thinking.length === 0;
  return (
    <article
      className="space-y-2.5 rounded-[8px] border border-[#24345e] bg-[#111b3e] p-3.5 text-[#f8fafc]"
      data-testid="agent-message-assistant"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.04em] text-[#93c5fd] uppercase">
          X-Guru Agent
        </span>
        {message.isStreaming ? (
          <span className="rounded-full border border-[#1e5bff] bg-[#080e24] px-2 py-0.5 text-[10px] font-bold text-[#bfdbfe]">
            Streaming…
          </span>
        ) : null}
      </div>
      <ThinkingDisclosure isStreaming={message.isStreaming} thinking={message.thinking} />
      {message.toolCalls.length > 0 ? (
        <div className="space-y-1.5">
          {message.toolCalls.map((tc) => (
            <AgentToolCard key={tc.toolCallId} toolCall={tc} />
          ))}
        </div>
      ) : null}
      {message.text.length > 0 ? (
        <div className="max-w-[70ch] whitespace-pre-wrap text-[13.5px] leading-[1.6] text-[#f8fafc]">
          {message.text}
        </div>
      ) : showPendingHint ? (
        <p className="text-[12px] text-[#94a3b8]">Thinking and reading your workspace…</p>
      ) : null}
      <AssistantErrorBox
        errorMessage={message.errorMessage}
        onNavigateSettings={onNavigateSettings}
      />
    </article>
  );
}

function EmptyQuickActionCard({
  action,
  disabled,
  onRun,
}: {
  readonly action: Ch16QuickActionDto;
  readonly disabled: boolean;
  readonly onRun: (action: Ch16QuickActionDto) => void;
}) {
  const handleClick = useCallback(() => {
    onRun(action);
  }, [action, onRun]);
  return (
    <Button
      className="flex flex-col items-start gap-1 rounded-[6px] border border-[#24345e] bg-[#111b3e] p-3 text-left transition-colors duration-150 hover:border-[#1e5bff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45"
      disabled={disabled}
      onClick={handleClick}
    >
      <span className="text-[12px] font-bold text-[#f8fafc]">{action.label}</span>
      <span className="text-[11px] leading-[1.45] text-[#94a3b8]">{action.description}</span>
    </Button>
  );
}

function EmptyTranscriptState({
  quickActions,
  disabled,
  onRunQuickAction,
}: {
  readonly quickActions: readonly Ch16QuickActionDto[];
  readonly disabled: boolean;
  readonly onRunQuickAction: (action: Ch16QuickActionDto) => void;
}) {
  return (
    <div className="space-y-4 py-2" data-testid="agent-transcript-empty">
      <div className="rounded-[8px] border border-[#24345e] bg-[#111b3e] p-4">
        <p className="text-[14px] font-bold text-white">
          Grounded in your SQLite workspace &amp; 25-chapter playbook
        </p>
        <p className="mt-1 text-[12px] leading-[1.55] text-[#dbe4f5]">
          Ask me to interview you for stories, attack your Line 1 hook, mine V2 comments, find
          moving trains, or diagnose a stall. I stage editable drafts in Studio and never auto-post.
        </p>
      </div>
      {quickActions.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {quickActions.map((action) => (
            <EmptyQuickActionCard
              key={action.id}
              action={action}
              disabled={disabled}
              onRun={onRunQuickAction}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TranscriptMessageRow({
  msg,
  onNavigateSettings,
}: {
  readonly msg: TranscriptMessage;
  readonly onNavigateSettings: () => void;
}) {
  if (msg.role === "user") {
    return (
      <article
        className="ml-6 rounded-[8px] border border-[#1e5bff]/60 bg-[#111b3e] px-3.5 py-2.5 text-[#f8fafc]"
        data-testid="agent-message-user"
      >
        <p className="text-[10px] font-bold tracking-[0.04em] text-[#93c5fd] uppercase">You</p>
        <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-[1.55]">{msg.text}</p>
      </article>
    );
  }
  return <AssistantMessageBubble message={msg} onNavigateSettings={onNavigateSettings} />;
}

interface AgentTranscriptListProps {
  readonly messages: readonly TranscriptMessage[];
  readonly isLoadingSession: boolean;
  readonly quickActions: readonly Ch16QuickActionDto[];
  readonly disableActions: boolean;
  readonly onRunQuickAction: (action: Ch16QuickActionDto) => void;
  readonly onNavigateSettings: () => void;
}

export function AgentTranscriptList(p: AgentTranscriptListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const count = p.messages.length;
  const lastTextLen = p.messages.at(-1)?.text.length ?? 0;

  useEffect(() => {
    const el = bottomRef.current;
    if (count > 0 && lastTextLen >= 0 && el !== null && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "end" });
    }
  }, [count, lastTextLen]);

  return (
    <div
      className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4"
      data-testid="agent-transcript"
    >
      {p.isLoadingSession ? (
        <div className="space-y-3">
          <div className={`h-16 w-full ${SKELETON_ENAMEL}`} />
          <div className={`h-24 w-full ${SKELETON_ENAMEL}`} />
        </div>
      ) : p.messages.length === 0 ? (
        <EmptyTranscriptState
          disabled={p.disableActions}
          onRunQuickAction={p.onRunQuickAction}
          quickActions={p.quickActions}
        />
      ) : (
        p.messages.map((msg) => (
          <TranscriptMessageRow key={msg.id} msg={msg} onNavigateSettings={p.onNavigateSettings} />
        ))
      )}
      <div ref={bottomRef} />
    </div>
  );
}
