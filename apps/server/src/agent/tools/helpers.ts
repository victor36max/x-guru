import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";
import { type Schema, type Static, compile } from "@earendil-works/pi-schema";
import type { ServerContext } from "../../context.js";

export type XguruAgentTool = AgentTool<Schema, unknown>;

export interface AgentToolDeps {
  readonly ctx: ServerContext;
  readonly getDataDir: () => string;
}

export function jsonToolResult(data: unknown): AgentToolResult<unknown> {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    details: data,
  };
}

export function errorToolResult(error: unknown, details?: unknown): AgentToolResult<unknown> {
  const message = error instanceof Error ? error.message : String(error);
  const payload =
    details !== undefined && typeof details === "object" && details !== null
      ? { error: message, ...details }
      : { error: message };
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    details: payload,
  };
}

export interface DefineXguruToolOptions<TSchema extends Schema> {
  readonly name: string;
  readonly label: string;
  readonly description: string;
  readonly parameters: TSchema;
  readonly run: (params: Static<TSchema>, signal?: AbortSignal) => unknown;
}

/**
 * Builds a typed Pi `AgentTool` whose input parameters are validated at runtime via
 * `@earendil-works/pi-schema` (`compile(parameters).parse(...)`) and whose return value
 * is formatted cleanly as an `AgentToolResult`.
 */
export function defineXguruTool<TSchema extends Schema>(
  options: DefineXguruToolOptions<TSchema>,
): XguruAgentTool {
  const validator = compile(options.parameters, { coerce: true });
  return {
    name: options.name,
    label: options.label,
    description: options.description,
    parameters: options.parameters,
    execute: async (_toolCallId, rawParams, signal) => {
      const normalizedInput = rawParams === undefined ? {} : rawParams;
      const parsed = validator.parse(normalizedInput);
      if (!parsed.ok) {
        const first = parsed.errors[0];
        const path = first === undefined || first.path.length === 0 ? "arguments" : first.path;
        const msg = first === undefined ? "Invalid arguments." : first.message;
        return errorToolResult(`Invalid arguments for ${options.name} (${path}): ${msg}`);
      }
      try {
        const output = await options.run(parsed.value, signal);
        if (isExplicitToolResult(output)) {
          return output;
        }
        return jsonToolResult(output);
      } catch (error) {
        return errorToolResult(error);
      }
    },
  };
}

function isExplicitToolResult(value: unknown): value is AgentToolResult<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    "content" in value &&
    Array.isArray(value.content) &&
    "details" in value
  );
}
