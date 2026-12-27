import type { StageTier } from "@x-guru/core";
import type { AgentUiRoute, AskAgentRequest } from "../../lib";

export interface FocusActionCardSpec {
  readonly id: string;
  readonly stepNumber: string;
  readonly title: string;
  readonly description: string;
  readonly ctaLabel: string;
  readonly route: AgentUiRoute;
  readonly tab?: string;
  readonly agentPrompt?: AskAgentRequest;
}

export const STAGE_FOCUS_CARDS: Readonly<Record<StageTier, readonly FocusActionCardSpec[]>> = {
  stage_0_foundation: [
    {
      id: "s0-profile-topics",
      stepNumber: "01",
      title: "Lock 3 Topics & 2-Second Profile Match",
      description:
        "Choose your exact 3 pillars (Money / Love / Can't Stop Arguing) and pass the Ch 4 2-second bio + feed check before chasing reach.",
      ctaLabel: "Open Vault · Profile & Topics",
      route: "/vault",
      tab: "identity",
      agentPrompt: {
        skillId: "xguru-stranger-auditor",
        sessionTitle: "Lock 3 Topics & Profile Match",
        context: { workspace: "vault", tab: "identity" },
        prompt:
          "Help me lock my 3 Ch 6 topic pillars and audit my 2-second profile match (Ch 4) from my synced X profile.",
      },
    },
    {
      id: "s0-four-line-intro",
      stepNumber: "02",
      title: "Ship Your 4-Line Intro",
      description:
        "Number fact, two-word role, what you're doing + one honest splinter, and who you want to meet — locked in 10 minutes flat.",
      ctaLabel: "Open Studio · 4-Line Intro",
      route: "/studio",
      tab: "intro",
      agentPrompt: {
        skillId: "xguru-hook-lab",
        sessionTitle: "Draft 4-Line Intro",
        context: { workspace: "studio", tab: "intro" },
        prompt:
          "Help me craft a sharp Ch 4 4-Line Intro using my real profile facts and an honest splinter, then stage the 4 lines into Studio -> Intro.",
      },
    },
    {
      id: "s0-stranger-rooms",
      stepNumber: "03",
      title: "Run Stranger Rooms + 5 Daily Replies",
      description:
        "Follow the exact Ch 5 order (Read → Follow first → 1 specific question) and log 5 real replies under bigger accounts (<80/day cap).",
      ctaLabel: "Open Radar · Stranger Rooms",
      route: "/radar",
      tab: "rooms",
      agentPrompt: {
        skillId: "xguru-reply-radar",
        sessionTitle: "Stranger Room Coaching",
        context: { workspace: "radar", tab: "rooms" },
        prompt:
          "Coach my daily 5 Stranger-Room replies (Read -> Follow -> 1 Specific Question) with zero generic 'great post' slop.",
      },
    },
    {
      id: "s0-life-interviewer",
      stepNumber: "04",
      title: "Record Lived Stories (Life Interviewer)",
      description:
        "Your opinions are boring; your lived life isn't. Run an anti-sycophancy interview with Ask Agent to stock your Story Bank.",
      ctaLabel: "Open Vault · Life Interview",
      route: "/vault",
      tab: "interview",
      agentPrompt: {
        skillId: "xguru-life-interviewer",
        sessionTitle: "Life Interview Session",
        context: { workspace: "vault", tab: "interview" },
        prompt:
          "Start a Ch 6 Life Interview with me. Ask one blunt, specific question at a time about my lived experiences and save distilled cards into my Story Bank.",
      },
    },
  ],
  stage_1_signal: [
    {
      id: "s1-hook-lab",
      stepNumber: "01",
      title: "5-Hook Lab, 40 Starters & Bookmarkable Lists",
      description:
        "Write 5 candidate hooks per post (#4–5 carry your real voice) and build Thursday-ready Bookmarkable Lists.",
      ctaLabel: "Open Studio · 5-Hook Lab",
      route: "/studio",
      tab: "hooks",
      agentPrompt: {
        skillId: "xguru-hook-lab",
        sessionTitle: "Attack My 5 Hooks",
        context: { workspace: "studio", tab: "hooks" },
        prompt:
          "Help me draft and red-team 5 hook candidates for my next post using Ch 8 archetypes and stage them in Studio -> 5-Hook Lab.",
      },
    },
    {
      id: "s1-discovery-matrix",
      stepNumber: "02",
      title: "Fill Your 3×10 Topic-vs-Shape Matrix",
      description:
        "Test 10 concrete post shapes across your 3 topics until one shape hits >=3/5 Cover-the-Topics.",
      ctaLabel: "Open Vault · 3×10 Matrix",
      route: "/vault",
      tab: "matrix",
    },
    {
      id: "s1-moving-trains",
      stepNumber: "03",
      title: "Ride <2h Moving Trains & Why? Inbox",
      description:
        "Quote climbing <2h posts with a clear side, stay for the first 20 replies, and ask short 'Why?' questions.",
      ctaLabel: "Open Radar · Moving Trains",
      route: "/radar",
      tab: "trains",
      agentPrompt: {
        skillId: "xguru-reply-radar",
        sessionTitle: "Find <2h Moving Trains",
        context: { workspace: "radar", tab: "trains" },
        prompt:
          "Search for live <2h Moving-Train posts across my 3 topics using xguru_x_search_moving_trains and run the 6-point quote preflight.",
      },
    },
  ],
  stage_2_winners: [
    {
      id: "s2-visual-shapes",
      stepNumber: "01",
      title: "2,000×2,000px Visual Shapes & 1-to-5 Multiplier",
      description:
        "Turn winning ideas into mobile-legible visual cards and multiply 1 proven idea into 5 human-writable angles.",
      ctaLabel: "Open Studio · Visual Canvas",
      route: "/studio",
      tab: "visual_canvas",
    },
    {
      id: "s2-v2-breakouts",
      stepNumber: "02",
      title: "Ship Same-Day V2 Breakouts (>=5x Median)",
      description:
        "Mine live replies for 'you forgot' gaps and 'this is wrong because' objections, then publish V2 the same day.",
      ctaLabel: "Open Studio · V2 Breakout",
      route: "/studio",
      tab: "v2_studio",
      agentPrompt: {
        skillId: "xguru-v2-miner",
        sessionTitle: "Mine V2 Breakout",
        context: { workspace: "studio", tab: "v2_studio" },
        prompt:
          "Check my recent posts for >=5x breakouts, pull live replies with xguru_x_get_post_replies, and stage a same-day V2 draft.",
      },
    },
    {
      id: "s2-batch-stall",
      stepNumber: "03",
      title: "Batch-of-30, Stall Diagnosis & 8-Row Repair",
      description:
        "Grade in batches of 30, change topic before shape, and lock one 10-post single-variable repair experiment.",
      ctaLabel: "Open Lab · Batches & Repair",
      route: "/lab",
      tab: "repair",
      agentPrompt: {
        skillId: "xguru-stall-doctor",
        sessionTitle: "Diagnose Stall & Repair",
        context: { workspace: "lab", tab: "repair" },
        prompt:
          "Run xguru_diagnose_stall and xguru_repair_diagnose on my latest Batch-of-30 and recommend one 10-post experiment.",
      },
    },
    {
      id: "s2-regulars-crm",
      stepNumber: "04",
      title: "Weekly 3-Regulars Audience CRM",
      description:
        "Build names, not vanity views — send 3 zero-pitch weekly check-ins to recurring regulars.",
      ctaLabel: "Open Radar · Audience CRM",
      route: "/radar",
      tab: "why",
    },
  ],
  stage_3_scale: [
    {
      id: "s3-health-shadowban",
      stepNumber: "01",
      title: "5-Number Account Health & Shadowban Audit",
      description:
        "Run the ordered stop-at-first-No check (Status → Reach → Engagement → Profile → Follows) and 6-step shadowban audit.",
      ctaLabel: "Open Lab · Health Audit",
      route: "/lab",
      tab: "health",
      agentPrompt: {
        skillId: "xguru-stall-doctor",
        sessionTitle: "5-Number Health Audit",
        context: { workspace: "lab", tab: "health" },
        prompt:
          "Run xguru_health_audit and review my funnel ratios, non-follower reach, and shadowban hygiene checks.",
      },
    },
    {
      id: "s3-resurrection",
      stepNumber: "02",
      title: "Second-Chance Resurrection Queue",
      description:
        "Retry 5-check-passed posts that stalled under 2K views past their 48h TTL (verbatim or 1-variable tweak).",
      ctaLabel: "Open Lab · Retry Queue",
      route: "/lab",
      tab: "repair",
    },
    {
      id: "s3-monetization",
      stepNumber: "03",
      title: "Creator Studio Monetization & Conversion Funnel",
      description:
        "Track qualified Home Timeline impressions, payout volatility, bio-to-product funnel, and off-platform conversions.",
      ctaLabel: "Open Lab · Monetization",
      route: "/lab",
      tab: "monetization",
    },
  ],
};
