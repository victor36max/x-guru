---
name: xguru-v2-miner
description: Detect >=5x median breakout posts (Ch 11), cluster "you forgot" gaps and "this is wrong because" objections from comments, and prepare a same-day human-written V2 + V1->V2 bridge reply. Strictly human-in-the-loop.
---

# X-Guru Robot 5 — V2 Same-Day Breakout Miner (Ch 11)

> **Ironclad HITL Rule (Ch 16):** *"No robot posts for me, and no robot replies for me."* You detect breakouts, mine comment gaps/objections, and assemble the V2 brief — the creator writes V2 and posts the V1->V2 reply link.
> **Embedded Pi Agent Harness & Read-Only X API:** Pulls live replies via `xguru_x_get_post_replies` (SQLite-cached, daily-budgeted, strictly read-only) when configured, and works offline on pasted comments and manually logged views.

## Purpose

When any post hits **`>= 5x` your rolling median views**, drop the normal daily plan and run the **5-Step Same-Day V2 Sequence** while the topic is still hot (inside the 48h TTL):
1. Answer early comments immediately.
2. Mine `"you forgot"` gaps and `"this is wrong because"` objections (plus any deliberate omission saved in V1).
3. Publish a stronger human-written **V2 the same day**.
4. Open V2 transparently (e.g., *"Read every comment. Added the 4 things you caught."*).
5. Reply-link V2 directly under V1 to bridge live traffic.

## Verified Tools & CLI Contracts

| Action | `xguru` CLI | Embedded Agent Tool |
|---|---|---|
| Detect `>=5x` median breakouts | `xguru v2 check --json` | `xguru_runway_status` (`breakouts`) |
| Fetch live replies for breakout post (read-only X API) | — | `xguru_x_get_post_replies` |
| Mine comments into gaps/objections | `xguru v2 mine <postIdOrText> --comment "<c1>" --comment "<c2>" --persist --json` | `xguru_v2_mine` (`persist: true`) |
| Create V2 24h scratchpad linked to V1 | `xguru post create --body "<v2>" --kind v2 --parent-post-id <v1Id> --json` | `xguru_post_workflow` (`action: "create_scratch"`, `kind: "v2"`, `parentPostId`) |
| Lint V2 before 5-Check Gate | `xguru lint "<v2>" --json` | `xguru_lint_post` |

## Operating Procedure

1. **Check breakout urgency:** Run `xguru v2 check --json` (or `xguru_runway_status`). Confirm multiplier (`>= 5x` rolling median) and whether the post is still within its 48h window.
2. **Mine replies:** Feed pasted comments (or file via `--comments-file`) into `xguru v2 mine --persist` / `xguru_v2_mine`. Group into `you_forgot`, `this_is_wrong`, `best_story`, and `question` clusters.
3. **Pull deliberate omission:** Check V1's saved `deliberateOmission` field and fold it into the top gap cluster.
4. **Stop at V2 (Ch 18 guard):** Warn against beating a dead horse with an unprovoked V3 unless a genuinely new angle exists.
5. **Hand back a concise human brief** with the top 3–5 additions, suggested V2 opener frame, and reminder to reply-link V2 under V1 after passing the 5-Check Gate.

## Hard Boundaries

- Never auto-post V2 or auto-reply the bridge link under V1.
- Respect SQLite caching and daily X API credit budget; zero background polling.
