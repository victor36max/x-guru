import type { PlaybookChapterReference } from "./types.js";

const ALL_STAGES = [
  "stage_0_foundation",
  "stage_1_signal",
  "stage_2_winners",
  "stage_3_scale",
] as const;

export const PLAYBOOK_CHAPTERS_PART_2: readonly PlaybookChapterReference[] = [
  {
    chapter: "13",
    number: 13,
    slug: "stall-diagnosis-format-vs-topic",
    title: "13. Controlled Stall Diagnosis (Topic Fatigue vs. Format Fatigue)",
    stageRelevance: ["stage_2_winners", "stage_3_scale"],
    summary:
      "Prevents panic-abandoning working formats during quiet weeks by enforcing a 7-day wait and changing only one variable (topic first, then shape).",
    keyPrinciples: [
      "Do not react to a single slow week; wait 7 days before declaring a stall.",
      "Always keep the winning shape locked and test 3 fresh topics first.",
      "Monitor Follows per 1M Impressions (or per 1K when small) as the leading fatigue indicator.",
    ],
    formulasAndRules: [
      "Stall state machine: wait >=7d -> lock shape & test 3 new topics -> change shape only if all 3 consecutive new topics fail.",
      "One-variable rule: never change topic and shape simultaneously.",
      'Anti-Engagement-Pod rule (Dec 2026): likes from opening a post via direct link (group chats / like-for-like pods) have "no ranking impact" — only Home-feed likes count. Use peer chats only to pre-test 3 hooks before posting.',
    ],
    tags: [
      "stall",
      "fatigue",
      "diagnosis",
      "follows-per-million",
      "experiment",
      "engagement-pods",
      "direct-link-likes",
    ],
  },
  {
    chapter: "14",
    number: 14,
    slug: "moving-train-quote-posts",
    title: "14. Moving-Train Quote Posts (<2h Climbing Candidates)",
    stageRelevance: ["stage_1_signal", "stage_2_winners", "stage_3_scale"],
    summary:
      "Uses quote posts (weight 7) to borrow velocity from fast-climbing posts under 2 hours old while staying present for the first 20 replies.",
    keyPrinciples: [
      "Only quote rising posts under 2 hours old ('moving trains'), not stalled viral posts ('stations').",
      "Your quote must stand completely on its own, take a clear side, and contribute specific value.",
      "Stay active for the first 20 replies and optionally self-quote the next day with what you left out.",
    ],
    formulasAndRules: [
      "6-Point Quote Preflight: <2h and climbing, topic has pulse, specific value added, standalone readable, picks a side, creator available for first 20 replies.",
      "Source Deduplication rule (Dec 2026): X keeps only 1 post per feed sharing the same quoted post, image file, or video file. On crowded viral posts (>=50 quotes), borrow the format and bring your own story + original media instead of quoting.",
      "Winning-shapes discovery: search `<topic> min_faves:1000` to find proven niche formats to remix with your own lived story.",
    ],
    tags: [
      "moving-trains",
      "quote-posts",
      "first-20",
      "radar",
      "velocity",
      "deduplication",
      "min_faves",
    ],
  },
  {
    chapter: "15",
    number: 15,
    slug: "why-engagement-audience-crm",
    title: "15. 'Why?' Engagement Engine, 4x Mutuals & Audience CRM",
    stageRelevance: ALL_STAGES,
    summary:
      "Builds real two-way relationships through curiosity questions instead of receptionist replies, prioritizing 4x-weighted mutuals and recurring regulars.",
    keyPrinciples: [
      "Replace dead-end receptionist replies ('Thanks!') with short genuine questions ('Why?', 'What happened next?', 'What are you building?').",
      "Mutual-follower replies carry 4x the weight of ordinary replies (20 vs 5).",
      "Track recurring regulars by name and send 3 zero-pitch weekly check-ins.",
    ],
    formulasAndRules: [
      "3-Cadence Engagement Rhythm: (1) answer all replies in first 2h, (2) 5 standalone replies daily under bigger accounts in your 3 topics, (3) 3 zero-pitch DMs weekly to recurring regulars.",
      "Circle of 50 Mutuals (Stage 0/1): build 50 weekly-active peer mutuals instead of following famous accounts who never follow back (mutual replies score 4x: 20 vs 5).",
      "Posts-Before-Replies rule: X removes stranger replies from For You and scores follower replies at 75% — write your original posts before opening replies, and promote your best reply of the day into a standalone post.",
    ],
    tags: [
      "engagement",
      "why-question",
      "mutuals",
      "circle-of-50",
      "crm",
      "regulars",
      "receptionist-linter",
    ],
  },
  {
    chapter: "16",
    number: 16,
    slug: "ten-robots-hitl-boundary",
    title: "16. Ten Single-Purpose Robots, Strict HITL & Numeric QA",
    stageRelevance: ALL_STAGES,
    summary:
      "Defines how specialized AI assistants accelerate research, interviewing, hook critique, and analytics while enforcing an absolute ban on AI-written publishing or auto-replies.",
    keyPrinciples: [
      "Assign each AI helper one clear job: researcher, radar, hook attacker, interviewer, chart builder, analytics coach.",
      "Ironclad HITL rule: zero robot-published posts, zero robot replies, zero robot DMs.",
      "Audit every single number, date, and chart label before posting because models make quiet ~2% factual errors.",
    ],
    formulasAndRules: [
      "4 Core AI Prompts: (1) Finding the argument, (2) Finding your angle, (3) Attacking your hook, (4) Reading your numbers.",
      "Pre-publish Numeric QA gate: manually verify every extracted numeric claim before shipping.",
    ],
    tags: ["robots", "hitl", "ai-prompts", "numeric-qa", "anti-slop", "skills"],
  },
  {
    chapter: "17",
    number: 17,
    slug: "monetization-creator-studio-funnel",
    title: "17. Monetization, Creator Studio Bar & Bio-to-Product Funnel",
    stageRelevance: ["stage_2_winners", "stage_3_scale"],
    summary:
      "Covers Creator Studio eligibility thresholds, qualified-impression volatility, Day-0 paperwork hygiene, and off-platform product funnel tracking.",
    keyPrinciples: [
      "Prepare identity and payout paperwork early, but keep monetization secondary until traction compounds.",
      "Qualified impressions require Home Timeline, >=50% viewport, Premium viewers, and original posts only.",
      "Expect payout volatility and anchor long-term revenue on a clear 1-sentence bio-to-product funnel.",
    ],
    formulasAndRules: [
      "Creator Studio eligibility bar: active Premium/Premium+, >=500 verified followers, >=500,000 verified Home Timeline original impressions in 90 days (excl. replies), 18+ eligible country.",
      "Appeals rule: 1 appeal, then 42-day retry cooldown if rejected.",
    ],
    tags: ["monetization", "creator-studio", "qualified-impressions", "payouts", "funnel"],
  },
  {
    chapter: "18",
    number: 18,
    slug: "failure-museum-offline-anchor",
    title: "18. Failure Museum Anti-Patterns & Offline Grounding Anchor",
    stageRelevance: ALL_STAGES,
    summary:
      "Catalogs the seven highest-cost creator traps and introduces an offline grounding anchor to prevent compulsive impression-refresh addiction.",
    keyPrinciples: [
      "Avoid premature long essays when under 5K followers, quitting after attempt #1, and flogging V3 dead horses.",
      "Prefer clear change-over-time visuals over static talking/moving-image videos; verify carousel slide completeness.",
      "Close the app after the 60-minute sprint and return to a defined offline grounding anchor.",
    ],
    formulasAndRules: [
      "7 Failure Museum Anti-Patterns: premature essays (<5K followers), quitting after attempt #1, static video filler, V3 dead horse, missing carousel slide, follower-begging, meta 'how to grow on X' posts.",
    ],
    tags: ["anti-patterns", "failure-museum", "offline-anchor", "carousel-qa", "burnout"],
  },
  {
    chapter: "19",
    number: 19,
    slug: "sixty-minute-daily-schedule",
    title: "19. The 60-Minute Daily Operating Schedule (20/20/20 Split)",
    stageRelevance: ["stage_1_signal", "stage_2_winners", "stage_3_scale"],
    summary:
      "Structures daily X execution into six timed slots across three 20-minute blocks around a full-time builder schedule.",
    keyPrinciples: [
      "Run three 20-minute blocks (morning, lunch, evening) so X never cannibalizes engineering work.",
      "End each day with a 5-minute metric/observation log and 3 raw lines saved for tomorrow.",
      "When scaling time upward (e.g. to 3 hours), publish MORE posts rather than over-polishing one post.",
    ],
    formulasAndRules: [
      "Exact 60-min breakdown: 10m read 3 topics & save 2 rising posts, 15m write 2 posts (5 hooks each), 5m quote 1 rising post, 20m answer everyone + 5 replies elsewhere, 5m daily snapshot log, 5m capture 3 lines for tomorrow.",
    ],
    tags: ["schedule", "20-20-20", "daily-sprint", "tomorrow-lines", "time-management"],
  },
  {
    chapter: "20",
    number: 20,
    slug: "thirty-day-zero-to-traction",
    title: "20. Complete 30-Day Zero-to-Traction Roadmap & Month 2–3 Guard",
    stageRelevance: ["stage_0_foundation", "stage_1_signal", "stage_2_winners"],
    summary:
      "Sequences the first 30 days into four weekly phases and protects Month 2–3 momentum against premature side-quests.",
    keyPrinciples: [
      "Days 1–7 (Get a face): profile match, 4-line intro, life interview, 3x10 story seeds, Stranger Rooms.",
      "Days 8–14 (Make noise): daily original posts, 5-hook drills, moving-train quotes, Batch retro #1.",
      "Days 15–21 (Find the shape) and Days 22–30 (Ride it): converge on winning shape, launch series, publish Day-30 real-numbers recap.",
    ],
    formulasAndRules: [
      "4 Phases: Days 1–7 Get a face -> Days 8–14 Make noise -> Days 15–21 Find the shape -> Days 22–30 Ride it.",
      "Month 2: commit to a repeatable series; Month 3: anti-distraction guard (do not dilute into podcasts/side channels).",
    ],
    tags: ["30-day-quest", "roadmap", "phases", "month-2", "month-3", "focus"],
  },
  {
    chapter: "21",
    number: 21,
    slug: "forty-post-starters",
    title: "21. Forty Post Starters Across Four Prompt Categories",
    stageRelevance: ["stage_0_foundation", "stage_1_signal", "stage_2_winners"],
    summary:
      "Eliminates blank-page friction with 40 tested post starters grouped across personal life, work, reader problems, and constructive arguments.",
    keyPrinciples: [
      "Pair each starter template with a real card from your Personal Story Bank and one of your 3 locked topics.",
      "Expect roughly 30 of 40 starters to produce quiet results while surfacing 3–5 strong personal lanes.",
      "Track tested starter coverage (N/40) to keep experimentation systematic.",
    ],
    formulasAndRules: [
      "4 Categories x 10 Starters = 40 total: From Your Life (10), From Your Work (10), About Them (10), To Start an Argument (10).",
    ],
    tags: ["starters", "prompts", "blank-page", "mad-libs", "ideas"],
  },
  {
    chapter: "22",
    number: 22,
    slug: "eight-row-diagnostic-repair",
    title: "22. 8-Row Diagnostic Repair Table & 10-Post Experiment Lock",
    stageRelevance: ["stage_2_winners", "stage_3_scale"],
    summary:
      "Maps eight recurring creator symptoms to a single root cause and enforces disciplined 10-post single-variable repair experiments.",
    keyPrinciples: [
      "Match observable symptoms to one concrete bottleneck before rewriting your entire strategy.",
      "Change exactly one variable at a time and hold it steady across 10 consecutive posts.",
      "Compare before-median vs. after-median views objectively at experiment completion.",
    ],
    formulasAndRules: [
      "8 Repair Rows: under_200_views, views_fine_no_follows, saved_low_views, likes_no_replies, same_ten_people, one_hit_then_nothing, sudden_drop_near_zero, hate_opening_app.",
      "Single-variable experiment lock: max 1 active experiment, 10-post minimum cohort.",
      'Anti-Engagement-Pod diagnostic: rapid early likes from direct links followed by a flatline happen because direct-link likes carry "no ranking impact" in X\'s algorithm; use peer chats only to pre-test 3 hooks before posting.',
    ],
    tags: ["repair", "diagnostics", "experiments", "troubleshooting", "metrics", "engagement-pods"],
  },
  {
    chapter: "23",
    number: 23,
    slug: "five-checks-anti-drafts-gate",
    title: "23. Read-Aloud Ritual, 5-Check Publish Gate & Anti-Drafts Mandate",
    stageRelevance: ALL_STAGES,
    summary:
      "Installs a 60-second pre-publish checklist that prevents low-clarity posts and eliminates passive drafts graveyards via a 24-hour Ship-or-Trash rule.",
    keyPrinciples: [
      "Read every post aloud once before publishing to catch robotic rhythm and hidden jargon.",
      "Score 4–5/5 ships immediately; score 3/5 triggers a Line-1 rewrite and immediate ship.",
      "Never hoard dead drafts: unfinished scratchpads expire into a Ship-or-Trash decision after 24 hours.",
    ],
    formulasAndRules: [
      "5 Pre-Post Checks: (1) Stranger understands?, (2) Stop for Line 1?, (3) Clear sender->recipient sendability?, (4) Only-I-know detail?, (5) Stay & answer for 2h?",
      "Gate threshold: >=4/5 pass; 3/5 rewrite Line 1; 24h scratchpad TTL.",
    ],
    tags: ["publish-gate", "five-checks", "read-aloud", "anti-drafts", "ship-or-trash"],
  },
  {
    chapter: "24",
    number: 24,
    slug: "operational-faq-links-critic-triage",
    title: "24. Operational FAQ: Links in Replies, Critic Triage & 90-Day Runway",
    stageRelevance: ALL_STAGES,
    summary:
      "Answers practical execution questions: Premium baseline economics, 2-hour availability scheduling, link-to-reply splitting, 3-bucket critic triage, and 90-day durable assets.",
    keyPrinciples: [
      "Keep external URLs out of the main post body; auto-split them into Reply #1.",
      "Schedule strictly around when you are free to reply for 2 hours—ignore fake best-time heatmaps.",
      "Triage critics in seconds: funny -> play back, precise -> fuel V2, abusive/empty -> mute.",
    ],
    formulasAndRules: [
      "3-Bucket Critic Triage: funny | precise (feeds V2) | mute.",
      "90-Day Durable Asset Runway: build 100 atomic stories, recurring peers, and sharp cold-reader ear regardless of viral timing.",
    ],
    tags: ["links-in-replies", "critic-triage", "timing", "premium", "runway", "faq"],
  },
] as const;
