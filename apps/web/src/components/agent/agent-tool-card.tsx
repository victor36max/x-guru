import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useCallback } from "react";
import { type TranscriptToolCall, replayAgentUiCommand } from "../../lib";
import { ArrowRightIcon, ChevronDownIcon } from "../icons";

function formatToolLabel(toolName: string): string {
  const cleaned = toolName.replace(/^xguru_/u, "").replaceAll("_", " ");
  return cleaned.length > 0 ? cleaned : toolName;
}

function formatJsonPreview(value: unknown): string {
  if (value === undefined || value === null) return "{}";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return "[unserializable]";
  }
}

function ToolStatusBadge({
  status,
  durationMs,
}: {
  readonly status: TranscriptToolCall["status"];
  readonly durationMs: number | null;
}) {
  const cls =
    status === "running"
      ? "rounded-full border border-[#1e5bff] bg-[#1e5bff]/20 px-2 py-0.5 text-[10px] font-bold text-[#93c5fd]"
      : status === "error"
        ? "rounded-full border border-[#e21d2d] bg-[#e21d2d]/20 px-2 py-0.5 text-[10px] font-bold text-[#fcc2c7]"
        : "rounded-full border border-[#22b14c] bg-[#22b14c]/20 px-2 py-0.5 text-[10px] font-bold text-[#86efac]";
  const label = status === "running" ? "Running…" : status === "error" ? "Error" : "Done";
  return (
    <span className="inline-flex items-center gap-1.5">
      {durationMs === null ? null : (
        <span className="tnum text-[10px] font-semibold text-[#94a3b8]">
          {String(Math.round(durationMs))}ms
        </span>
      )}
      <span className={cls}>{label}</span>
    </span>
  );
}

function ToolCardDetails({ toolCall }: { readonly toolCall: TranscriptToolCall }) {
  return (
    <CollapsiblePanel className="space-y-2 border-t border-[#24345e] px-3 py-2.5 text-[11px]">
      <div>
        <p className="font-semibold text-[#94a3b8] uppercase">Input</p>
        <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-[4px] border border-[#24345e] bg-[#0b1230] p-2 font-mono text-[#dbe4f5]">
          {formatJsonPreview(toolCall.args)}
        </pre>
      </div>
      {toolCall.resultText.length > 0 ? (
        <div>
          <p className="font-semibold text-[#94a3b8] uppercase">Output</p>
          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-[4px] border border-[#24345e] bg-[#0b1230] p-2 font-mono text-[#dbe4f5]">
            {toolCall.resultText}
          </pre>
        </div>
      ) : null}
    </CollapsiblePanel>
  );
}

export function AgentToolCard({ toolCall }: { readonly toolCall: TranscriptToolCall }) {
  const handleReplay = useCallback(() => {
    if (toolCall.uiCommand !== null) {
      replayAgentUiCommand(toolCall.uiCommand);
    }
  }, [toolCall.uiCommand]);

  return (
    <div
      className="rounded-[6px] border border-[#24345e] bg-[#080e24] text-[12px]"
      data-testid={`agent-tool-card-${toolCall.toolName}`}
    >
      <Collapsible>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <CollapsibleTrigger className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-[#dbe4f5] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]">
            <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-[#94a3b8] transition-transform duration-150 group-data-open:rotate-180" />
            <span className="truncate font-semibold capitalize text-[#f8fafc]">
              {formatToolLabel(toolCall.toolName)}
            </span>
            <code className="hidden truncate text-[11px] text-[#94a3b8] sm:inline">
              {toolCall.toolName}
            </code>
          </CollapsibleTrigger>
          <div className="flex shrink-0 items-center gap-2">
            <ToolStatusBadge durationMs={toolCall.durationMs} status={toolCall.status} />
            {toolCall.uiCommand === null ? null : (
              <Button
                className="inline-flex items-center gap-1 rounded-[4px] border border-[#1e5bff] bg-[#1e5bff] px-2 py-0.5 text-[11px] font-bold text-white transition-colors duration-150 hover:bg-[#1548cc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd]"
                data-testid="agent-ui-replay-btn"
                onClick={handleReplay}
              >
                <span>{toolCall.uiCommand.replayLabel ?? "Replay Action"}</span>
                <ArrowRightIcon className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
        <ToolCardDetails toolCall={toolCall} />
      </Collapsible>
    </div>
  );
}
