import { Button } from "@ui-sdk/react/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { useCallback, useState } from "react";
import { useAgentCommandPaletteOpen } from "../lib/agent-ui-bridge";
import {
  type PreparedStarter,
  type PreparedStory,
  usePaletteAction,
  usePaletteQueries,
} from "./command-palette-hooks";
import { BTN_SECONDARY, SearchIcon } from "./ui";
import { PRIMARY_WORKSPACES } from "./workspace-nav-config";

const ASK_AGENT_KEYWORDS = ["agent", "coach", "ai", "robots", "chat", "cmd+j", "hook", "interview"];
const CALIBRATION_KEYWORDS = ["onboarding", "day-zero", "audit", "setup", "import"];
const SETTINGS_KEYWORDS = ["preferences", "xapi", "providers", "oauth", "ollama", "models"];
const TOGGLE_XAPI_KEYWORDS = ["xapi", "sync", "local", "offline", "credits"];
const ITEM_CLASS =
  "flex cursor-pointer items-center justify-between gap-3 rounded-[4px] px-2.5 py-2 text-[13px] text-[#f8fafc] outline-none data-highlighted:bg-[#1e5bff] data-highlighted:text-white";
const GROUP_LABEL_CLASS =
  "px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.05em] text-[#94a3b8] uppercase";

