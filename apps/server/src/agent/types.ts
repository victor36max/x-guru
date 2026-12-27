import type { AgentMessage, StreamFn } from "@earendil-works/pi-agent-core";
import type { ModelThinkingLevel } from "@earendil-works/pi-ai";

export interface RobotSkillDescriptor {
  readonly id: string;
  readonly slashCommand: string;
  readonly name: string;
  readonly description: string;
  readonly filePath: string;
  readonly instructions: string;
}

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

export interface AgentModelSelection {
  readonly providerId: string;
  readonly modelId: string;
}

export interface AgentSessionRecord {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ModelThinkingLevel;
  readonly activeSkillId: string | null;
  readonly messages: readonly AgentMessage[];
}

export interface AgentSessionSummaryDto {
  readonly id: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly providerId: string | null;
  readonly modelId: string | null;
  readonly thinkingLevel: ModelThinkingLevel;
  readonly activeSkillId: string | null;
  readonly messageCount: number;
  readonly isRunning: boolean;
}

export interface CreateAgentSessionInput {
  readonly title?: string;
  readonly providerId?: string;
  readonly modelId?: string;
  readonly thinkingLevel?: ModelThinkingLevel;
  readonly skillId?: string;
}

export interface UpdateAgentSessionModelInput {
  readonly providerId?: string;
  readonly modelId?: string;
  readonly thinkingLevel?: ModelThinkingLevel;
}

export interface AgentTurnContextInput {
  readonly workspace?: string;
  readonly tab?: string;
  readonly postId?: string;
  readonly draftText?: string;
  readonly extra?: Readonly<Record<string, unknown>>;
}

export interface RunAgentTurnInput {
  readonly message: string;
  readonly skillId?: string;
  readonly context?: AgentTurnContextInput;
  readonly modelOverride?: AgentModelSelection;
  readonly thinkingLevel?: ModelThinkingLevel;
}

export type AgentTurnSseEventName =
  | "turn_start"
  | "text_delta"
  | "thinking_delta"
  | "tool_execution_start"
  | "tool_execution_update"
  | "tool_execution_end"
  | "turn_end"
  | "error";

export interface AgentTurnSseEvent {
  readonly event: AgentTurnSseEventName;
  readonly data: Record<string, unknown>;
}

export interface AgentServiceOptions {
  readonly streamFn?: StreamFn;
  readonly skillsDir?: string;
}
