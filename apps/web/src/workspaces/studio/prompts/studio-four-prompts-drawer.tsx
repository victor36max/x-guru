import { AI_PROMPT_TEMPLATES, type AiPromptId, HITL_RULE_TEXT } from "@x-guru/core";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { useCallback, useMemo, useState } from "react";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY, BTN_SECONDARY } from "../../../components/ui";
import { type StudioContextPromptResponseDto, buildContextPrompt } from "../../../lib";
import { copyTextToClipboard } from "../studio-state";
import { PromptContextInputs, PromptPickerGroup, PromptResultCard } from "./prompt-drawer-body";

const splitLines = (raw: string) =>
  raw
    .split(/\r?\n/u)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

function usePromptFields(activeFirstLine: string) {
  const [selectedKind, setSelectedKind] = useState<AiPromptId>("attacking_hook");
  const [popularPostsText, setPopularPostsText] = useState("");
  const [popularOpinionsText, setPopularOpinionsText] = useState("");
  const [firstLineInput, setFirstLineInput] = useState(activeFirstLine);
  const [result, setResult] = useState<StudioContextPromptResponseDto | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  return {
    selectedKind,
    setSelectedKind,
    popularPostsText,
    setPopularPostsText,
    popularOpinionsText,
    setPopularOpinionsText,
    firstLineInput,
    setFirstLineInput,
    result,
    setResult,
    copiedNotice,
    setCopiedNotice,
    errorMessage,
    setErrorMessage,
  };
}

function usePromptBuildMutation(f: ReturnType<typeof usePromptFields>, activeFirstLine: string) {
  return useMutation({
    mutationFn: (executeWithByok: boolean) =>
      buildContextPrompt(f.selectedKind, {
        popularPostsAndReplies:
          f.selectedKind === "finding_argument" ? splitLines(f.popularPostsText) : undefined,
        popularOpinions:
          f.selectedKind === "finding_angle" ? splitLines(f.popularOpinionsText) : undefined,
        firstLine:
          f.selectedKind === "attacking_hook"
            ? f.firstLineInput.trim().length > 0
              ? f.firstLineInput.trim()
              : activeFirstLine.trim()
            : undefined,
        maxPosts: f.selectedKind === "reading_numbers" ? 100 : undefined,
        executeWithByok,
      }),
    onSuccess: (res) => {
      f.setResult(res);
      f.setErrorMessage(null);
    },
    onError: (err) => {
      f.setErrorMessage(err instanceof Error ? err.message : "Could not build context prompt.");
    },
  });
}

function usePromptCopyAndSync(
  f: ReturnType<typeof usePromptFields>,
  verbatimPrompt: string,
  activeFirstLine: string,
) {
  const handleCopyPrompt = useCallback(() => {
    const text = f.result?.pack.promptText ?? verbatimPrompt;
    void (async () => {
      const ok = await copyTextToClipboard(text);
      f.setCopiedNotice(
        ok ? "Copied context-injected prompt to clipboard ($0 LLM spend)." : "Clipboard blocked.",
      );
    })();
  }, [f, verbatimPrompt]);
  const handleSyncFromComposer = useCallback(() => {
    f.setFirstLineInput(activeFirstLine);
  }, [activeFirstLine, f]);
  return { handleCopyPrompt, handleSyncFromComposer };
}

function useFourPromptsState(activeFirstLine: string) {
  const f = usePromptFields(activeFirstLine);
  const selectedTemplate = useMemo(
    () => AI_PROMPT_TEMPLATES.find((t) => t.id === f.selectedKind) ?? AI_PROMPT_TEMPLATES[0]!,
    [f.selectedKind],
  );
  const mut = usePromptBuildMutation(f, activeFirstLine);
  const handleSelectKind = useCallback(
    (id: AiPromptId) => {
      f.setSelectedKind(id);
      f.setResult(null);
      f.setCopiedNotice(null);
      f.setErrorMessage(null);
      if (
        id === "attacking_hook" &&
        f.firstLineInput.trim().length === 0 &&
        activeFirstLine.length > 0
      ) {
        f.setFirstLineInput(activeFirstLine);
      }
    },
    [activeFirstLine, f],
  );
  const handleBuildPrompt = useCallback(() => {
    f.setCopiedNotice(null);
    mut.mutate(false);
  }, [f, mut]);
  const handleRunByok = useCallback(() => {
    f.setCopiedNotice(null);
    mut.mutate(true);
  }, [f, mut]);
  const extras = usePromptCopyAndSync(f, selectedTemplate.verbatimPrompt, activeFirstLine);
  return {
    ...f,
    selectedTemplate,
    pending: mut.isPending,
    handleSelectKind,
    handleBuildPrompt,
    handleRunByok,
    ...extras,
  };
}

