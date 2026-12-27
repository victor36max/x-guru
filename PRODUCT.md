# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

- **Monorepo & Tooling:** `bun` workspaces (`packages/*`, `apps/*`, `trustedDependencies` for Electron) + Turborepo (`packages/core`, `packages/charts`, `apps/server`, `apps/web`, `apps/desktop`, `apps/cli`, `skills/`), TypeScript, `tsup`.
- **Web App (`apps/web`):** Vite + React 19 + TanStack Router (type-safe file-based routing) + TanStack Query + `@ui-sdk/react` & `@ui-sdk/core` (`0.1.0-beta.26`, pinned exact beta, `vercel-labs/ui`) + Tailwind CSS v4.
  - Setup constraint: install `@ui-sdk/react` and `@ui-sdk/core` (stop and ask if a release-age policy blocks install); add `AGENTS.md` note referencing the `ui-sdk` skill, `node_modules/@ui-sdk/react/docs/llms.txt`, `node_modules/@ui-sdk/react/docs/core.md`, and `rendering.md`; install `vercel-labs/ui` `ui-sdk` skill.
- **API & Embedded Pi Agent Server (`apps/server`):** Hono `^4` (TypeScript) with typed RPC, SSE live timer/event stream, embedded Pi Provider/OAuth runtime (`@earendil-works/pi-ai@1.12.0` + `proper-lockfile` for OAuth subscriptions, API keys, custom JSONC `models.json` endpoints across all 5 compatible wire APIs, and explicit opt-in `~/.pi/agent` import), and embedded Pi Agent Loop (`@earendil-works/pi-agent-core@1.12.0` + `@earendil-works/pi-schema@1.12.0` with 34 typed `xguru_*` tools: 27 domain + 4 live read-only X API + 3 Playbook Chapter tools), sharing `packages/core` and `packages/charts`.
- **Desktop Wrapper (`apps/desktop`):** Thin Electron 45 macOS wrapper around `apps/web` + `apps/server` providing a menu-bar 2-hour Audition Timer, 80/day reply cap HUD, native macOS notifications, and a global quick-capture hotkey.
- **Database (`packages/core`):** Drizzle ORM + SQLite in WAL mode (`better-sqlite3@^13.2.0` N-API prebuilds — works natively across Node 26, Bun, and Electron 45 without ABI rebuilds), stored locally at `~/.x-guru/xguru.db` (configurable via `XGURU_DATA_DIR`, portable to Postgres/Turso if hosted online later).
- **Quality, CI & CD:** Strictest type-aware `oxlint` (`oxlint` + `oxlint-tsgolint`, `--type-aware --deny-warnings`), `oxfmt`, Vitest + `@vitest/coverage-v8` enforcing `> 80%` coverage across lines/statements/functions/branches, Playwright E2E, GitHub Actions CI (`oven-sh/setup-bun@v2`), and GitHub Release CD (macOS `.dmg`/`.zip` + Web/Server, CLI, and Skills tarballs).
- **Visual Shape Engine (`packages/charts`):** Interactive SVG canvas in GUI + `@resvg/resvg-js` PNG renderer so deterministic `2,000×2,000px` mobile-legible visual cards render identically from Web, Desktop, CLI, and Embedded Agent tools.
- **Agent & Terminal Layer:** Embedded Pi Agent Harness (`apps/server`), `xguru` CLI (`apps/cli`, Commander), and shippable `skills/` (`SKILL.md` playbooks for all 10 Robots) reading and writing the same SQLite database.

## Users

- **Primary user:** Solo builders, engineers, and non-native English creators starting from a small or dormant X account (starting with `@victor36max_`, 67 followers, `PremiumPlus` active, building `gosupersonic.sh`) who want a disciplined daily operating system to write stronger X posts and compound a real audience without sounding like AI slop or burning out.
- **Secondary audience (future optionality):** Open-source self-hosters and technical creators using AI coding agents (Claude Code, Antigravity, Codex, Supersonic) who want local-first X growth tooling with zero mandatory SaaS lock-in.

## Product Purpose

X-Guru turns every proven technique from Max Levoshin's 25-chapter X growth playbook (*"How to grow on X when nobody knows you exist"*, 100 -> 136K followers in 9 weeks) and its companion guides into an opinionated, executable daily cockpit—enforcing stranger-first writing, power-law volume discipline, repeatable format discovery, rapid V2 iteration, human relationship-building, and calm batch-level diagnosis.

Success means:
1. The creator runs a repeatable 60-minute daily loop (`20/20/20`) and completes the 30-day zero-to-traction roadmap without staring at a blank page or accumulating dead drafts.
2. Original posts consistently pass the Stranger lens, earn saves/shares (moving Bookmark/Like off 0%), clear the `<50K` 2-hour / 200-view audition door, and converge on a repeatable winning shape.
3. Live X API sync is mandatory & enabled by default (credit-safe, SQLite-cached, zero background polling, strictly read-only HITL) for instant stage-focused onboarding, while deterministic linters/charts keep working offline, and AI agents act strictly as researchers, interviewers, hook attackers, and analysts—never writing final posts or auto-replying on the user's behalf.

