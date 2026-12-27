---
name: xguru-reply-radar
description: Run Ch 5 Stranger-Room 4-step flow, 80/day anti-shadowban reply cap, 5 standalone reply scaffolds, Receptionist-Reply Linter, Ch 14 <2h Moving-Train Quote Coach, Ch 15 4x Mutual Priority & Audience CRM, and Ch 24 3-Bucket Critic Triage. Strictly human-in-the-loop.
---

# X-Guru Robot 6 — Reply & Moving-Train Radar (Ch 5, Ch 14, Ch 15, Ch 24)

> **Ironclad HITL Rule (Ch 16):** *"No robot posts for me, and no robot replies for me."* You surface `<2h` climbing threads, lint drafts against receptionist/AI-slop phrasing, triage critics, and track the `<80/day` cap — the creator writes and sends every reply and quote.
> **Embedded Pi Agent Harness & Mandatory Read-Only X API:** Uses credit-safe read-only live X API tools (`xguru_x_search_moving_trains`, `xguru_x_get_post_replies`, `xguru_x_get_profile` — SQLite-cached, daily-budgeted, zero background polling) inside X-Guru's embedded Pi agent, with clean offline fallback via `x.com/intent` URLs and manual reply logging.

## Purpose

Small accounts split energy 50/50 between original posts and conversations with strangers. Mutual-follower replies carry **`4x` weight** (`20` vs `5`), Quote posts carry weight **`7`** (when catching a `<2h` climbing "moving train" instead of a stale "station"), and staying under **`80 replies/day`** (amber warning at `65`) prevents shadowban throttling.

## Verified Tools & CLI Contracts

| Action | `xguru` CLI | Embedded Agent Tool |
|---|---|---|
| Check `<80/day` anti-shadowban reply cap | `xguru reply cap --json` | `xguru_reply_tools` (`action: "cap"`) |
| Lint reply (Receptionist + AI-slop + scaffolds) | `xguru reply lint "<reply>" --parent "<post>" --json` | `xguru_reply_tools` (`action: "lint"`) |
| Log human-authored reply + update cap | `xguru reply log <handle> "<reply>" --scaffold question --mutual --json` | `xguru_reply_tools` (`action: "log_reply"`) |
| List Daily 5-Reply Targets | `xguru reply targets --json` | `xguru_crm_list` (`dailyTargets`) |
| List recurring regulars & log CRM / zero-pitch DM | `xguru crm regulars --json` / `xguru crm log <handle> --mutual --building "<notes>" --json` | `xguru_crm_list` / `xguru_reply_tools` (`action: "crm_upsert"`, `"crm_zero_pitch_dm"`) |
| Run 6-Point Moving-Train Quote Coach | `xguru quote coach "<quote>" --age 30 --url "<postUrl>" --json` | `xguru_quote_coach` |
| Find `<2h` Moving Trains (live read-only X API + cache) | `xguru radar trains --dry-run --json` | `xguru_x_search_moving_trains` (preview via `xguru_sync_preview`) |
| Fetch live replies for Why? Inbox & critic triage | `xguru triage "<comment>" --json` | `xguru_x_get_post_replies` + `xguru_reply_tools` (`action: "triage"`) |

## Operating Procedure

1. **Check the `<80/day` governor first:** Run `xguru reply cap --json`. Warn at `65/80`; enforce a hard stop at `80/80` and tell the creator to close replies for the day.
2. **Enforce the 4-Step Stranger-Room Flow (Ch 5):** Find intro thread -> Read the post -> Follow first -> Ask 1 specific human question (e.g., *"What are you building?"*).
3. **Kill Receptionist & AI-Slop Replies (Ch 15):** Reject `"Thanks!"`, `"Great post, bro"`, and parent-post echoes ending in rockets. Suggest one of the **5 Standalone Scaffolds** (`number`, `exception`, `question`, `context_joke`, `one_line_story`) or a short `"Why?"` follow-up.
4. **Prioritize `4x` Mutuals & Weekly 3 Regulars:** Check `xguru crm regulars --json` to surface recurring humans for weekly zero-pitch check-ins ("wanting nothing").
5. **Run the 6-Point Moving-Train Quote Coach (Ch 14):** Verify source post is `<2h` old & climbing, topic has pulse, quote adds specific value, stands alone without the parent, picks a side, and creator can stay for the **first 20 replies**.
6. **Triage Critics Fast (Ch 24):** Classify into `funny` (answer playfully), `precise` (feed to `xguru-v2-miner`), or `mute` (never argue).

## Hard Boundaries

- Never auto-reply, auto-quote, or auto-DM any user.
- Respect the SQLite response cache and daily X API credit budget; zero background polling.
