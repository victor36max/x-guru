import type { PlaybookChapterReference } from "./types.js";

const ALL_STAGES = [
  "stage_0_foundation",
  "stage_1_signal",
  "stage_2_winners",
  "stage_3_scale",
] as const;

export const PLAYBOOK_CHAPTERS_PART_1: readonly PlaybookChapterReference[] = [
  {
    chapter: "00",
    number: 0,
    slug: "intro-manifesto-second-chance",
    title: "00. Intro — Proof, Second-Chance Principle & Core Manifesto",
    stageRelevance: ALL_STAGES,
    summary:
      "Establishes the operating philosophy: small-account growth is a repeatable system of cold-reader writing, batch volume, and retrying solid posts that missed on attempt one.",
    keyPrinciples: [
      "First-attempt quiet reach is normal variance, not proof an idea failed.",
      "Identical high-clarity copy can outperform by 90x+ on a later attempt after the 48h feed TTL.",
      "Treat X growth as a disciplined 60-minute daily craft rather than a lottery or vanity dashboard.",
    ],
    formulasAndRules: [
      "Second-chance resurrection rule: revisit 5-check-passed posts under 2K views 7–14 days later.",
      "Zero-slop authorship: every published word belongs to the human creator.",
    ],
    tags: ["manifesto", "second-chance", "resurrection", "mindset", "baseline"],
  },
  {
    chapter: "01",
    number: 1,
    slug: "stranger-first-audit",
    title: "01. Stranger-First Writing & S/F Audit",
    stageRelevance: ["stage_0_foundation", "stage_1_signal"],
    summary:
      "Diagnoses why dormant accounts stay invisible: writing for friends who already know your backstory instead of distracted strangers scrolling on mobile.",
    keyPrinciples: [
      "Assume every reader is a cold stranger holding a phone in one hand while distracted.",
      "Grade the last 10 original posts strictly as Stranger-legible (S) or Friend-only insider (F).",
      "Eliminate insider openers that require prior context about your company, team, or launch.",
    ],
    formulasAndRules: [
      "2-minute S/F audit: inspect the last 10 original posts and compute S/(S+F) ratio.",
      "Banned insider patterns: 'Excited to share', 'Big news', 'Quick update for everyone following'.",
    ],
    tags: ["stranger-first", "sf-audit", "insider-opener", "cold-reader", "clarity"],
  },
  {
    chapter: "02",
    number: 2,
    slug: "power-law-batch-of-30",
    title: "02. Power-Law Math & Batch-of-30 Evaluation",
    stageRelevance: ["stage_1_signal", "stage_2_winners", "stage_3_scale"],
    summary:
      "Explains heavy-tailed X reach distributions and replaces emotional single-post grading with 30-post cohort batches and binomial hit probability.",
    keyPrinciples: [
      "Roughly 70% of posts will remain quiet even on rapidly growing accounts.",
      "A small top fraction of breakout posts accounts for the majority of total impressions.",
      "Never judge individual posts red/green; evaluate batches of 30 and study top outliers.",
    ],
    formulasAndRules: [
      "Binomial hit probability: P(>=1 hit in N posts) = 1 - (1 - p)^N (e.g., 10->29%, 30->64%, 100->97%).",
      "Batch container size: 30 published posts per cohort; run outlier retro at batch completion.",
    ],
    tags: ["power-law", "batch-30", "binomial", "outliers", "analytics"],
  },
  {
    chapter: "03",
    number: 3,
    slug: "feed-physics-audition-weights",
    title: "03. Feed Physics, 2-Hour Audition Door & Reaction Weights",
    stageRelevance: ["stage_1_signal", "stage_2_winners", "stage_3_scale"],
    summary:
      "Maps the mechanical constraints of the For You feed: 48h TTL, small-account 2-hour audition window, author self-competition decay, and relative engagement weights.",
    keyPrinciples: [
      "Accounts under 50K followers receive an early audition boost on original posts under 2h and under 200 views.",
      "Posting rapidly back-to-back triggers author self-competition decay across simultaneous posts.",
      "Sendability and two-way mutual replies dwarf passive likes; negative signals carry severe penalties.",
    ],
    formulasAndRules: [
      "48h For You TTL; 0.75x non-follower discount; self-competition decay: 100% -> 63% -> 44% -> 25%.",
      "Relative signal weights: Copy Link 20, Mutual Reply 20, Quote 7, Reply 5, DM 5, Follow 4, Repost 1, Like 0.708, Not Interested -61.8, Report -234, Bookmark 0 (creator utility signal).",
      "Mandatory sendability test: complete 'Someone will send this to [specific person] because [concrete reason]'.",
    ],
    tags: ["algorithm", "audition", "weights", "spacing", "sendability", "ttl"],
  },
  {
    chapter: "04",
    number: 4,
    slug: "four-line-intro-profile-match",
    title: "04. Four-Line Intro & 2-Second Profile Match",
    stageRelevance: ["stage_0_foundation", "stage_1_signal"],
    summary:
      "Turns the pinned intro post and profile surface into a high-conversion shop window using a strict 4-line structure, a 10-minute timer, and a 2-second profile scan.",
    keyPrinciples: [
      "Lead with a concrete number fact, a plain two-word role, what you are building plus one honest tension ('splinter'), and exactly who you want to meet.",
      "Enforce a hard 10-minute writing lock so you ship instead of polishing endlessly.",
      "Refresh the shop window periodically and keep avatar, bio, pinned post, and recent 5 posts aligned.",
    ],
    formulasAndRules: [
      "4-Line Intro slots: (1) concrete number fact, (2) two-word role, (3) current mission + splinter, (4) specific target peer.",
      "2-Second Profile Match checks: face larger than background, reader-benefit bio, pinned 4-line intro, top 5 posts match bio promise.",
    ],
    tags: ["intro", "profile", "pinned-post", "splinter", "conversion", "bio"],
  },
  {
    chapter: "05",
    number: 5,
    slug: "stranger-rooms-reply-cap",
    title: "05. Meeting Strangers, Standalone Replies & 80/Day Safety Cap",
    stageRelevance: ["stage_0_foundation", "stage_1_signal"],
    summary:
      "Details the small-account social discovery protocol: Stranger Rooms, the 4-step connect order, five standalone reply scaffolds, and the hard 80/day anti-shadowban governor.",
    keyPrinciples: [
      "Small accounts split effort roughly 50/50 between original posts and meaningful replies.",
      "Follow the 4-step Stranger Room sequence: find intro thread -> read carefully -> follow first -> ask one specific question.",
      "Write standalone replies that add value on their own; never post hollow praise.",
    ],
    formulasAndRules: [
      "Daily reply safety governor: amber caution at 65/day, hard friction brake at 80/day, maintain human reading dwell pace.",
      "5 Standalone Reply Scaffolds: Number, Exception, Specific Question, Context Joke, 1-Line Lived Story.",
    ],
    tags: ["stranger-rooms", "replies", "reply-cap", "scaffolds", "networking"],
  },
  {
    chapter: "06",
    number: 6,
    slug: "life-interview-three-topics",
    title: "06. Lived Experience, Life Interview & Strict 3-Topic Lock",
    stageRelevance: ["stage_0_foundation", "stage_1_signal"],
    summary:
      "Replaces generic opinions with concrete stories extracted through a structured text-based life interview and locks the account onto exactly three durable topic pillars.",
    keyPrinciples: [
      "Specific lived details consistently beat abstract hot takes and generic advice.",
      "Use a skeptical, anti-sycophancy text interview (supporting rough or bilingual brain-dumps) to mine atomic Story Bank entries.",
      "Lock exactly 3 topic pillars so readers know why to follow without trapping you in a single narrow niche.",
    ],
    formulasAndRules: [
      "Strict 3-Topic Pillar Lock: exactly 3 active slots (default fallback triad: Money, Love/Relationships, Things You Cannot Stop Arguing About).",
      "10 Life Interview starter prompts feed the Personal Story Bank with concrete 'only-I-know' facts.",
    ],
    tags: ["life-interview", "story-bank", "topics", "pillars", "authenticity"],
  },
  {
    chapter: "07",
    number: 7,
    slug: "turn-the-chair-dual-engine",
    title: "07. Turn the Chair Around & Reach vs. Conversion Dual Engine",
    stageRelevance: ["stage_1_signal", "stage_2_winners"],
    summary:
      "Reframes self-centered drafts so the reader is the protagonist, and separates high-reach utility posts from high-conversion personal/intro posts.",
    keyPrinciples: [
      "Rewrite 'I/My' opening lines into second-person reader stakes except on intros and honest milestones.",
      "Broad utility lists/charts drive reach; personal stories and pinned intros drive follower conversion.",
      "Track both engines separately so you do not abandon high-conversion posts just because raw reach is lower.",
    ],
    formulasAndRules: [
      "Chair-direction check: flag non-intro/non-milestone posts opening with self-focused framing.",
      "Dual-engine ratio: compare follows-per-1K-views on utility reach posts vs. personal/intro conversion posts.",
    ],
    tags: ["turn-the-chair", "dual-engine", "reach", "conversion", "framing"],
  },
  {
    chapter: "08",
    number: 8,
    slug: "five-line-hook-lab",
    title: "08. First-Line Mechanics, 8 Hook Archetypes & 5-Line Hook Lab",
    stageRelevance: ["stage_1_signal", "stage_2_winners"],
    summary:
      "Treats Line 1 above the mobile fold as the entire distribution gate, using 8 hook archetypes, a forced 5-variant drafting ritual, and three readability/payoff checks.",
    keyPrinciples: [
      "Draft 5 candidate first lines per post: lines 1–2 are clichés, line 3 is over-clever, lines 4–5 hold your real voice.",
      "Line 2 must immediately pay off Line 1's promise to avoid the -61.8 'Not Interested' penalty.",
      "Reframe personal milestones through an unimpressed household reaction to avoid bragging.",
    ],
    formulasAndRules: [
      "8 Hook Archetypes: Uncomfortable Number, Confession, Mirror Question, Unfair Ranking, Wrong Instruction, Serious/Silly Voice, Little Scene, Ready-Made Result.",
      "3 Hook Tests: Stranger scroll-stop, Dishwasher+child plain clarity, Line-2 payoff alignment.",
    ],
    tags: ["hooks", "archetypes", "mobile-fold", "payoff", "readability"],
  },
  {
    chapter: "09",
    number: 9,
    slug: "bookmarkable-lists-human-voice",
    title: "09. Bookmarkable Lists ('Build for Thursday') & Plain Human English",
    stageRelevance: ["stage_1_signal", "stage_2_winners"],
    summary:
      "Provides the 10 structural rules for reference lists people save for later and a bilingual/rough-note sharpening workflow that keeps human bluntness intact.",
    keyPrinciples: [
      "Optimize utility posts for bookmarks (future actionability) rather than fleeting applause.",
      "Publish as one cohesive single post with zero hashtags and an intentional omission that seeds replies and V2.",
      "Sharpen rough or non-native notes into plain concrete English without corporate AI clichés.",
    ],
    formulasAndRules: [
      "10 List Rules: start from real mess, 1 concrete action per item, explicit price/number/size, spicy item every 3–4 rows, half-sentence why, deliberate omission, single post (no 1/17 thread), effortless closing question, zero hashtags, natural voice.",
    ],
    tags: ["lists", "bookmarks", "bilingual", "human-editor", "spice-cadence"],
  },
  {
    chapter: "10",
    number: 10,
    slug: "viral-formats-visual-shapes",
    title: "10. Repeatable Formats, 3x10 Discovery Matrix & 2,000x2,000 Visuals",
    stageRelevance: ["stage_1_signal", "stage_2_winners"],
    summary:
      "Systematizes format discovery through a 2-week 3-topic by 10-shape test matrix, mobile-first 2,000x2,000px visual cards, and seeded playful first comments.",
    keyPrinciples: [
      "Winning formats pass 5 criteria: 1-second grasp, self-location, slightly debatable, 1-to-1 sendable, and low-energy repeatable.",
      "Use the Cover-the-Topics test: if a shape succeeds across >=3 of 5 distinct topics, commit to a 20-post series.",
      "Design visual charts at 2,000x2,000px for mobile (>90% iOS) with an @handle corner watermark and humorous small-print disclaimer.",
    ],
    formulasAndRules: [
      "3x10 Discovery Matrix: test 10 candidate shapes across 3 locked topics; trigger series at >=3/5 topic hits.",
      "9-Step Story-to-Series pipeline + seeded playful first comment to invite immediate debate.",
    ],
    tags: ["formats", "matrix", "charts", "visuals", "series", "watermark"],
  },
  {
    chapter: "11",
    number: 11,
    slug: "v2-same-day-breakout",
    title: "11. V2 Same-Day Breakout Protocol & Comment Mining",
    stageRelevance: ["stage_2_winners", "stage_3_scale"],
    summary:
      "Captures compounding momentum when a post crosses 5x rolling median views by mining replies for missing items and objections and shipping V2 the same day.",
    keyPrinciples: [
      "When a post hits >=5x rolling median views, pause the routine plan and ride the live wave.",
      "Cluster reader replies into 'you forgot' gaps and 'this is wrong because' objections.",
      "Publish V2 the same day announcing reader additions and reply-link V2 underneath V1.",
    ],
    formulasAndRules: [
      "Breakout threshold: views >= 5x rolling 30-post median within the active 48h TTL.",
      "5-Step V2 sequence: answer early comments -> mine gaps/objections -> publish V2 same day -> credit commenters -> link V2 under V1.",
    ],
    tags: ["v2", "breakout", "comment-mining", "iteration", "momentum"],
  },
  {
    chapter: "12",
    number: 12,
    slug: "one-idea-five-posts-self-quote",
    title: "12. 1-to-5 Idea Multiplier & Delayed Self-Quote",
    stageRelevance: ["stage_2_winners", "stage_3_scale"],
    summary:
      "Multiplies every strong idea into five distinct human-written posts and re-surfaces proven posts via delayed self-quotes after their 48h TTL expires.",
    keyPrinciples: [
      "One validated core idea yields five separate angles without sounding repetitive.",
      "Wait until Day +4 to +7 (past the 48h TTL) to self-quote a strong post with a fresh addendum.",
      "Harvest high-signal disagreements in comments as standalone follow-up posts.",
    ],
    formulasAndRules: [
      "5 Multiplier Pivots: Change Person, Change Shape, Change Side, Change Size, Answer Best Comment.",
      "Delayed Self-Quote window: Day +4 through Day +7 after original publication.",
    ],
    tags: ["multiplier", "repurposing", "self-quote", "angles", "disagreements"],
  },
] as const;
