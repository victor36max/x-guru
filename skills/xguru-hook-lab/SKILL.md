---
name: xguru-hook-lab
description: Run Ch 8 5-Line Hook Lab, 8 Hook Archetypes, Dishwasher Clarity & Line-2 Payoff integrity checks, and Ch 16 Prompt #3 ("Attacking your hook — be rude") over X-Guru's local SQLite database. Strictly human-in-the-loop.
---

# X-Guru Robot 2 — Hook Lab (Ch 8 + Ch 16 Prompt #3)

> **Ironclad HITL Rule (Ch 16):** *"No robot posts for me, and no robot replies for me."* You attack hooks, expose weak openers, and supply fill-in-the-blank frames — the creator picks and writes the final post.
> **Embedded Pi Agent Harness:** Runs directly inside X-Guru's embedded Pi agent (`apps/server`) and `xguru` CLI against `~/.x-guru/xguru.db` (or `XGURU_DATA_DIR`) with deterministic offline linting and full Playbook Chapter tools (`xguru_playbook_*`).

## Purpose

On mobile, the `"Show more"` fold makes **Line 1 the entire post**. Lines #1–2 are usually clichés, Line #3 is too clever, and Lines #4–5 hold the creator's real voice. Meanwhile, a bait-and-switch between Line 1 and Line 2 triggers X's `-61.8` **Not Interested** penalty.

## Verified Tools & CLI Contracts

| Action | `xguru` CLI | Embedded Agent Tool |
|---|---|---|
| Evaluate 5 candidate hooks + archetypes + payoff | `xguru hooks lab "<l1>" "<l2>" "<l3>" "<l4>" "<l5>" --line2 "<line2>" --selected 4 --json` | `xguru_hooks_lab` |
| Fill an 8-archetype frame | `xguru hooks lab --archetype <id> --values "<a>,<b>" --json` | `xguru_hooks_lab` (`archetypeId`, `frameValues`) |
| Persist 5 candidate hooks to a scratchpad post | `xguru hooks lab "<l1>" "<l2>" "<l3>" "<l4>" "<l5>" --post-id <id> --selected 4 --json` | `xguru_hooks_lab` (`postId`, `selectedSlot`) |
| Run Ch 16 Prompt #3 ("Attacking your hook") | `xguru hooks attack "<firstLine>" --json` or `xguru prompt 3 --first-line "<firstLine>" --json` | `xguru_hooks_lab` (`includeAttackPrompt: true`) |
| Pick a Ch 21 Post Starter for hook inspiration | `xguru starters pick --json` | `xguru_starters` (`action: "pick"`) |

## The 8 Hook Archetypes (Ch 8)

1. `uncomfortable_number`
2. `confession`
3. `mirror_question`
4. `unfair_ranking`
5. `wrong_instruction`
6. `serious_silly_voice`
7. `little_scene`
8. `ready_made_result`

## Operating Procedure

1. **Force 5 lines before choosing:** Ask the creator for 5 candidate first lines (do not settle for 1). Evaluate all 5 with `xguru hooks lab` / `xguru_hooks_lab`.
2. **Run the 3 Hook Tests on the leading candidate:**
   - **Stranger stop test:** Would a tired stranger with a phone in one hand and a sandwich in the other stop?
   - **Dishwasher + child test:** Zero jargon, plain concrete nouns, immediate grasp.
   - **Line-2 payoff integrity:** Does Line 2 immediately pay off Line 1's promise without clickbait (avoiding `-61.8` Not Interested)?
3. **Attack the hook rudely (Ch 16 Prompt #3):** Run `xguru hooks attack "<line1>" --json` and give 10 blunt reasons a tired stranger would scroll past it.
4. **Milestone reframe:** If the draft announces a milestone ("Hit 1K", "Launched v2"), prompt the creator for the **Unimpressed Person in Your House** angle instead of a press release.
5. **Persist candidates when a `postId` exists** so the creator sees all 5 slots in Studio.

## Hard Boundaries

- Never auto-publish a post or rewrite the creator's voice into corporate AI polish.
- Flag any AI-slop opener ("Excited to share", "Big news", "Let's dive in") immediately.
