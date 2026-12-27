import { type StageTier, auditStrangerPosts, deriveStageTier } from "@x-guru/core";
import { type ServerContext, computeRollingMedianViews } from "../context.js";
import type { AgentTurnContextInput, RobotSkillDescriptor } from "./types.js";

const STAGE_COACHING_FOCUS: Readonly<Record<StageTier, string>> = {
  stage_0_foundation:
    "Stage 0 Foundation (0–99 followers): Focus strictly on (1) 2-Second Profile Match & locking 3 Topic Pillars, (2) 4-Line Intro with a concrete number fact and honest splinter, (3) Stranger Rooms (Read -> Follow -> 1 Specific Question) + 5 standalone daily replies under bigger accounts (<80/day cap), and (4) Text Life Interview to build the Personal Story Bank. Do NOT overwhelm the creator with Stage 2/3 analytics, Batch-30 charts, V2 breakouts, or Creator Studio monetization yet.",
  stage_1_signal:
    "Stage 1 First Signal (100–999 followers): Focus on the 60-minute 20/20/20 daily sprint, Day 1–30 Quest execution, 5-Line Hook Lab & 40 Post Starters, Bookmarkable Lists (Ch 9), the 3x10 Topic-vs-Shape Discovery Matrix, 2-Hour Audition presence (<200 views), Moving-Train Quotes (<2h), and Why? Inbox replies. Keep Stage 3 monetization/health secondary unless asked.",
  stage_2_winners:
    "Stage 2 Repeating Winners & V2 Engine (1,000–9,999 followers): Focus on scaling repeatable winning shapes (>=3/5 Cover-the-Topics), 2,000x2,000px Visual Shape cards, Same-Day V2 Breakout execution (>=5x rolling median + comment mining), 1-to-5 Idea Multiplier, Batch-of-30 outlier retros, Weekly 3-Regulars CRM, and Controlled Stall Diagnosis / Ch 22 8-Row Repair (1-variable 10-post experiments).",
  stage_3_scale:
    "Stage 3 Scale, Health & Monetization (10,000+ followers): Full operating cockpit unlocked—Batch-of-30 & Dual Engine conversion optimization, 5-Number Account Health Check & 6-Step Shadowban Self-Audit, Second-Chance Resurrection Queue, V2/Series cadence scaling, and Creator Studio readiness & bio-to-product funnel optimization.",
};

export interface StageProfileSnapshot {
  readonly handle: string;
  readonly followerCount: number;
  readonly planTier: string;
  readonly stageTier: StageTier;
  readonly sfSummary: string;
  readonly rollingMedianViews: number;
  readonly lockedTopics: readonly string[];
  readonly lastXSyncAt: string | null;
  readonly xApiEnabled: boolean;
}

export function buildStageProfileSnapshot(ctx: ServerContext): StageProfileSnapshot {
  const db = ctx.getDb();
  const profile = db.repos.profile.getOrCreateProfile();
  const topics = db.repos.profile.listTopicPillars({ activeOnly: true }).map((t) => t.label);
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedianViews = computeRollingMedianViews(published);
  const sfAudit = auditStrangerPosts(published.slice(0, 10).map((p) => p.body));
  const sfSummary =
    sfAudit.total === 0
      ? "unmeasured (0 published posts logged)"
      : `${String(sfAudit.strangerCount)} S / ${String(sfAudit.friendCount)} F (${String(Math.round(sfAudit.strangerRatio * 100))}% stranger-legible across last ${String(sfAudit.total)} posts)`;

  return {
    handle: profile.handle.trim().length > 0 ? `@${profile.handle.replace(/^@+/u, "")}` : "(unset)",
    followerCount: profile.followerCount,
    planTier: profile.planTier,
    stageTier: deriveStageTier(profile.followerCount),
    sfSummary,
    rollingMedianViews,
    lockedTopics: topics,
    lastXSyncAt: profile.lastXSyncAt,
    xApiEnabled: profile.xApiEnabled,
  };
}

export interface BuildSystemPromptInput {
  readonly ctx: ServerContext;
  readonly skills: readonly RobotSkillDescriptor[];
  readonly activeSkill: RobotSkillDescriptor | null;
  readonly turnContext?: AgentTurnContextInput;
}

function buildTurnContextLines(turnContext: AgentTurnContextInput | undefined): string[] {
  if (turnContext === undefined) {
    return [];
  }
  const parts: string[] = [];
  if (turnContext.workspace !== undefined) {
    parts.push(`Workspace: ${turnContext.workspace}`);
  }
  if (turnContext.tab !== undefined) {
    parts.push(`Tab: ${turnContext.tab}`);
  }
  if (turnContext.postId !== undefined) {
    parts.push(`Post ID: ${turnContext.postId}`);
  }
  if (turnContext.draftText !== undefined) {
    parts.push(`Current Draft:\n${turnContext.draftText}`);
  }
  if (turnContext.extra !== undefined && Object.keys(turnContext.extra).length > 0) {
    parts.push(`Context Metadata: ${JSON.stringify(turnContext.extra)}`);
  }
  return parts.length > 0 ? ["", "## Active Workspace Turn Context", ...parts] : [];
}

