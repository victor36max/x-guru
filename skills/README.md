# X-Guru Agent Skills (The 10 Robots)

This directory holds the shippable `SKILL.md` playbooks for X-Guru's 10 single-purpose agent robots (Ch 16):

| # | Skill | Playbook Focus |
|---|---|---|
| 1 | `xguru-life-interviewer` | Ch 6 text-based anti-sycophancy Life Interviewer, Personal Story Bank, Strict 3-Topic Pillar Lock (text/bilingual only) |
| 2 | `xguru-hook-lab` | Ch 8 5-Line Hook Lab, 8 Archetypes, Dishwasher Clarity, Line-2 Payoff vs `-61.8`, Ch 16 Prompt #3 ("Attacking your hook") |
| 3 | `xguru-human-editor` | Ch 9 Bilingual/Rough-Note -> Plain Human English diff cleaner, 10 Bookmarkable List rules, Spice Cadence (text/bilingual only) |
| 4 | `xguru-argument-angle` | Ch 16 Prompts #1 & #2, Ch 7 Turn the Chair Around, Ch 12 1-to-5 Idea Multiplier, Day +4..+7 Delayed Self-Quote |
| 5 | `xguru-v2-miner` | Ch 11 `>=5x` breakout same-day V2 protocol, `"you forgot"` / `"this is wrong"` comment mining, V1->V2 bridge |
| 6 | `xguru-reply-radar` | Ch 5 Stranger Rooms & `<80/day` reply cap, Ch 14 `<2h` Moving-Train Quote Coach, Ch 15 `4x` Mutuals & Audience CRM, Ch 24 Critic Triage |
| 7 | `xguru-chart-builder` | Ch 10 `2,000×2,000px` Visual Shape Engine (`@x-guru/charts`), watermarks, disclaimers, Ch 18 carousel QA, Ch 16 Numeric QA |
| 8 | `xguru-batch-coach` | Ch 2 Batch-of-30 containers & binomial curve, Ch 7 Dual Engine, Ch 16 Prompt #4, Second-Chance Resurrection Queue, Ch 17 Creator Studio |
| 9 | `xguru-stall-doctor` | Ch 13 Format vs Topic Fatigue (7d wait + 3-topic gate), Follows/1M decay, Ch 22 8-Row Repair Table & 10-Post Experiment, 5-Number Health & Shadowban Audit |
| 10 | `xguru-stranger-auditor` | Ch 1 S/F audit, Ch 4 4-Line Intro & 2-Second Profile Match, Ch 18 Failure Museum, Ch 24 Link-to-Reply Splitter, Ch 23 5-Check Publish Gate |

All skills operate strictly human-in-the-loop (*"No robot posts for me, and no robot replies for me."*) against the local SQLite WAL database (`~/.x-guru/xguru.db`, overridable via `XGURU_DATA_DIR`) via the **embedded Pi Agent Harness** (`apps/server`, 34 typed `xguru_*` tools including 4 read-only live X API tools and 3 Playbook Chapter tools) and `xguru` CLI. Live X API sync is credit-safe and read-only by default, while deterministic linters and charts continue working offline.