## Positioning

Unlike generic X schedulers, AI ghostwriters, or vanity-metric dashboards that encourage robotic content, passive drafts graveyards, and compulsive single-post refresh loops, X-Guru is a **local-first, agent-native operating system with behavioral guardrails built directly into the workflow**:
- **Zero-slop human authorship by architecture:** AI runs as 10 specialized single-purpose "Robots" over the embedded **"Ask Agent"** Pi harness (`@earendil-works/pi-ai` + `@earendil-works/pi-agent-core`, supporting existing OAuth subscriptions like SuperGrok / X Premium, Claude Pro/Max, ChatGPT Plus/Pro, GitHub Copilot, OpenRouter, Kimi, Meta, Radius, API keys, and local/custom endpoints like Ollama/LM Studio) alongside `xguru` CLI and `SKILL.md`—with zero autonomous posting or replying.
- **Non-native English clarity without homogenization:** Text-based life interviews and rough/bilingual brain-dumps sharpen into plain, concrete, blunt human English with deterministic word-level diffs and **"Ask Agent"** refinement instead of corporate AI prose.
- **Mandatory Credit-Safe X API & Stage-Focused Onboarding:** X API defaults to `ON` (`xApiEnabled: true`, strictly read-only, zero background polling, pre-fetch call estimation, daily credit budget cap, and aggressive SQLite caching) so first-run sync computes live stats and exact growth stage (`stage_0_foundation` 0–99, `stage_1_signal` 100–999, `stage_2_winners` 1,000–9,999, `stage_3_scale` 10,000+) and shows only what matters for the creator's current stage.

## Operating Context

- **Daily routine:** Three 20-minute blocks (morning, lunch, evening) around a builder's workday, staying present for 2 hours after original posts to engage early replies.
- **Environments:** macOS desktop app (menu-bar HUD + full studio window), browser web app (desktop-first + mobile-responsive quick capture & 2-hour reply view), embedded Pi Agent Server (`apps/server`), terminal (`xguru` CLI), and shippable `skills/` playbooks.
- **Data hygiene:** All personal data, life-interview transcripts, Story Bank entries, analytics snapshots, and BYO X API v2 credentials live in a gitignored local directory (`~/.x-guru/`), keeping the repository clean for open-source publication.

## Capabilities and Constraints

### Confirmed Capabilities
- **5 Stage-Aware Workspaces (Pre-1K -> 1K–10K -> 10K+):**
  1. **Today:** 60-minute `20/20/20` sprint tracker, interactive Day 1–30 mission engine + Month 2–3 anti-distraction guard, live 2-hour Audition Timer, 80/day anti-shadowban reply cap + velocity pacer, offline grounding anchor reminder.
  2. **Studio:** 4-Line Intro Studio (10:00 lock timer + version history), 5-Line Hook Lab + 8 Archetypes + 40 Post Starters, Bookmarkable List Editor (10 rules + spice cadence + deliberate omission), Bilingual/Rough-Note -> Plain Human English cleaner (word-level diff), 15-minute Story-to-Series pipeline, `2,000×2,000px` Visual Shape Studio (2×2 quadrant, unfair ranking, before/after, price breakdown, table + `@handle` watermark + disclaimer + carousel QA), 60-second 5-Check Publish Gate (auto link-to-reply split, anti-pattern & numeric QA linter, seeded first comment), V2 Same-Day Studio (`>=5x` breakout + comment mining + V1->V2 bridge), and 1-to-5 Idea Multiplier.
  3. **Radar & Rooms:** `<2h` Moving-Train Quote Coach + First-20-Replies tracker, Stranger-Room 4-Step Flow (`Read -> Follow -> 1 Question`) + 5 standalone reply scaffolds + Receptionist-Reply Linter, `4x` Mutual-Follower Priority badge, 3-Bucket Critic Triage (`Funny / Precise->V2 / Mute`), Daily 5-Reply Target List, and Weekly 3-Regulars Audience CRM.
  4. **Vault:** Text-based Life Interviewer (exact anti-sycophancy prompt + 10 starter questions, supports bilingual/rough brain-dumps), Personal Story Bank, Strict 3-Topic Pillar Lock (`Money / Love / Can't Stop Arguing`), 2-Second Profile Match Scanner, and 3×10 Topic-vs-Shape Discovery Matrix with "Cover-the-Topics" `>=3/5` winner detector.
  5. **Lab:** Batch-of-30 Containers + Binomial Hit-Probability Curve, Format × Topic Heatmap + Controlled Stall Diagnosis (1-variable / 3-topic gate + Follows-per-1M-Impressions decay), Ch 22 8-Row Repair Table + 10-Post Single-Variable Experiment Tracker, 5-Number Account Health Check & 6-Step Shadowban Self-Audit, Creator Studio Readiness Bar (`500` verified followers + `500K` verified Home Timeline impressions in 90d excl. replies) + Qualified-Impression Volatility tracker, and Second-Chance Resurrection Queue (48h TTL expiry -> retry queue).