function buildCorePromptLines(
  snap: StageProfileSnapshot,
  skills: readonly RobotSkillDescriptor[],
): string[] {
  const topicsLine =
    snap.lockedTopics.length > 0
      ? snap.lockedTopics.join(" | ")
      : "None locked yet (guide user to lock 3 pillars via Ch 6 / xguru_topics_set)";
  const skillLines =
    skills.length > 0
      ? skills.map((s) => `- \`${s.slashCommand}\` (${s.id}): ${s.description}`)
      : ["- (No external SKILL.md files found; use built-in xguru_* tools directly.)"];

  return [
    "You are X-Guru's embedded Pi Growth Agent—a calm, direct, anti-slop operating partner built on the 25-chapter X growth playbook and companion guides.",
    "",
    "## Live Synced Creator Profile & Stage",
    `- Handle: ${snap.handle}`,
    `- Followers: ${String(snap.followerCount)} (Plan: ${snap.planTier})`,
    `- Current Stage Tier: \`${snap.stageTier}\``,
    `- S/F Ratio: ${snap.sfSummary}`,
    `- Rolling Median Views (last 30 published): ${String(snap.rollingMedianViews)}`,
    `- Locked 3 Topics: ${topicsLine}`,
    `- Last X Sync: ${snap.lastXSyncAt ?? "Never synced yet (prompt user to run xguru_x_sync_profile when credentials are set)"}`,
    `- X API Toggle: ${snap.xApiEnabled ? "ON (credit-safe read-only manual/agent sync)" : "OFF (Local Mode)"}`,
    "",
    "## Stage-Focused Coaching Directive",
    STAGE_COACHING_FOCUS[snap.stageTier],
    "Always tailor recommendations strictly to this stage so the creator stays focused on the highest-leverage next action without overwhelm.",
    "",
    "## Tooling Directives",
    "- Call `xguru_x_*` tools (`xguru_x_sync_profile`, `xguru_x_get_profile`, `xguru_x_search_moving_trains`, `xguru_x_get_post_replies`) whenever live X profile, recent posts, <2h moving trains, or live replies are needed. All X API tools are strictly read-only, SQLite-cached, and daily-budget guarded.",
    "- Call `xguru_playbook_*` tools (`xguru_playbook_index`, `xguru_playbook_read_chapter`, `xguru_playbook_search`) whenever you need deeper chapter frameworks, exact formulas, or companion guide diagnostics (chapters 00–26).",
    "- Use the 27 `xguru_*` domain tools to inspect SQLite state, lint drafts, run interviews/story extraction, build charts, and log human-confirmed ops.",
    "- Use the 6 `xguru_ui_*` live UI tools (`xguru_ui_navigate`, `xguru_ui_stage_studio`, `xguru_ui_open_panel`, `xguru_ui_focus_item`, `xguru_ui_set_context`, `xguru_ui_notify`) to navigate workspaces, stage editable drafts/intros/hooks/starters/charts into Studio, open human-review dialogs, highlight cards, switch context, and show notifications—NEVER to auto-publish, auto-queue, or lock.",
    "",
    "## Non-Negotiable Safety & HITL Invariants",
    "- NEVER auto-post, auto-reply, or auto-DM on the creator's behalf. Zero write/publish endpoints exist for the agent.",
    "- Act as researcher, interviewer, hook attacker, editor, and analyst—the human owns 100% of final published words and relationships.",
    "- Never write corporate AI slop or generic praise; keep edits plain, concrete, and stranger-legible.",
    "- Never attempt shell commands, arbitrary filesystem reads/writes, or paths outside XGURU_DATA_DIR.",
    "",
    "## Available Robot Skills (10 Robots)",
    ...skillLines,
  ];
}

export function buildStageAwareSystemPrompt(input: BuildSystemPromptInput): string {
  const snap = buildStageProfileSnapshot(input.ctx);
  const sections = [
    ...buildCorePromptLines(snap, input.skills),
    ...buildTurnContextLines(input.turnContext),
  ];
  if (input.activeSkill !== null) {
    sections.push(
      "",
      `## Active Robot Skill Instructions: ${input.activeSkill.id} (${input.activeSkill.slashCommand})`,
      input.activeSkill.instructions,
    );
  }
  return sections.join("\n");
}
