import {
  type AgentTurnSseEvent,
  type TranscriptMessage,
  type TranscriptToolCall,
  extractUiCommandFromToolResult,
  formatToolResultText,
} from "../../lib";

function updateAssistantMessage(
  messages: readonly TranscriptMessage[],
  assistantId: string,
  updater: (msg: TranscriptMessage) => TranscriptMessage,
): TranscriptMessage[] {
  return messages.map((msg) => (msg.id === assistantId ? updater(msg) : msg));
}

function upsertToolCall(
  toolCalls: readonly TranscriptToolCall[],
  next: TranscriptToolCall,
): TranscriptToolCall[] {
  const idx = toolCalls.findIndex((tc) => tc.toolCallId === next.toolCallId);
  if (idx === -1) return [...toolCalls, next];
  const copy = [...toolCalls];
  copy[idx] = next;
  return copy;
}

function patchToolCall(
  toolCalls: readonly TranscriptToolCall[],
  toolCallId: string,
  updater: (existing: TranscriptToolCall) => TranscriptToolCall,
): TranscriptToolCall[] {
  const idx = toolCalls.findIndex((tc) => tc.toolCallId === toolCallId);
  const existing = idx === -1 ? undefined : toolCalls[idx];
  if (existing === undefined) return [...toolCalls];
  const copy = [...toolCalls];
  copy[idx] = updater(existing);
  return copy;
}

function applyToolSseEvent(
  msg: TranscriptMessage,
  event: Extract<
    AgentTurnSseEvent,
    { event: "tool_execution_start" | "tool_execution_update" | "tool_execution_end" }
  >,
): TranscriptMessage {
  if (event.event === "tool_execution_start") {
    return {
      ...msg,
      toolCalls: upsertToolCall(msg.toolCalls, {
        toolCallId: event.data.toolCallId,
        toolName: event.data.toolName,
        args: event.data.args,
        status: "running",
        durationMs: null,
        resultText: "",
        uiCommand: null,
      }),
    };
  }
  if (event.event === "tool_execution_update") {
    return {
      ...msg,
      toolCalls: patchToolCall(msg.toolCalls, event.data.toolCallId, (tc) => ({
        ...tc,
        resultText: formatToolResultText(event.data.partialResult),
      })),
    };
  }
  const uiCommand = extractUiCommandFromToolResult(event.data.result);
  const resultText = formatToolResultText(event.data.result);
  return {
    ...msg,
    toolCalls: patchToolCall(msg.toolCalls, event.data.toolCallId, (tc) => ({
      ...tc,
      status: event.data.isError ? "error" : "done",
      durationMs: event.data.durationMs,
      resultText,
      uiCommand: uiCommand ?? tc.uiCommand,
    })),
  };
}

export function applySseEventToTranscript(
  messages: readonly TranscriptMessage[],
  assistantId: string,
  event: AgentTurnSseEvent,
): TranscriptMessage[] {
  if (event.event === "text_delta") {
    return updateAssistantMessage(messages, assistantId, (msg) => ({
      ...msg,
      text: `${msg.text}${event.data.delta}`,
    }));
  }
  if (event.event === "thinking_delta") {
    return updateAssistantMessage(messages, assistantId, (msg) => ({
      ...msg,
      thinking: `${msg.thinking}${event.data.delta}`,
    }));
  }
  if (
    event.event === "tool_execution_start" ||
    event.event === "tool_execution_update" ||
    event.event === "tool_execution_end"
  ) {
    return updateAssistantMessage(messages, assistantId, (msg) => applyToolSseEvent(msg, event));
  }
  if (event.event === "error") {
    return updateAssistantMessage(messages, assistantId, (msg) => ({
      ...msg,
      errorMessage: event.data.message,
      isStreaming: false,
    }));
  }
  if (event.event === "turn_end") {
    return updateAssistantMessage(messages, assistantId, (msg) => ({
      ...msg,
      isStreaming: false,
    }));
  }
  return [...messages];
}
