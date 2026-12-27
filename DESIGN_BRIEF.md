# X-Guru — Design & Architecture Brief

> **Mode:** Operate (Desktop-first Web App + Thin Electron macOS Wrapper + Embedded Pi Agent Server + CLI + Agent Skills)  
> **Source Authority:** Complete 25-chapter X Article (*"How to grow on X when nobody knows you exist"*, `@MaximLevoshin`, Dec 19, 2026), all 10 recovered embedded tables/charts, and all 6 companion guides (`levoshin.com/en/`).  
> **Product Truth:** [PRODUCT.md](file:///Users/victorchan/Developer/x-guru/PRODUCT.md)

---

## 1. Job, Audience & Operating Mode

- **Who arrives:** A solo builder / non-native English creator starting from a small or dormant X account (starting with `@victor36max_` at 67 followers, `PremiumPlus` active, median 95.5 original views, 0 bookmarks, 6 S / 4 F ratio, strong reply voice up to 7.9K views), plus future open-source self-hosters who already live in terminals and AI coding agents.
- **Operating scene:** Three 20-minute sprints per day (morning, lunch, evening) around engineering work, with a macOS menu-bar HUD watching the 2-hour Post Audition window and 80/day reply cap, and coding agents (Claude Code, Antigravity, Codex, Supersonic) running Max's "10 Robots" against the same local SQLite database.
- **Visitor mode:** **Operate** — scanability, earned familiarity, tight task loops, and zero decorative clutter. Visual world & token selection (`DESIGN.md`) will run cleanly through `/impeccable` `new-work` / `concept-seed --scope direction --mode operate` right before frontend implementation starts.

---

## 2. Outcome, Proof & Product-Specific Truth

- **Primary daily actions:** (1) Ship 1–2 stranger-legible original posts (passing the 5-Check Gate, with 5 candidate hooks), (2) Quote 1 `<2h` climbing post, (3) Engage replies during the 2-hour audition window + 5 standalone replies under bigger accounts (staying `<80/day`), (4) Log the 5-minute daily snapshot, and (5) Trigger same-day V2 escalation whenever any post crosses `>= 5x` median views.
- **Uniquely true mechanism:** Combines **behavioral guardrails** (hard 10:00 intro timer, anti-drafts graveyard, auto link-to-reply splitter, 80/day shadowban governor, Batch-of-30 anti-vanity analytics, 1-variable 10-post repair lock) with an **embedded Pi Agent Harness & "Ask Agent" runtime** (`@earendil-works/pi-ai` + `@earendil-works/pi-agent-core` server-side OAuth subscriptions, API keys, custom `models.json` endpoints, 34 typed `xguru_*` tools, plus `xguru` CLI + 10-Robot `SKILL.md` pack) and **mandatory credit-safe read-only X API sync** (`xApiEnabled: true` by default, zero background polling, SQLite-cached, driving stage-focused progressive onboarding across `stage_0_foundation` -> `stage_3_scale`).
- **Non-native English superpower:** Replaces voice notes with **Text Life Interview** + **Bilingual / Rough-Note -> Plain Human English** sharpening (side-by-side word diff, zero AI-slop clichés, preserves natural bluntness).

---

## 3. Complete 100%-Coverage Playbook Matrix (Every Technique Mapped)

Every technique across all 25 chapters, all 10 recovered tables, and all 6 companion guides maps to an explicit workspace feature, core rule/data model, agent/CLI surface, and offline (`X API OFF`) fallback:

| Source | Technique / Exact Rule / Recovered Data | Workspace & UX Mechanic | CLI / Agent / Skill Surface | Offline (`X API OFF`) Behavior |
|---|---|---|---|---|
| **Intro & Ch 25** | Second-chance proof (`1,868` -> `176,602` same 4 lines 9d later); "Attempt #1 != failure"; 10-line operating manifesto | **Second-Chance Resurrection Queue** (Lab): flags 5-check-passed posts `<2K` views after 48h TTL for 7–14d verbatim or 1-var retry | `xguru queue resurrect`, `xguru-batch-coach` | Uses manually logged / CSV-imported post metrics |
| **Ch 1** | Stranger vs. Friend (`S`/`F`) 2-min audit on last 10 posts; "Phone + Sandwich" cold-reader constraint; ban insider openers (`"Excited to share"`, `"Big news"`) | **S/F Auditor** (Day-Zero & Lab) + live **Insider Opener Linter** in Studio composer | `xguru audit sf`, `xguru lint <file>`, `xguru-stranger-auditor` | Paste last 10 posts or import X archive CSV |
| **Ch 2 + Tbl 2 & 3** | Power-law math (`1,232/1,722` `<5K`, `58 >100K`, `15 >1M`, top 10 = `59%`); Binomial hit curve (`10->29%`, `30->64%`, `100->97%`); **Batch-of-30** grading (never single posts) | **Batch-of-30 Containers** (Lab): groups posts into 30-post cohorts, hides individual red badges, live calibrated `P(>=1 hit)` curve, Batch-30 Outlier Retro modal | `xguru batch status`, `xguru batch retro`, `xguru-batch-coach` | Full math runs on local SQLite logged/imported posts |
| **Ch 3 + Tbl 4** | **48h For You TTL**; **`<=50K` / `<2h` / `<200` views** original-only audition boost (~pos 16); **Self-competition decay** (`100%/63%/44%/25%`); **`0.75x`** non-follower discount; **Exact weights**: Copy Link `20`, Mutual Reply `20`, Quote `7`, Reply `5`, DM `5`, Follow `4`, Repost `1`, Like `0.708`, Not Interested `-61.8`, Report `-234`, Bookmark `0` (creator signal only); Mandatory `"Someone will send this to ___ because ___"` | **2-Hour Audition Timer & 200-View Bar** (Today + Mac menu bar); **Self-Competition Spacing Queue** (`100%/63%/44%/25%` preview); **Mandatory Sendability Field** rejecting vague nouns (`"my industry"`); **Distribution vs. Utility (Bookmark) Split** | `xguru post check`, `xguru schedule spread`, `xguru audition status` | Countdown timer runs locally on publish/mark-posted; manual 2h view entry |
| **Ch 4 + Tbl 5** | 4-Line Intro formula (Line 1 number fact, Line 2 two-word role, Line 3 what you're doing + **splinter**, Line 4 specific who-to-meet); **Hard 10:00 timer**; 15 versions/mo shop-window refresh; **2-Second Profile Match** (face > bg, reader-benefit bio, pinned 4 lines, top-5 feed match) | **4-Line Intro Studio** (Studio) with slot validators + Splinter Detector + hard `10:00` countdown lock + run comparison log; **2-Second Profile Match Scanner** (Vault) | `xguru intro create`, `xguru intro history`, `xguru profile audit` | Paste bio, pinned post, and upload avatar for local check |
| **Ch 5** | 50/50 small-account split; `"Let's connect"` posts; **4-Step Order** (`Find intro thread -> Read -> Follow first -> 1 specific question`, e.g. `"What are you building?"`); **`<80 replies/day`** anti-shadowban cap + anti-burst reading pace; **5 Standalone Reply Scaffolds** (`Number`, `Exception`, `Question`, `Context Joke`, `1-Line Story`); ban `"great post, bro"` | **Stranger-Room 4-Step Flow** (Radar & Rooms); **80/Day Reply Cap & Pace HUD** (Today + Mac menu bar, amber at 65, hard friction at 80, min dwell pace); **5-Scaffold Quick-Picker & Anti-Slop Reply Linter**; `"Let's Connect"` launcher | `xguru reply log`, `xguru reply cap`, `xguru reply lint`, `xguru-reply-radar` | Manual increment / paste-reply logging + `x.com` deep link |
| **Ch 6** | Opinions (`757` median) vs. Lived life (`1.15M` baby list); **Life Interview** exact anti-sycophancy prompt + **all 10 starter questions**; **Strict 3-Topic Pillar Lock** (never 1, never 9; fallback: `Money / Love / Can't Stop Arguing`) | **Text Life-Interviewer** (Vault, supports rough/bilingual brain-dumps) -> **Personal Story Bank**; **3-Topic Pillar Lock** (exactly 3 slots) + composer Off-Pillar Opinion Alert | `xguru interview`, `xguru stories add/list`, `xguru topics set`, `xguru-life-interviewer` | 100% local & offline |
| **Ch 7 + Tbl 6** | **Turn the Chair Around** (`your` main-character framing, 6 reference pairs); **Reach vs. Conversion Dual Engine** (`1M views -> 65 follows` vs. `74K intro -> 445 follows`, ~92x conversion gap; exception: intros & milestones stay about you) | **"Turn the Chair Around" Rewriter** (Studio) flagging `"I/My"` openers on non-intro/milestone posts; **Reach vs. Conversion Funnel Panel** (Lab) | `xguru rewrite chair`, `xguru-argument-angle` | 100% local & offline |
| **Ch 8** | Mobile `"Show more"` fold (`Line 1 = whole post`); **All 8 Hook Archetypes** + exact fill-in-the-blank frames; **5-Line Drafting Workflow** (`#1–2 clichés`, `#3 too clever`, `#4–5 real voice`); **3 Hook Tests** (Stranger stop, Dishwasher+child clarity, Line-2 payoff integrity vs. `-61.8` Not Interested); **Unimpressed Person in Your House** milestone reframe | **Forced 5-Line Hook Lab** (Studio) + 8-Archetype Frame Drawer + iOS/Android fold preview + Dishwasher Readability & Promise/Payoff checks + Milestone-to-Human-Reaction prompt | `xguru hooks lab`, `xguru hooks attack`, `xguru-hook-lab` | 100% local & offline |
| **Ch 9** | **Build for Thursday** (bookmarks > likes: `8,246 vs 6,542`); **All 10 List Rules** (start from mess, 1 concrete weekly action/item, price/number/size, spicy item every 3–4, half-sentence why, deliberate omission, single long post no `1/17` thread, effortless specific closing question, zero hashtags, natural voice); **Bilingual / Keep-the-Human Cleaner** (adapted from voice-note trick for non-native English) | **Bookmarkable List Editor** (Studio): single long-post mode, auto-strip `#hashtags`, per-item action/number/why badges, **Spice Cadence Meter**, **Deliberate Omission Scratchpad** (auto-seeds V2), Closing Question linter; **Bilingual -> Plain Human English Diff Cleaner** | `xguru list check`, `xguru polish human`, `xguru-human-editor` | 100% local & offline |
| **Ch 10 + Companion** | **5 Viral Format Criteria** (1-sec grasp, self-location, slightly wrong, 1-to-1 sendable, Tuesday-potato repeatable); **X visual deduplication slot warning**; **2-Week 3×10 Shape Test** (all 10 shapes) + **"Cover-the-Topics" `>=3/5` Winner Detector** + Day 46 patience anchor; **9-Step School Accountant Pipeline**; **Seed own playful first comment** (`"US is ok )"`); **2,000×2,000px iOS (>90% mobile) chart specs** (`@handle` corner watermark, humorous small-print disclaimer) | **3×10 Topic-vs-Shape Matrix** (Vault) + auto Cover-the-Topics detector -> 20-Post Series Sprint; **15-Min Story-to-Series Wizard**; **2,000×2,000px Visual Shape Canvas** (2×2 quadrant, unfair ranking, before/after, price breakdown, table) with drag pins, watermark, disclaimer & PNG export; **Seeded First-Comment Slot** | `xguru chart render`, `xguru matrix status`, `xguru series start`, `xguru-chart-builder` | 100% local & offline |
| **Ch 11** | **V2 Same-Day Rule**: `>= 5x` median views trigger -> drop daily plan -> 5-step sequence (answer first comments -> mine `"you forgot"` / `"this is wrong because"` -> publish V2 same day -> announce `"Read every comment. Added..."` -> reply-link V2 under V1) | **Breakout Detector (`>=5x`)** + **AI Comment Gap/Objection Miner** + **One-Click V2 Studio** (same-day elapsed timer + V2 openers) + **V1->V2 Traffic Bridge** reply prompt | `xguru v2 check`, `xguru v2 mine <post>`, `xguru-v2-miner` | Manual breakout trigger + paste top comments into V2 Miner |
| **Ch 12 + Tbl 7** | **1 Idea = 5 Posts Matrix** (`Change person`, `Change shape`, `Change side`, `Change size`, `Answer best comment`); **Delayed Self-Quote** (Day +4 to +7 past 48h TTL; Nov 20 baby self-quote = `802K` views & `>4x` bookmarks); anti-embarrassment guardrail | **1-to-5 Idea Multiplier** (Studio) generating 5 structured human-writable briefs; **Day +4–7 Self-Quote Resurfacer** (Today/Lab); **Disagreement Harvester** | `xguru multiply <post>`, `xguru self-quote due`, `xguru-argument-angle` | Works on any local post + pasted disagreement comment |
| **Ch 13 + Companion** | **Format vs. Topic Fatigue**: wait 7d -> **change TOPIC first** (keep shape) -> only change SHAPE if **3 consecutive new topics die** (1 variable at a time); leading metric **Follows per 1M Impressions** decay | **Format × Topic Heatmap** (Lab) + **Controlled Stall Diagnosis State Machine** (locks shape across 3 fresh topic tests) + **Follows/1M (or /1K) Decay Alert** | `xguru diagnose stall`, `xguru experiment status`, `xguru-stall-doctor` | Runs on locally logged post metrics + manual follower log |
| **Ch 14** | **Moving-Train Quote Posts** (weight `7`): all 6 criteria (`<2h` & climbing, topic with pulse, bring specific value, standalone readability, pick a side, stay for first 20 replies) + next-day self-quote with `"the thing you left out"` | **Moving-Train Radar** (Radar & Rooms, rejects >2h "stations" when synced) + **6-Point Quote Preflight Coach** + **First-20-Replies Live Counter** + **Next-Day Self-Quote Prompt** | `xguru quote coach`, `xguru radar trains`, `xguru-reply-radar` | Paste any X post URL/text + age/views to run 6-point coach & First-20 tracker |
| **Ch 15** | **"Why?" Engagement Engine**: short questions (`"Why?"`, `"What happened then?"`, `"What are you building?"`) vs. Receptionist replies (`"Thanks!"`); **`4x` Mutual-Follower Reply Weight** (`20` vs `5`); **3-Cadence Rhythm** (first 2h answer all; daily 5 standalone replies under bigger accounts in 3 topics; weekly DM 3 recurring regulars wanting nothing) | **2-Hour Reply Sprint Queue** + **Receptionist-Reply Linter** + **`4x` Mutual Priority Badge** + **Daily 5-Reply Target List** + **Audience CRM ("Names, Not Views")** tracking recurring regulars & zero-pitch weekly check-ins | `xguru crm regulars`, `xguru crm log`, `xguru reply targets` | Manual handle/regular logging + copyable reply drafts |
| **Ch 16** | **10 Single-Purpose Grok Bots** (Researcher, News Radar, Reply Radar, Hook Lab, Analytics Coach, Chart Bot, etc.); **Ironclad HITL Rule** (`"no robot posts, no robot replies"`); **All 4 Verbatim AI Prompts** (*Finding the argument*, *Finding your angle*, *Attacking your hook*, *Reading your numbers*); **~2% ("every 50th chart") numeric/fact QA warning** | **10-Robot Agent Pack** (`skills/` + embedded Pi Agent Server); **Architectural HITL Enforcement** (zero auto-post/reply endpoints + AI-slop detector); **1-Click Context-Injected Prompt Templates**; **Pre-Publish Numeric & Visual QA Gate** highlighting every number/date/label | `xguru prompt <1..4>`, `xguru qa numbers`, `skills/xguru-*/SKILL.md` | 100% local via your agent or copy-prompt |
| **Ch 17 + Tbl 8** | **Creator Studio Bar**: Active paid plan (**Premium or higher**), `500,000` verified Home Timeline impressions in 90d (excl. replies), `500` verified followers, 18+ eligible country, original posts only, 1 appeal then `42d` retry; **Qualified Impressions** (`>=50%` viewport, Home Timeline, Premium viewers, original posts only); Payout volatility (`-21%` while 2x size); Day-0 paperwork readiness; **1-sentence Bio/Product funnel**; Paid placement/off-platform capture | **Monetization Readiness Dashboard** (Lab, collapsed/secondary until 1K+ with Day-0 paperwork checklist always accessible); **Qualified-Impression Split & Volatility Disclaimer**; **Profile-to-Product Funnel Auditor**; **Off-Platform Link/UTM Log** | `xguru monetization status`, `xguru profile funnel` | Manual Creator Studio progress entry + local funnel checklist |
| **Ch 18** | **7-Item Failure Museum** (premature essays `<1.2K` when `<5K`, quitting after Attempt #1, static moving-image videos vs. `1900->2026` change-over-time videos, V3 dead horse, missing carousel slide, vanity follower-begging, meta "how to grow on X" flops); **Impression Addiction Warning & Offline Grounding Anchor** | **Anti-Pattern Pre-Publish Linter** + **Video Change-Over-Time Prompt** + **Carousel Slide Completeness Preview** + **Weekly-Batch Default Analytics** + **60-Min Sprint Close Screen** showing user's personal offline anchor | `xguru lint antipatterns`, `xguru anchor set` | 100% local & offline |
| **Ch 19 + Tbl 9** | **Exact 60-Min Daily Schedule**: `10m` read 3 topics & save 2 climbing posts, `15m` write 2 posts (5 hooks each), `5m` quote 1 climbing post, `20m` answer everyone + 5 real replies elsewhere, `5m` log followers/best post/1 strange thing, `5m` collect 3 lines for tomorrow; **Split `20 / 20 / 20`**; **3-hour scaling = MORE posts, not longer** | **Today 60-Min Sprint Cockpit** (Today): 3×20-min focused blocks, exact 6-slot timed checklist, 5-min daily log form, 3-lines-for-tomorrow scratchpad, volume-scaling allocator | `xguru today`, `xguru log daily`, `xguru tomorrow add` | 100% local & offline |
| **Ch 20** | **Complete 30-Day Zero-to-Traction Plan** (Days 1–7 *Get a face*, Days 8–14 *Make noise*, Days 15–21 *Find the shape*, Days 22–30 *Ride it*) + **Month 2 Series** + **Month 3 "Don't Start a Podcast" Anti-Distraction Guard** | **Stateful 30-Day Mission Engine** (Today): each day links directly to its exact interactive tool (Day 1/7/27 -> Intro Studio, Day 3 -> Life Interview, Day 4 -> 3×10 Story Grid, Day 14/21/29 -> Batch Retros, Day 22–25 -> Series Toolkit, Day 30 -> Transparent Real-Numbers Draft); Month 2–3 focus ratio meter | `xguru quest current`, `xguru quest complete` | 100% local & offline |
| **Ch 21** | **All 40 Post Starters** (10 *From your life*, 10 *From your work*, 10 *About them*, 10 *To start an argument*) + `"30 of 40 will do nothing"` calibration | **40-Starter Mad-Libs Launcher** (Studio) auto-suggesting matching cards from Personal Story Bank + 3 Topics + `N/40 tested` tracker | `xguru starters list/pick` | 100% local & offline |
| **Ch 22 + Tbl 10** | **All 8 Diagnostic Repair Rows** (`<200 views`, `views fine no follows`, `saved low views`, `likes no replies`, `same 10 people`, `one hit then nothing`, `drop to ~0`, `hate opening app`); **1-Variable 10-Post Experiment Rule** | **Interactive 8-Row Repair Table** (Lab) + **Active 1-Variable Experiment Lock (`0/10 posts`)** comparing before/after cohort medians | `xguru repair diagnose`, `xguru experiment start/log` | 100% local & offline |
| **Ch 23** | **Read aloud ritual** + **All 5 Pre-Post Checks** (Stranger?, Stop for Line 1?, Who sends to whom?, Only-I-know detail?, Stay & answer?); **Thresholds**: `4–5/5 -> Post`, `3/5 -> Rewrite Line 1 & Post`; **Anti-Drafts Mandate** (no drafts graveyard) | **60-Second Pre-Flight Publish Gate** (Studio) with 5 auto-pre-scored human-confirmed toggles, mandatory Line-1 rewrite on `3/5`, **24h Ship-or-Trash** on unfinished scratchpads (zero passive drafts folder) | `xguru post gate <id>` | `4–5/5` unlocks `Copy to Clipboard + Open x.com/intent` (or X API Publish when ON) |
| **Ch 24** | Premium check (`~15` views free ceiling); Post when free for 2h (no fake best-time clock); Ramp `2/day` upward; 3 topics + 1 shape; **External links in replies only** (`0` link posts `>100K`); **3-Bucket Critic Triage** (`Funny -> answer`, `Precise -> V2`, `Else -> mute`); 90-day durable asset floor (`100` stories, peers, ear) | **Auto Link-to-Reply Splitter** (strips URLs from main post -> queues Reply #1); **2-Hour Availability Picker**; **3-Bucket Critic Triage Inbox**; **90-Day Asset Runway Counter** | `xguru links split`, `xguru triage`, `xguru runway` | 100% local & offline |
| **Companion Guides** | **5-Number Account Health Check** (ordered stop-at-first-No: Status -> Reach [Free `<100` / Prem `~600` / Prem+ `>1,550`] -> Engagement -> Profile visits -> Follows) + **6 Core Funnel Ratios**; **6-Step Manual Shadowban Self-Audit** + 7 triggers + recovery rules (never click "wait out" if verification offered); **19-Step Checklist**; **Official X Rate Ceilings** | **Weekly 5-Number Health Wizard** (Lab) + **6-Step Shadowban Self-Audit Checklist** + **Plan-Adjusted Baseline Gauge** + **Official Rate-Ceiling & Account Hygiene Monitor** | `xguru health check`, `xguru shadowban audit` | Manual input wizard + local SQLite trend history |

---

## 4. Information Architecture & 5 Stage-Aware Workspaces (Operate Mode)

### Navigation Shell (Persistent Across Web & Electron)
- **Left Primary Rail (5 Workspaces, fixed desktop width, collapsible on mobile):**
  1. `Today` — 60-Min `20/20/20` Sprint, Day 1–30 Quest, 2h Audition Timer, 80/Day Reply Cap
  2. `Studio` — Composer, 4-Line Intro (10:00), 5-Line Hook Lab, List Editor, Visual Shape Canvas, V2 Studio, 1-to-5 Multiplier, 5-Check Gate
  3. `Radar & Rooms` — Moving-Train Quote Coach (`<2h`), Stranger Rooms (4-Step), 2h Reply Sprint Inbox, 3-Bucket Critic Triage, Audience CRM
  4. `Vault` — Text Life Interviewer, Personal Story Bank, 3-Topic Pillar Lock, 2-Second Profile Scanner, 3×10 Topic-vs-Shape Matrix
  5. `Lab` — Batch-of-30 Containers, Format × Topic Heatmap, Stall Diagnosis, 8-Row Repair + 10-Post Experiment, 5-Number Health & Shadowban Audit, Resurrection Queue, Creator Studio Bar
- **Top Status Strip (High-Utility, Restrained):**
  - Stage badge (`Pre-1K` / `1K–10K` / `10K+`) controlling progressive emphasis (e.g., Pre-1K promotes 30-Day Quest, 4-Line Intro, and Reply Cap; collapses Creator Studio monetization details until ready while keeping Day-0 paperwork visible).
  - **X API Master Toggle** (`OFF — Local Mode` | `ON — Manual Sync`) with live session call count (`0 calls today`).
  - Active **2-Hour Audition Countdown** pill (if a post is `<2h` old) + **Reply Cap Counter** (`14 / 80`).
  - `Cmd+K` Command Palette (`@ui-sdk/react` behavior primitive) for instant jump to any starter, story, or action.
- **Electron macOS Menu-Bar HUD (`apps/desktop`):**
  - Displays active `2h Audition` timer or `Replies: N/80` directly in the macOS menu bar.
  - Global hotkey (`Cmd+Shift+X`) opens a minimalist 3-line Quick-Capture bar (saves straight to `Tomorrow's 3 Lines` or `Story Bank`, never a drafts graveyard).
  - Native macOS notifications for: 20-min sprint transitions, 2h audition checkpoints, `>=5x` V2 breakouts (when synced), and "60 minutes done — offline anchor time."

### Operate-Mode Visual & Interaction Rules (Before `concept-seed` World Lock)
- **Visual Direction Status:** Per `/impeccable` (`new-work-world.md`), we deliberately hold off locking palette, typography, and `DESIGN.md` until we run `impeccable concept-seed --scope direction --mode operate` immediately prior to building `apps/web`.
- **Non-Negotiable Operate Ergonomics:**
  - Inline progressive workflows over modals wherever possible (only hard gates like the 60s 5-Check Publish Gate or Batch-30 Retro take focus).
  - Every interactive control ships complete states (`default`, `hover`, `focus`, `active`, `disabled`, `loading`, `error`), skeleton loaders, and instructive empty states tied to the user's current quest day.
  - Crisp 150–250ms state transitions only; zero decorative page-load choreography.
  - Strict 65–75ch reading measure for post editors and interview transcripts; denser tabular layouts for Batch-30 and Repair Lab tables.

---

## 5. System Architecture, Monorepo & Data Model

### Monorepo Layout (`bun` workspaces + Turborepo)
```text
x-guru/
├── PRODUCT.md
├── DESIGN_BRIEF.md
├── AGENTS.md                       # Includes @ui-sdk/react docs/skill directive
├── packages/
│   ├── core/                       # Drizzle schema, SQLite WAL client, domain engines
│   │   ├── db/                     # schema.ts, migrations/, client.ts (~/.x-guru/xguru.db)
│   │   ├── rules/                  # S/F linter, 5-check gate, Ch 3 weights, anti-patterns,
│   │   │                           # link-to-reply splitter, 8-row repair, Batch-30 math,
│   │   │                           # Stall state machine, 40 starters, 30-day quest catalog
│   │   ├── xapi/                   # X API v2 client + mandatory credit-safe defaults + Credit Ledger + Cache
│   │   ├── playbook/               # OSS-clean 27-chapter catalog + local verbatim overlay
│   │   └── ai/                     # Pure deterministic offline cleaners, V2 comment miner & 4 verbatim prompts
│   └── charts/                     # 2,000×2,000px SVG templates (quadrant, ranking, before/after,
│                                   # price breakdown, table) + @resvg/resvg-js PNG exporter
├── apps/
│   ├── server/                     # Hono API server + typed RPC + SSE timer/event bus + embedded Pi Provider/OAuth & Agent runtime (@earendil-works/pi-ai + @earendil-works/pi-agent-core)
│   ├── web/                        # Vite + React 19 + TanStack Router + TanStack Query +
│   │                               # @ui-sdk/react + @ui-sdk/core + Tailwind CSS v4
│   ├── desktop/                    # Thin Electron macOS wrapper (menu bar HUD, notifications, hotkey)
│   └── cli/                        # `xguru` Commander CLI (human + --json output)
└── skills/                         # Shippable 10-Robot SKILL.md pack loaded by embedded Pi agent
    ├── xguru-life-interviewer/
    ├── xguru-hook-lab/
    ├── xguru-human-editor/
    ├── xguru-argument-angle/
    ├── xguru-v2-miner/
    ├── xguru-reply-radar/
    ├── xguru-chart-builder/
    ├── xguru-batch-coach/
    ├── xguru-stall-doctor/
    └── xguru-stranger-auditor/
```

### Core SQLite Schema (`~/.x-guru/xguru.db`, WAL Mode + Busy Timeout, `better-sqlite3@^13.2.0`)
1. **`account_profile`** — handle, plan tier (`free`/`premium`/`premium_plus`), follower count, verified follower count, bio, avatar path, pinned post ID, offline grounding anchor, current stage (`pre_1k`/`1k_10k`/`10k_plus`), `x_api_enabled` master toggle, daily credit budget, `byok_llm_config_json` (provider/model/base_url; secret key stored in local untracked config), `availability_windows_json` (2h daily free windows).
2. **`topic_pillars`** — strictly constrained to `1..3` active pillars (`slot 1..3`, label, category `money|love|arguing|custom`, active status).
3. **`interview_sessions` & `story_bank`** — text interview Q&A turns (raw rough/bilingual + sharpened English), extracted atomic story cards (`title`, `raw_note`, `sharp_detail`, `only_i_know_fact`, `topic_pillar_id`, `used_count`).
4. **`intro_versions`** — versioned 4-line intros (`line1_number`, `line2_role`, `line3_splinter`, `line4_who`, `duration_sec`, `x_post_id`, `views`, `replies`, `bookmarks`, `follows_gained`, `is_pinned`).
5. **`posts`** — all working/published posts & derivatives:
   - `status` (`scratch_24h` [auto-expires/prompts ship-or-trash] | `spaced_queue` [only if 5-check passed] | `published` | `archived`)
   - `kind` (`original` | `quote` | `v2` | `self_quote` | `intro` | `lets_connect`)
   - `shape` (one of 10 shapes + `quadrant_chart`), `topic_pillar_id`, `hook_archetype`, `starter_id`, `parent_post_id` (for V1->V2 / 1-to-5 / self-quote lineage), `series_name`, `series_part`, `v2_bridge_reply_id`
   - `raw_draft`, `body`, `seeded_first_comment`, `split_link_reply`, `deliberate_omission`, `sendability_who`, `sendability_why`
   - `five_checks_json`, `read_aloud_confirmed`, `sf_grade` (`S`/`F`), `numeric_qa_verified`, `batch_number` (`floor((seq-1)/30)+1`)
   - `published_at`, `ttl_expires_at` (`+48h`), `audition_ends_at` (`+2h`), `x_post_id`
   - `views`, `follower_impressions`, `non_follower_impressions`, `qualified_impressions`, `profile_visits`, `copy_links`, `likes`, `replies`, `reposts`, `quotes`, `bookmarks`, `follows_attributed`, `is_resurrection_candidate`
6. **`hook_candidates`** — 5 candidate hooks per post (`slot 1..5`, `text`, `archetype`, `selected`, `red_team_notes`).
7. **`visual_assets`** — `2,000×2,000px` visual shape specs (JSON template data, watermark handle, disclaimer text, rendered PNG path, carousel slide order).
8. **`v2_comment_mines`** — clustered `"you forgot"` gaps and `"this is wrong because"` objections extracted from a breakout (`>=5x`) post's replies, linked to V2 draft.
9. **`reply_log` & `audience_crm`** — daily reply counter + timestamps (enforcing `<80/day` and anti-burst pace), target account/post, scaffold used (`number|exception|question|joke|story`), mutual flag (`4x` weight), critic triage bucket (`funny|precise|mute`), and recurring regulars CRM (`handle`, `interactions_count`, `last_zero_pitch_dm_at`, `building_what_notes`).
10. **`daily_sprints` & `quest_progress`** — Day 1–30 completion state, 60-min `20/20/20` block logs, daily 5-min snapshot (`followers`, `best_post_id`, `one_strange_thing`), `tomorrow_three_lines`.
11. **`experiments`, `health_audits` & `off_platform_conversions`** — Active 1-Variable 10-Post Experiment (`repair_row_key`, `hypothesis`, `locked_shape`, `topic_tests_json`, `posts_counted 0..10`, `before_median`, `after_median`); Weekly 5-Number Health Check (ordered stop-at-first-No columns), 6-Step Shadowban Audit state, Creator Studio Day-0 paperwork + 42-day retry date + payout log; Off-Platform UTM/Conversion Log (`source_post_id`, `destination_url`, `clicks`, `signups`, `notes`).
12. **`x_api_ledger`** — Every X API call logged (`endpoint`, `estimated_units`, `cache_hit`, `triggered_by` [`manual_ui|cli|agent`], `timestamp`) so credit usage is 100% transparent and bounded.

### HITL Execution Boundary (Spaced Queue, Link Split & Seeded First Comment)
- **Zero unattended replies to other users & zero AI-authored auto-posts.**
- **Main Post + Reply #1 (Split Link or Seeded First Comment):** Human authors and explicitly confirms BOTH at the 60-second 5-Check Publish Gate.
- **Opt-In `spaced_queue`:** Only accepts human-written posts that passed the 5-Check Gate (`gate_passed: true`) to prevent `100% -> 63% -> 44% -> 25%` self-competition decay. When X API is `OFF`, triggers a local macOS/in-app reminder with 1-click Copy + `x.com/intent`; when X API is `ON`, publishes only with explicit opt-in human confirmation.

### Canonical `xguru` CLI & Embedded Pi Agent Tool Contract
- **Read / Audit / Status:** `xguru status`, `xguru today`, `xguru audit sf`, `xguru profile audit`, `xguru profile funnel`, `xguru health check`, `xguru shadowban audit`, `xguru monetization status`, `xguru batch status`, `xguru batch retro`, `xguru matrix status`, `xguru diagnose stall`, `xguru audition status`, `xguru runway`, `xguru crm regulars`, `xguru reply targets`
- **Create / Refine (Human-in-the-Loop):** `xguru interview`, `xguru stories add/list`, `xguru topics set`, `xguru intro create/history`, `xguru starters list/pick`, `xguru hooks lab/attack`, `xguru rewrite chair`, `xguru polish human`, `xguru list check`, `xguru links split`, `xguru quote coach`, `xguru radar trains`, `xguru v2 check/mine`, `xguru multiply`, `xguru self-quote due`, `xguru queue resurrect`, `xguru series start`, `xguru chart render`, `xguru prompt <1..4>`, `xguru qa numbers`, `xguru lint <file>`
- **Guardrails / Tracking / Sync:** `xguru post gate`, `xguru schedule spread`, `xguru reply log/cap/lint`, `xguru triage`, `xguru crm log`, `xguru quest current/complete`, `xguru log daily`, `xguru tomorrow add`, `xguru anchor set`, `xguru repair diagnose`, `xguru experiment start/status/log`, `xguru sync --dry-run` (previews exact API call count; blocked unless X API Master Toggle is ON)
- **Strict Omission:** Zero CLI or embedded Agent tools exist for unattended auto-posting or auto-replying; `publish` requires a `gate_passed: true` token + explicit human confirmation.

---

## 6. Realistic Ranges, Material States & Edge Cases

- **Data ranges:** `0` to `2,000+` posts (`0` to `70+` Batch-30 cohorts); `1` to `3` topics; `0` to `300+` Story Bank cards; `0` to `80` daily replies; `1` to `4` carousel slides; `2,000×2,000px` PNG exports.
- **Critical states to design thoroughly:**
  - **First-run Day-Zero Calibration:** Handles both X API import (~2 calls previewed) and 100% manual paste/skip without feeling degraded.
  - **X API OFF Mode:** Never shows broken red "Disconnected" errors; renders calm `"Local Mode — X API Off"` badge with 1-click Copy / `x.com/intent` / Manual Log affordances.
  - **Breakout (`>=5x` median) Interrupt State:** Banner clearly elevates V2 Same-Day protocol across Today & Studio without hijacking unsaved edits.
  - **Reply Cap Warning (`65/80`) & Friction Lock (`80/80`):** Clear visual brake explaining X's anti-shadowban line (no silent failure).
  - **24-Hour Scratchpad Expiry:** Calm "Ship or Trash" prompt preventing drafts accumulation, never silently deleting text.
  - **Multi-Process SQLite Lock:** WAL mode + `busy_timeout = 5000ms` + Hono SSE refresh so edits made by the embedded Pi agent or `xguru` CLI appear live in the open Electron/Web window within <500ms.

---

## 7. Open Implementation Gates (Next Steps After Approval)

1. **Supersonic Project Setup:** Confirm proposed roles, stages, and initial milestones below before calling `create_project` and pinning `.supersonic/config.json`.
2. **Visual World Lock (`/impeccable new-work`):** Before coding `apps/web`, run `impeccable concept-seed --scope direction --mode operate` to establish `DESIGN.md` and `.impeccable/design.json` for X-Guru's Operate-mode interface.
3. **UI SDK Setup:** During scaffold, install `@ui-sdk/react` and `@ui-sdk/core` (halting if a release-age policy blocks install), add the `AGENTS.md` directive, and install the `vercel-labs/ui` `ui-sdk` skill.
