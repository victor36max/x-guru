import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Ch16QuickActionDto, RobotSkillDescriptor, RobotSkillSummaryDto } from "./types.js";

export const CH16_QUICK_ACTIONS: readonly Ch16QuickActionDto[] = [
  {
    id: "attacking_hook",
    label: "Attacking Your Hook",
    description:
      "Ch 16 Prompt #3 — Give 10 blunt reasons a tired stranger would scroll past your first line.",
    skillId: "xguru-hook-lab",
    starterPrompt:
      "Attack my first line using Ch 16 Prompt #3 and Ch 8 Hook Lab rules. Give me 10 concrete reasons a tired stranger would scroll past it, then suggest 5 sharper candidate hooks.",
  },
  {
    id: "finding_argument",
    label: "Finding the Argument",
    description:
      "Ch 16 Prompt #1 — Surface 5 high-tension disagreements in your topics with both sides in one sentence each.",
    skillId: "xguru-argument-angle",
    starterPrompt:
      "Find 5 live disagreements in my locked 3 topics using Ch 16 Prompt #1 (both sides in one sentence each) and check live moving trains if X API is configured.",
  },
  {
    id: "finding_angle",
    label: "Finding Your Angle",
    description:
      "Ch 16 Prompt #2 — Contrast your Personal Story Bank & Life Interview against mainstream topic opinions.",
    skillId: "xguru-argument-angle",
    starterPrompt:
      "Inspect my Story Bank and Life Interview transcripts using Ch 16 Prompt #2. Where does my lived experience contradict what everyone else in my 3 topics keeps repeating?",
  },
  {
    id: "reading_numbers",
    label: "Reading Your Numbers",
    description:
      "Ch 16 Prompt #4 — Compare your top posts against your bottom posts across Batch-of-30 metrics and name uncertainties.",
    skillId: "xguru-batch-coach",
    starterPrompt:
      "Analyze my published post metrics using Ch 16 Prompt #4 and Batch-of-30 rules. What do my top posts share that my bottom posts miss, and what are you unsure about?",
  },
];

function parseFrontmatter(markdown: string): {
  readonly name: string | null;
  readonly description: string | null;
  readonly body: string;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/u.exec(markdown);
  if (match === null || match[1] === undefined) {
    return { name: null, description: null, body: markdown.trim() };
  }
  const frontmatter = match[1];
  const body = (match[2] ?? "").trim();
  let name: string | null = null;
  let description: string | null = null;
  for (const line of frontmatter.split(/\r?\n/u)) {
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) {
      continue;
    }
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const rawVal = line
      .slice(colonIdx + 1)
      .trim()
      .replaceAll(/^["']|["']$/gu, "");
    if (key === "name" && rawVal.length > 0) {
      name = rawVal;
    } else if (key === "description" && rawVal.length > 0) {
      description = rawVal;
    }
  }
  return { name, description, body };
}

function isValidSkillsDir(candidate: string): boolean {
  if (!existsSync(candidate)) {
    return false;
  }
  try {
    return readdirSync(candidate, { withFileTypes: true }).some(
      (entry) =>
        entry.isDirectory() &&
        entry.name.startsWith("xguru-") &&
        existsSync(join(candidate, entry.name, "SKILL.md")),
    );
  } catch {
    return false;
  }
}

export function resolveSkillsDirectory(
  explicitDir?: string,
  env?: Record<string, string | undefined>,
): string | null {
  const sourceEnv = env ?? process.env;
  const candidates: string[] = [];
  if (explicitDir !== undefined && explicitDir.trim().length > 0) {
    candidates.push(resolve(explicitDir.trim()));
  }
  const envDir = sourceEnv["XGURU_SKILLS_DIR"]?.trim();
  if (envDir !== undefined && envDir.length > 0) {
    candidates.push(resolve(envDir));
  }
  const electronResources =
    typeof process === "object" &&
    "resourcesPath" in process &&
    typeof process.resourcesPath === "string"
      ? join(process.resourcesPath, "skills")
      : null;
  if (electronResources !== null) {
    candidates.push(electronResources);
  }

  let cursor = resolve(import.meta.dirname);
  for (let depth = 0; depth < 8; depth += 1) {
    candidates.push(join(cursor, "skills"));
    const parent = dirname(cursor);
    if (parent === cursor) {
      break;
    }
    cursor = parent;
  }
  candidates.push(join(process.cwd(), "skills"));

  for (const candidate of candidates) {
    if (isValidSkillsDir(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function loadRobotSkills(
  explicitDir?: string,
  env?: Record<string, string | undefined>,
): RobotSkillDescriptor[] {
  const dir = resolveSkillsDirectory(explicitDir, env);
  if (dir === null) {
    return [];
  }
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("xguru-"))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  const skills: RobotSkillDescriptor[] = [];
  for (const entry of entries) {
    const filePath = join(dir, entry.name, "SKILL.md");
    if (!existsSync(filePath)) {
      continue;
    }
    const raw = readFileSync(filePath, "utf8");
    const parsed = parseFrontmatter(raw);
    const id = parsed.name ?? entry.name;
    const shortSlug = id.startsWith("xguru-") ? id.slice("xguru-".length) : id;
    skills.push({
      id,
      slashCommand: `/${shortSlug}`,
      name: id,
      description: parsed.description ?? `X-Guru ${shortSlug} playbook robot.`,
      filePath,
      instructions: parsed.body,
    });
  }
  return skills;
}

export function toSkillSummaryDto(skill: RobotSkillDescriptor): RobotSkillSummaryDto {
  return {
    id: skill.id,
    slashCommand: skill.slashCommand,
    name: skill.name,
    description: skill.description,
  };
}

export function resolveInvokedSkill(
  skills: readonly RobotSkillDescriptor[],
  explicitSkillId: string | undefined,
  message: string,
  fallbackSkillId?: string | null,
): { readonly skill: RobotSkillDescriptor | null; readonly cleanedMessage: string } {
  const findByIdOrAlias = (rawId: string): RobotSkillDescriptor | null => {
    const normalized = rawId.trim().toLowerCase().replace(/^\/+/u, "");
    if (normalized.length === 0) {
      return null;
    }
    return (
      skills.find(
        (s) =>
          s.id.toLowerCase() === normalized || s.slashCommand.slice(1).toLowerCase() === normalized,
      ) ?? null
    );
  };

  if (explicitSkillId !== undefined && explicitSkillId.trim().length > 0) {
    return { skill: findByIdOrAlias(explicitSkillId), cleanedMessage: message };
  }

  const slashMatch = /^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/iu.exec(message.trim());
  if (slashMatch !== null && slashMatch[1] !== undefined) {
    const matched = findByIdOrAlias(slashMatch[1]);
    if (matched !== null) {
      const rest = (slashMatch[2] ?? "").trim();
      return {
        skill: matched,
        cleanedMessage:
          rest.length > 0 ? rest : `Run the ${matched.id} workflow for my current X-Guru account.`,
      };
    }
  }

  if (
    fallbackSkillId !== undefined &&
    fallbackSkillId !== null &&
    fallbackSkillId.trim().length > 0
  ) {
    return { skill: findByIdOrAlias(fallbackSkillId), cleanedMessage: message };
  }

  return { skill: null, cleanedMessage: message };
}
