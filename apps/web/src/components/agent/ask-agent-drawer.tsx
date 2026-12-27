import { Button } from "@ui-sdk/react/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { useMemo } from "react";
import type { AgentSessionSummaryDto } from "../../lib";
import { ChevronDownIcon, CloseIcon, PlusIcon, SparkleAgentIcon, TrashIcon } from "../icons";
import { AgentComposerFooter } from "./agent-composer-footer";
import { AgentSkillLauncherBar } from "./agent-skill-bar";
import { AgentTranscriptList } from "./agent-transcript";
import { useAskAgentDrawerController } from "./use-ask-agent-drawer";

interface SessionSwitcherProps {
  readonly sessions: readonly AgentSessionSummaryDto[];
  readonly activeSessionId: string | null;
  readonly disabled: boolean;
  readonly onSelectSession: (id: string | null) => void;
}

function SessionSwitcher({
  sessions,
  activeSessionId,
  disabled,
  onSelectSession,
}: SessionSwitcherProps) {
  const items = useMemo(
    () => [
      { value: "__new__", label: "New Chat" },
      ...sessions.map((s) => ({ value: s.id, label: `${s.title} (${String(s.messageCount)})` })),
    ],
    [sessions],
  );
  return (
    <Select
      disabled={disabled}
      items={items}
      onValueChange={onSelectSession}
      value={activeSessionId ?? "__new__"}
    >
      <SelectTrigger
        aria-label="Switch Ask Agent session"
        className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 py-1.5 text-left text-[12px] font-semibold text-[#dbe4f5] hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45"
        data-testid="agent-session-switcher"
      >
        <SelectValue className="truncate" placeholder="New Chat" />
        <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]" />
      </SelectTrigger>
      <SelectContent
        className="z-50 max-h-[280px] w-[min(92vw,320px)] overflow-y-auto rounded-[6px] border border-[#1e5bff] bg-[#080e24] p-1 text-[#f8fafc]"
        sideOffset={6}
      >
        <SelectList>
          {items.map((item) => (
            <SelectItem
              key={item.value}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-[4px] px-2.5 py-2 text-[12px] text-[#f8fafc] outline-none data-highlighted:bg-[#1e5bff] data-highlighted:text-white data-selected:font-bold"
              value={item.value}
            >
              <span className="truncate">{item.label}</span>
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </Select>
  );
}

function DrawerTitleRow() {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#1e5bff] bg-[#1e5bff] text-white"
        >
          <SparkleAgentIcon className="h-3.5 w-3.5" />
        </span>
        <div>
          <DrawerTitle className="text-[15px] font-bold leading-[1.2] text-white">
            Ask Agent
          </DrawerTitle>
          <DrawerDescription className="text-[11px] text-[#94a3b8]">
            Embedded Pi Coach · 40 HITL tools · ⌘J
          </DrawerDescription>
        </div>
      </div>
      <DrawerClose
        aria-label="Close Ask Agent drawer"
        className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[#f8fafc] hover:border-[#4c7eff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
      >
        <CloseIcon className="h-4 w-4" />
      </DrawerClose>
    </div>
  );
}

function DrawerHeaderBar({ c }: { readonly c: ReturnType<typeof useAskAgentDrawerController> }) {
  const isBusy = c.isStreaming || c.isDeleting;
  return (
    <div className="shrink-0 space-y-2.5 border-b border-[#24345e] bg-[#080e24] px-4 py-3">
      <DrawerTitleRow />
      <div className="flex items-center gap-1.5">
        <SessionSwitcher
          activeSessionId={c.activeSessionId}
          disabled={isBusy}
          onSelectSession={c.handleSelectSession}
          sessions={c.sessions}
        />
        <Button
          aria-label="Start new chat"
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 text-[11.5px] font-semibold text-[#dbe4f5] hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45"
          data-testid="agent-new-chat-btn"
          disabled={isBusy}
          onClick={c.handleNewChat}
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>New</span>
        </Button>
        {c.activeSessionId === null ? null : (
          <Button
            aria-busy={c.isDeleting}
            aria-label={c.isDeleting ? "Deleting active session…" : "Delete active session"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[#24345e] bg-[#111b3e] text-[#94a3b8] hover:border-[#e21d2d] hover:text-[#fcc2c7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:opacity-45"
            data-testid="agent-delete-session-btn"
            disabled={isBusy}
            onClick={c.handleDeleteSession}
          >
            <TrashIcon className={c.isDeleting ? "h-3.5 w-3.5 animate-pulse" : "h-3.5 w-3.5"} />
          </Button>
        )}
      </div>
    </div>
  );
}

function DrawerErrorBanner({ message }: { readonly message: string | null }) {
  if (message === null) return null;
  return (
    <div
      className="mx-4 mt-3 rounded-[6px] border border-[#e21d2d] bg-[#111b3e] px-3 py-2 text-[12px] font-semibold text-[#fcc2c7]"
      data-testid="ask-agent-error-banner"
      role="alert"
    >
      {message}
    </div>
  );
}

function DrawerBody({ c }: { readonly c: ReturnType<typeof useAskAgentDrawerController> }) {
  const isBusy = c.isStreaming || c.isDeleting;
  return (
    <DrawerContent
      className="flex h-full w-full flex-col border-l border-[#24345e] bg-[#0b1230] text-[#f8fafc] sm:w-[460px] lg:w-[500px]"
      data-agent-keep-focus="true"
      data-testid="ask-agent-drawer"
      initialFocus="content"
    >
      <DrawerHeaderBar c={c} />
      <AgentSkillLauncherBar
        activeSkillId={c.activeSkillId}
        disabled={isBusy}
        onRunQuickAction={c.handleRunQuickAction}
        onSelectSkill={c.handleSelectSkill}
        quickActions={c.quickActions}
        skills={c.skills}
      />
      <DrawerErrorBanner message={c.bannerError} />
      <AgentTranscriptList
        disableActions={isBusy}
        isLoadingSession={c.isLoadingSession}
        messages={c.messages}
        onNavigateSettings={c.handleNavigateSettings}
        onRunQuickAction={c.handleRunQuickAction}
        quickActions={c.quickActions}
      />
      <AgentComposerFooter
        activeSkill={c.activeSkill}
        canDispatchTurn={c.canDispatchTurn}
        inputText={c.inputText}
        isDeleting={c.isDeleting}
        isStreaming={c.isStreaming}
        modelValue={c.modelValue}
        noProvidersConfigured={c.noProvidersConfigured}
        onClearSkill={c.handleClearSkill}
        onInputChange={c.setInputText}
        onModelChange={c.handleModelChange}
        onNavigateSettings={c.handleNavigateSettings}
        onPickSlashSkill={c.handlePickSlashSkill}
        onStop={c.handleStop}
        onSubmit={c.handleSubmit}
        skills={c.skills}
      />
    </DrawerContent>
  );
}

export function AskAgentDrawer() {
  const c = useAskAgentDrawerController();
  return (
    <Drawer
      closeOnOutsidePress={false}
      modal={false}
      onOpenChange={c.setOpen}
      open={c.open}
      side="right"
    >
      <DrawerBody c={c} />
    </Drawer>
  );
}
