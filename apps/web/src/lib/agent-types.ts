import type { ParsedAgentUiCommand } from "./agent-ui-bridge-types";
import type { ThinkingLevel } from "./ai-types";

export * from "./agent-transcript-parser";

export interface RobotSkillSummaryDto {
  readonly id: string;
  readonly slashCommand: string;
  readonly name: string;
  readonly description: string;
}

export interface Ch16QuickActionDto {
  readonly id: "attacking_hook" | "finding_argument" | "finding_angle" | "reading_numbers";
  readonly label: string;
  readonly description: string;
  readonly skillId: string;
  readonly starterPrompt: string;
}

export interface AgentSkillsResponseDto {
  readonly skills: readonly RobotSkillSummaryDto[];
  readonly quickActions: readonly Ch16QuickActionDto[];
}

export interface AgentSessionSummaryDto {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ThinkingLevel;
  readonly activeSkillId: string | null;
  readonly messageCount: number;
  readonly isRunning: boolean;
}

export interface AgentSessionRecordDto {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ThinkingLevel;
  readonly activeSkillId: string | null;
  readonly messages: readonly unknown[];
}

export interface CreateAgentSessionPayload {
  readonly title?: string;
  readonly providerId?: string;
  readonly modelId?: string;
  readonly thinkingLevel?: ThinkingLevel;
  readonly skillId?: string;
}

export interface UpdateAgentSessionModelPayload {
  readonly providerId?: string;
  readonly modelId?: string;
  readonly thinkingLevel?: ThinkingLevel;
}

export interface AgentTurnContextPayload {
  readonly workspace?: string;
  readonly tab?: string;
  readonly postId?: string;
  readonly draftText?: string;
  readonly extra?: Readonly<Record<string, unknown>>;
}

export interface RunAgentTurnPayload {
  readonly message: string;
  readonly skillId?: string;
  readonly context?: AgentTurnContextPayload;
  readonly modelOverride?: {
    readonly providerId: string;
    readonly modelId: string;
  };
  readonly thinkingLevel?: ThinkingLevel;
}

export type AgentTurnSseEvent =
  | { readonly event: "turn_start"; readonly data: { readonly sessionId: string } }
  | {
      readonly event: "text_delta";
      readonly data: { readonly sessionId: string; readonly delta: string };
    }
  | {
      readonly event: "thinking_delta";
      readonly data: { readonly sessionId: string; readonly delta: string };
    }
  | {
      readonly event: "tool_execution_start";
      readonly data: {
        readonly sessionId: string;
        readonly toolCallId: string;
        readonly toolName: string;
        readonly args: unknown;
      };
    }
  | {
      readonly event: "tool_execution_update";
      readonly data: {
        readonly sessionId: string;
        readonly toolCallId: string;
        readonly toolName: string;
        readonly partialResult: unknown;
      };
    }
  | {
      readonly event: "tool_execution_end";
      readonly data: {
        readonly sessionId: string;
        readonly toolCallId: string;
        readonly toolName: string;
        readonly result: unknown;
        readonly isError: boolean;
        readonly durationMs: number | null;
      };
    }
  | {
      readonly event: "turn_end";
      readonly data: {
        readonly sessionId: string;
        readonly message?: unknown;
        readonly toolResults?: readonly unknown[];
      };
    }
  | {
      readonly event: "error";
      readonly data: {
        readonly sessionId?: string;
        readonly code?: string;
        readonly reason?: string;
        readonly message: string;
      };
    };

export interface TranscriptToolCall {
  readonly toolCallId: string;
  readonly toolName: string;
  readonly args: unknown;
  readonly status: "running" | "done" | "error";
  readonly durationMs: number | null;
  readonly resultText: string;
  readonly uiCommand: ParsedAgentUiCommand | null;
}

export interface TranscriptMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly thinking: string;
  readonly toolCalls: readonly TranscriptToolCall[];
  readonly errorMessage: string | null;
  readonly isStreaming: boolean;
}
