import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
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
import { useCallback, useMemo, useState } from "react";
import { fetchStarters, fetchStories, queryKeys, toggleXApi } from "../lib";
import { SearchIcon } from "./ui";
import { PRIMARY_WORKSPACES, type WorkspaceRoutePath } from "./workspace-nav-config";

const CALIBRATION_KEYWORDS = ["onboarding", "day-zero", "audit", "setup", "import"];
const SETTINGS_KEYWORDS = ["preferences", "xapi", "byok", "credentials", "anchor", "windows"];
const TOGGLE_XAPI_KEYWORDS = ["xapi", "sync", "local", "offline", "credits"];
const VALID_PATHS: readonly WorkspaceRoutePath[] = [
  "/",
  "/studio",
  "/radar",
  "/vault",
  "/lab",
  "/calibration",
  "/settings",
];
const ITEM_CLASS =
  "flex cursor-pointer items-center justify-between gap-3 rounded-[4px] px-2.5 py-2 text-[13px] text-[#f8fafc] outline-none data-highlighted:bg-[#1e5bff] data-highlighted:text-white";
const GROUP_LABEL_CLASS =
  "px-2.5 py-1.5 text-[11px] font-semibold tracking-[0.05em] text-[#94a3b8] uppercase";

interface PreparedStarter {
  readonly id: string;
  readonly number: number;
  readonly text: string;
  readonly keywords: string[];
}

interface PreparedStory {
  readonly id: string;
  readonly title: string;
  readonly keywords: string[];
}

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

function SetupCommandGroup({ xApiEnabled }: { readonly xApiEnabled: boolean }) {
  return (
    <>
      <CommandSeparator className="my-1.5 h-px bg-[#24345e]" />
      <CommandGroup>
        <CommandGroupLabel className={GROUP_LABEL_CLASS}>Setup &amp; Guardrails</CommandGroupLabel>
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
            X API, BYOK, 2h Windows
          </span>
        </CommandItem>
        <CommandItem
          className={ITEM_CLASS}
          keywords={TOGGLE_XAPI_KEYWORDS}
          value="action:toggle-xapi"
        >
          <span className="font-semibold">
            {xApiEnabled ? "Turn X API OFF (Local Mode)" : "Turn X API ON (Manual Sync)"}
          </span>
          <span className="text-[12px] text-[#94a3b8] in-data-highlighted:text-[#dbe4f5]">
            {xApiEnabled ? "Currently ON" : "Currently OFF"}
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

function usePaletteQueries(open: boolean) {
  const startersQuery = useQuery({
    queryKey: queryKeys.starters,
    queryFn: fetchStarters,
    enabled: open,
    staleTime: 300_000,
  });
  const storiesQuery = useQuery({
    queryKey: queryKeys.stories,
    queryFn: fetchStories,
    enabled: open,
    staleTime: 60_000,
  });
  const starterItems = useMemo<PreparedStarter[]>(
    () =>
      (startersQuery.data?.starters ?? []).map((s) => ({
        id: s.id,
        number: s.number,
        text: s.text,
        keywords: [s.category, `starter ${String(s.number)}`],
      })),
    [startersQuery.data],
  );
  const storyItems = useMemo<PreparedStory[]>(
    () =>
      (storiesQuery.data?.stories ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        keywords: [s.sharpDetail, s.onlyIKnowFact],
      })),
    [storiesQuery.data],
  );
  return { starterItems, storyItems };
}

function usePaletteAction(xApiEnabled: boolean, closePalette: () => void) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toggleMutation = useMutation({
    mutationFn: (nextEnabled: boolean) => toggleXApi(nextEnabled),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.xapiStatus });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      void queryClient.invalidateQueries({ queryKey: queryKeys.liveSnapshot });
    },
  });
  return useCallback(
    (value: string) => {
      closePalette();
      if (value === "action:toggle-xapi") {
        toggleMutation.mutate(!xApiEnabled);
        return;
      }
      if (value.startsWith("route:")) {
        const matched = VALID_PATHS.find((path) => path === value.slice("route:".length));
        if (matched !== undefined) {
          void navigate({ to: matched });
        }
        return;
      }
      if (value.startsWith("starter:")) {
        void navigate({ to: "/studio" });
        return;
      }
      if (value.startsWith("story:")) {
        void navigate({ to: "/vault" });
      }
    },
    [closePalette, navigate, toggleMutation, xApiEnabled],
  );
}

export function CommandPalette({ xApiEnabled }: { readonly xApiEnabled: boolean }) {
  const [open, setOpen] = useState(false);
  const closePalette = useCallback(() => {
    setOpen(false);
  }, []);
  const { starterItems, storyItems } = usePaletteQueries(open);
  const handleAction = usePaletteAction(xApiEnabled, closePalette);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
      <DialogContent className="w-[min(92vw,580px)] rounded-[8px] border border-[#1e5bff] bg-[#080e24] p-0 text-[#f8fafc]">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <Command className="flex flex-col" onAction={handleAction}>
          <div className="flex items-center gap-2.5 border-b border-[#24345e] px-4 py-3">
            <SearchIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
            <CommandInput
              aria-label="Search workspaces, actions, starters, and stories"
              className="w-full bg-transparent text-[14px] text-[#f8fafc] placeholder:text-[#94a3b8] focus:outline-none"
              placeholder="Jump to workspace, starter, story, or guardrail…"
            />
          </div>
          <CommandEmpty className="px-4 py-8 text-center text-[13px] text-[#94a3b8]">
            No matching workspaces, starters, or stories.
          </CommandEmpty>
          <CommandList className="max-h-[380px] overflow-y-auto p-2">
            <WorkspacesCommandGroup />
            <SetupCommandGroup xApiEnabled={xApiEnabled} />
            <StartersCommandGroup items={starterItems} />
            <StoriesCommandGroup items={storyItems} />
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