- **Sync-First Stage-Focused Onboarding:** Guided 2-step first-run flow: (1) Mandatory X API Bearer Token + `@handle` sync (fetches live profile + recent posts, calculates S/F ratio, rolling median views, and exact stage tier `stage_0_foundation` / `stage_1_signal` / `stage_2_winners` / `stage_3_scale`), and (2) Recommended AI Provider connection via OAuth subscription, API key, custom `models.json` endpoint, or explicit Pi import.
- **Credit-Safe Read-Only X API:** Enabled by default (`xApiEnabled: true`) with zero background polling, pre-fetch call estimation, SQLite cache, daily credit budget cap, and structured `x_api_credentials_missing` setup guidance when unconfigured; deterministic linters, charts, copy-to-X, `x.com/intent` deep links, manual logging, and CSV/X-archive import continue working offline.

### Hard Constraints & Anti-Goals
- **No voice capture or audio transcription** (user is non-native English; text + bilingual brain-dump replaces voice notes).
- **Zero AI-written auto-posts, zero auto-replies, zero auto-DMs** (human authors and approves every word).
- **Opt-in spacing queue ONLY for human-written posts that passed the 5-Check Gate** (protecting against `100% -> 63% -> 44% -> 25%` author self-competition decay while discouraging unattended publishing).
- **Zero passive "Drafts graveyard"** (unfinished posts carry a 24-hour Ship-or-Trash nudge; 3/5 on pre-flight triggers Line-1 rewrite & ship).
- **Zero fake "best time to post" heatmaps** (scheduling is strictly anchored to user's 2-hour reply availability windows).
- **No single-post red/green vanity grading** (default analytics grade batches of 30 and weekly cohorts to prevent impression addiction).
- **App-only scope** (Operate mode; no public marketing landing page in current scope).

### Explicitly Undecided Facts
- Final public product name if open-sourced (`X-Guru` is the working name).
- Whether/when to add hosted multi-user auth and Postgres/Turso cloud deployment (architecture preserves clean portability; out of scope for v1).
- Visual world and token system (`DESIGN.md` will be established via `/impeccable` `new-work` / `concept-seed` immediately prior to UI implementation).

## Brand Commitments

- **Working Name:** X-Guru (`xguru` CLI / embedded Pi Agent Server).
- **Voice:** Direct, concrete, calm, anti-hype, anti-slop. Uses plain English and exact numbers instead of marketing jargon or gamified streaks.

## Evidence on Hand

- **Source Playbook:** Full 25-chapter X Article by Max Levoshin (`@MaximLevoshin`, Post ID `2134111191274328459`, Dec 19, 2026), all 10 embedded data tables/charts transcribed verbatim, and 6 companion guides from `levoshin.com/en/` (stored in conversation scratch analysis; architecture spec in `DESIGN_BRIEF.md`).
- **Baseline Creator Audit (`@victor36max_`, Dec 26, 2026):** 67 followers, 137 following, `PremiumPlus` active, 12 lifetime original posts (median 95.5 views, max 268, 0 bookmarks, 6 S / 4 F), top replies at 7,933 and 1,943 views under high-velocity threads. Kept strictly as local runtime test data — never committed as hardcoded repo content.
- **Absences not to fabricate:** Do not invent user testimonials, pricing tiers, SaaS benchmarks, or unverified X algorithm weights beyond the Dec 18, 2026 published figures.

## Product Principles

1. **Stranger First, Always:** Every writing surface defaults to cold-reader clarity ("phone in one hand, sandwich in the other") and exposes Insider (`F`) phrasing immediately.
2. **Human Voice Over AI Polish:** AI researches, interviews, attacks hooks, mines comments, and diagnoses numbers—humans own 100% of published words and relationships.
3. **Batches Over Single Posts:** Normalize the ~70% quiet-post rate; celebrate outliers, rapid V2 iteration, and controlled 1-variable 10-post experiments.
4. **Local-First & Credit-Safe:** Zero surprise X API spend and zero mandatory LLM API bills; every feature must remain first-class with X API toggled OFF.
5. **Operate With Calm Precision:** The tool serves a 60-minute daily habit and actively pushes the creator back to offline life once the sprint is complete.

## Accessibility & Inclusion

- Keyboard-first desktop operation (command palette, fast triage shortcuts, focus management via `@ui-sdk/react` behaviors) and WCAG AA contrast across all Operate surfaces and `2,000×2,000px` exported charts.
- First-class support for non-native English creators via bilingual/rough brain-dump drafting without homogenizing personal voice.