function WorkspacesCommandGroup() {
  return (
    <CommandGroup>
      <CommandGroupLabel className={GROUP_LABEL_CLASS}>Workspaces</CommandGroupLabel>
      {PRIMARY_WORKSPACES.map((ws) => (
        <CommandItem
          key={ws.id}
          className={ITEM_CLASS}
          keywords={ws.keywords}
          value={`route:${ws.path}`}
        >
          <span className="flex items-center gap-2.5 font-semibold">
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${ws.lineDotClass}`} />
            {ws.label}
          </span>
          <span className="truncate text-[12px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
            {ws.shortCode}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

function SetupCommandGroup({
  xApiEnabled,
  togglePending,
}: {
  readonly xApiEnabled: boolean;
  readonly togglePending: boolean;
}) {
  return (
    <>
      <CommandSeparator className="my-1.5 h-px bg-[#24345e]" />
      <CommandGroup>
        <CommandGroupLabel className={GROUP_LABEL_CLASS}>Setup &amp; Guardrails</CommandGroupLabel>
        <CommandItem className={ITEM_CLASS} keywords={ASK_AGENT_KEYWORDS} value="action:ask-agent">
          <span className="font-semibold">Ask Agent (Pi Coach Drawer)</span>
          <span className="text-[12px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">⌘J</span>
        </CommandItem>
        <CommandItem
          className={ITEM_CLASS}
          keywords={CALIBRATION_KEYWORDS}
          value="route:/calibration"
        >
          <span className="font-semibold">Day-Zero Calibration</span>
          <span className="text-[12px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
            3-min setup
          </span>
        </CommandItem>
        <CommandItem className={ITEM_CLASS} keywords={SETTINGS_KEYWORDS} value="route:/settings">
          <span className="font-semibold">Settings</span>
          <span className="text-[12px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
            X API, AI Providers, 2h Windows
          </span>
        </CommandItem>
        <CommandItem
          className={ITEM_CLASS}
          disabled={togglePending}
          keywords={TOGGLE_XAPI_KEYWORDS}
          value="action:toggle-xapi"
        >
          <span className="font-semibold">
            {xApiEnabled ? "Turn X API OFF (Local Mode)" : "Turn X API ON (Manual Sync)"}
          </span>
          <span className="text-[12px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
            {togglePending ? "Updating…" : xApiEnabled ? "Currently ON" : "Currently OFF"}
          </span>
        </CommandItem>
      </CommandGroup>
    </>
  );
}

function StartersCommandGroup({ items }: { readonly items: readonly PreparedStarter[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <>
      <CommandSeparator className="my-1.5 h-px bg-[#24345e]" />
      <CommandGroup>
        <CommandGroupLabel className={GROUP_LABEL_CLASS}>Post Starters (Ch 21)</CommandGroupLabel>
        {items.map((starter) => (
          <CommandItem
            key={starter.id}
            className={ITEM_CLASS}
            keywords={starter.keywords}
            value={`starter:${starter.id}`}
          >
            <span className="truncate">{starter.text}</span>
            <span className="tnum shrink-0 text-[11px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
              #{String(starter.number)}
            </span>
          </CommandItem>
        ))}
      </CommandGroup>
    </>
  );
}

function StoriesCommandGroup({ items }: { readonly items: readonly PreparedStory[] }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <>
      <CommandSeparator className="my-1.5 h-px bg-[#24345e]" />
      <CommandGroup>
        <CommandGroupLabel className={GROUP_LABEL_CLASS}>Story Bank</CommandGroupLabel>
        {items.map((story) => (
          <CommandItem
            key={story.id}
            className={ITEM_CLASS}
            keywords={story.keywords}
            value={`story:${story.id}`}
          >
            <span className="truncate font-medium">{story.title}</span>
            <span className="shrink-0 text-[11px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
              Vault
            </span>
          </CommandItem>
        ))}
      </CommandGroup>
    </>
  );
}

function PaletteStatusBanners({
  isLoading,
  errorMessage,
  onRetry,
}: {
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
  readonly onRetry: () => void;
}) {
  return (
    <>
      {isLoading ? (
        <p
          aria-live="polite"
          className="border-b border-[#24345e] px-4 py-2 text-[12px] text-[#94a3b8]"
          data-testid="palette-loading"
        >
          Loading Post Starters &amp; Story Bank…
        </p>
      ) : null}
      {errorMessage === null ? null : (
        <div
          className="flex items-center justify-between gap-2 border-b border-[#e21d2d] bg-[#111b3e] px-4 py-2 text-[12px] text-[#fcc2c7]"
          data-testid="palette-query-error"
          role="alert"
        >
          <span>{errorMessage}</span>
          <Button className={BTN_SECONDARY} onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </>
  );
}

function PaletteDialogBody(p: {
  readonly xApiEnabled: boolean;
  readonly togglePending: boolean;
  readonly queries: ReturnType<typeof usePaletteQueries>;
  readonly onAction: (value: string) => void;
}) {
  return (
    <DialogContent className="w-[min(92vw,580px)] rounded-[8px] border border-[#1e5bff] bg-[#080e24] p-0 text-[#f8fafc]">
      <DialogTitle className="sr-only">Command palette</DialogTitle>
      <Command className="flex flex-col" onAction={p.onAction}>
        <div className="flex items-center gap-2.5 border-b border-[#24345e] px-4 py-3">
          <SearchIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
          <CommandInput
            aria-label="Search workspaces, actions, starters, and stories"
            className="w-full bg-transparent text-[14px] text-[#f8fafc] placeholder:text-[#94a3b8] focus:outline-none"
            placeholder="Jump to workspace, starter, story, or guardrail…"
          />
        </div>
        <PaletteStatusBanners
          errorMessage={p.queries.errorMessage}
          isLoading={p.queries.isLoading}
          onRetry={p.queries.retryQueries}
        />
        <CommandEmpty className="px-4 py-8 text-center text-[13px] text-[#94a3b8]">
          No matching workspaces, starters, or stories.
        </CommandEmpty>
        <CommandList className="max-h-[380px] overflow-y-auto p-2">
          <WorkspacesCommandGroup />
          <SetupCommandGroup togglePending={p.togglePending} xApiEnabled={p.xApiEnabled} />
          <StartersCommandGroup items={p.queries.starterItems} />
          <StoriesCommandGroup items={p.queries.storyItems} />
        </CommandList>
      </Command>
    </DialogContent>
  );
}

function PaletteToggleErrorBadge({ message }: { readonly message: string | null }) {
  return message === null ? null : (
    <output
      className="inline-flex items-center gap-1.5 rounded-full border border-[#e21d2d] bg-[#111b3e] px-2.5 py-1 text-[12px] font-semibold text-[#fcc2c7]"
      data-testid="palette-toggle-error"
      role="alert"
    >
      {message}
    </output>
  );
}

export function CommandPalette({ xApiEnabled }: { readonly xApiEnabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const closePalette = useCallback(() => {
    setOpen(false);
  }, []);
  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setToggleError(null);
    }
  }, []);
  const handleAgentOpen = useCallback(() => {
    setToggleError(null);
    setOpen(true);
  }, []);
  useAgentCommandPaletteOpen(handleAgentOpen);
  const queries = usePaletteQueries(open);
  const { handleAction, togglePending } = usePaletteAction(
    xApiEnabled,
    closePalette,
    setToggleError,
  );

  return (
    <>
      <PaletteToggleErrorBadge message={toggleError} />
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger
          aria-label="Open command palette"
          className="inline-flex h-8 items-center gap-2 rounded-[4px] border border-[#24345e] bg-[#111b3e] px-2.5 text-[12px] font-semibold text-[#dbe4f5] transition-colors duration-150 hover:border-[#4c7eff] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
          shortcut="mod+k"
        >
          <SearchIcon className="h-3.5 w-3.5 text-[#94a3b8]" />
          <span className="hidden sm:inline">Jump</span>
          <DialogShortcut className="tnum rounded-[3px] border border-[#36497a] bg-[#080e24] px-1.5 py-0.5 text-[11px] font-semibold text-[#94a3b8]" />
        </DialogTrigger>
        <DialogBackdrop />
        <PaletteDialogBody
          onAction={handleAction}
          queries={queries}
          togglePending={togglePending}
          xApiEnabled={xApiEnabled}
        />
      </Dialog>
    </>
  );
}