function PromptActionButtons({
  s,
  hasByokConfigured,
}: {
  readonly s: ReturnType<typeof useFourPromptsState>;
  readonly hasByokConfigured: boolean;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button className={BTN_PRIMARY} disabled={s.pending} onClick={s.handleBuildPrompt}>
          {s.pending ? "Building Prompt…" : "Build Context Prompt"}
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={s.handleCopyPrompt}>
          Copy Prompt ($0 Local)
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={s.pending} onClick={s.handleRunByok}>
          {hasByokConfigured ? "Run via BYOK LLM" : "Run via BYOK (Unconfigured)"}
        </Button>
      </div>
      {s.copiedNotice === null ? null : (
        <output
          className="block rounded-[6px] border border-[#22b14c] bg-[#f0fdf4] px-3 py-2 text-[12px] font-semibold text-[#125c28]"
          data-testid="prompt-copy-status"
        >
          {s.copiedNotice}
        </output>
      )}
      {s.errorMessage === null ? null : (
        <output
          className="block rounded-[6px] border border-[#e21d2d] bg-[#fef2f2] px-3 py-2 text-[12px] font-semibold text-[#b31623]"
          role="alert"
        >
          {s.errorMessage}
        </output>
      )}
    </>
  );
}

function PromptPorcelainCard({
  s,
  activeFirstLine,
  hasByokConfigured,
}: {
  readonly s: ReturnType<typeof useFourPromptsState>;
  readonly activeFirstLine: string;
  readonly hasByokConfigured: boolean;
}) {
  return (
    <div className="space-y-3 rounded-[8px] border border-[#24345e] bg-[#f8fafc] p-4 text-[#0f172a]">
      <div>
        <p className="text-[12px] font-bold uppercase tracking-[0.04em] text-[#475569]">
          Verbatim Ch 16 Prompt #{String(s.selectedTemplate.number)}
        </p>
        <p className="mt-1 text-[13px] font-semibold leading-[1.5] text-[#0f172a]">
          &ldquo;{s.selectedTemplate.verbatimPrompt}&rdquo;
        </p>
      </div>
      <PromptContextInputs
        activeFirstLine={activeFirstLine}
        firstLineInput={s.firstLineInput}
        onSyncFromComposer={s.handleSyncFromComposer}
        popularOpinionsText={s.popularOpinionsText}
        popularPostsText={s.popularPostsText}
        selectedKind={s.selectedKind}
        setFirstLineInput={s.setFirstLineInput}
        setPopularOpinionsText={s.setPopularOpinionsText}
        setPopularPostsText={s.setPopularPostsText}
      />
      <PromptActionButtons hasByokConfigured={hasByokConfigured} s={s} />
    </div>
  );
}

function PromptDrawerHeader() {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#24345e] bg-[#080e24] px-5 py-4">
      <div className="space-y-1">
        <DrawerTitle className="text-[16px] font-bold text-[#f8fafc]">
          Ch 16 · 1-Click 4-Prompt Drawer
        </DrawerTitle>
        <DrawerDescription className="text-[12px] text-[#94a3b8]">
          Context-injected analysis prompts from local SQLite. Copy for $0 or run via BYOK.
        </DrawerDescription>
      </div>
      <DrawerClose aria-label="Close 4-Prompt Drawer" className={BTN_SECONDARY}>
        Close
      </DrawerClose>
    </div>
  );
}

interface StudioFourPromptsDrawerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly activeFirstLine: string;
  readonly hasByokConfigured: boolean;
}

export function StudioFourPromptsDrawer({
  open,
  onOpenChange,
  activeFirstLine,
  hasByokConfigured,
}: StudioFourPromptsDrawerProps) {
  const s = useFourPromptsState(activeFirstLine);
  return (
    <Drawer onOpenChange={onOpenChange} open={open} side="right">
      <DrawerBackdrop />
      <DrawerContent
        className="flex h-full w-full max-w-[560px] flex-col border-l border-[#24345e] bg-[#0b1230] text-[#f8fafc]"
        data-testid="four-prompts-drawer"
      >
        <PromptDrawerHeader />
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div
            className="space-y-1 rounded-[6px] border border-[#ffc20e]/70 bg-[#111b3e] px-3 py-2 text-[12px]"
            data-testid="prompt-numeric-qa-warning"
          >
            <p className="font-semibold text-[#fde047]">
              Ironclad HITL Rule: &ldquo;{HITL_RULE_TEXT}&rdquo;
            </p>
            <p className="text-[#dbe4f5]">
              Ch 16 Numeric &amp; Fact QA (~2% / every 50th chart): Verify every number, date, and
              claim before shipping — your name is on it.
            </p>
          </div>
          <PromptPickerGroup onSelectKind={s.handleSelectKind} selectedKind={s.selectedKind} />
          <PromptPorcelainCard
            activeFirstLine={activeFirstLine}
            hasByokConfigured={hasByokConfigured}
            s={s}
          />
          {s.result === null ? null : <PromptResultCard result={s.result} />}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
