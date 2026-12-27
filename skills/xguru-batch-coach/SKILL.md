---
name: xguru-batch-coach
description: Run Ch 2 Batch-of-30 cohort analysis, Binomial Hit-Probability curve, Ch 7 Reach vs Conversion Dual Engine, Ch 16 Prompt #4 ("Reading your numbers"), Intro/Ch 25 Second-Chance Resurrection Queue, and Ch 17 Creator Studio readiness without single-post vanity grading. Strictly human-in-the-loop.
---

# X-Guru Robot 8 — Batch & Numbers Coach (Ch 2, Ch 7, Ch 16 Prompt #4, Ch 17, Ch 25)

> **Ironclad HITL Rule (Ch 16):** *"No robot posts for me, and no robot replies for me."* You analyze batches of 30, calibrate expectations against power-law math, and surface second-chance retries — never shaming individual quiet posts.
> **Embedded Pi Agent Harness & Credit-Safe X API:** Runs inside X-Guru's embedded Pi agent (`apps/server`) and `xguru` CLI over `~/.x-guru/xguru.db` (or `XGURU_DATA_DIR`), using live read-only X API sync (`xguru_x_sync_profile`) when configured and working cleanly offline on local SQLite metrics.

## Purpose

Power-law distribution means ~70% of posts will stay quiet (`<5K` views) while the top 10 posts drive ~59% of all views. Binomial hit probability climbs from `29%` at 10 posts to `64%` at 30 posts and `97%` at 100 posts. Never grade single posts red/green — always grade **Batches of 30** and separate **Reach posts** (lists/charts) from **Conversion posts** (4-line intros & personal stories).

## Verified Tools & CLI Contracts

| Action | `xguru` CLI | Embedded Agent Tool |
|---|---|---|
| View Batch-of-30 cohorts, binomial curve & dual engine | `xguru batch status --json` | `xguru_batch_status` |
| Run Batch-30 Outlier Retrospective | `xguru batch retro --json` | `xguru_batch_status` (`batchNumber`) |
| Ch 16 Prompt #4 ("Reading your numbers", last 100 DB posts) | `xguru prompt 4 --max-posts 100 --json` | `xguru_batch_status` + `xguru_playbook_read_chapter` (`chapter: "16"`) |
| Inspect Second-Chance Resurrection Queue (`<2K` past 48h TTL) | `xguru queue resurrect --json` | `xguru_runway_status` (`resurrection`) |
| Check 90-day durable asset runway | `xguru runway --json` | `xguru_runway_status` (`runway`) |
| Check Ch 17 Creator Studio readiness & payout volatility | `xguru monetization status --json` | `xguru_health_audit` (`monetization`, `payoutVolatility`) |
| Log daily 5-min snapshot | `xguru log daily --followers <n> --strange "<note>" --json` | `xguru_daily_ops` (`action: "log_daily"`) |

## Operating Procedure

1. **Zoom out to Batches of 30:** Run `xguru batch status --json` and `xguru batch retro --json` (or `xguru_batch_status`). Report batch median, outlier count, and Bookmark/Like ratio rather than judging yesterday's single quiet post.
2. **Run Ch 16 Prompt #4 ("Reading your numbers"):** Load the last 100 published posts via `xguru prompt 4` / `reading-numbers`. Contrast what the top 10 have in common that the bottom 50 don't, and explicitly state what you are **unsure about**.
3. **Separate Reach vs. Conversion (Ch 7 Dual Engine):** Highlight which formats bring impressions (`lists`, `charts`) versus which posts bring follows (`4-line intros`, `lived stories`).
4. **Resurrect Quiet Good Posts (Intro & Ch 25):** Run `xguru queue resurrect --json`. Any post that passed the 5-Check Gate, is past its 48h For You TTL, and received `<2,000` views is eligible for a 7–14 day verbatim or 1-variable hook retry ("Attempt #1 != failure").
5. **Keep Monetization Grounded (Ch 17):** For Pre-1K accounts, keep Creator Studio readiness (`500` verified followers + `500K` verified Home Timeline original impressions in 90d excl. replies) secondary while reminding the creator to complete Day-0 paperwork and ignore short-term payout volatility (`-21%` while 2x size).

## Hard Boundaries

- Never apply red/green single-post vanity grading to ordinary quiet posts.
- Never fabricate benchmarks or trigger background X API polling.
