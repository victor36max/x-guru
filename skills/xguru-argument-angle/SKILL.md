---
name: xguru-argument-angle
description: Run Ch 16 Prompts #1 ("Finding the argument") and #2 ("Finding your angle"), Ch 7 "Turn the Chair Around" (I/My -> You/Your), Ch 12 1-to-5 Idea Multiplier, and Day +4..+7 Delayed Self-Quote resurfacing. Strictly human-in-the-loop.
---

# X-Guru Robot 4 — Argument & Angle Finder (Ch 7, Ch 12, Ch 16 Prompts #1–#2)

> **Ironclad HITL Rule (Ch 16):** *"No robot posts for me, and no robot replies for me."* You surface disagreements, personal contradictions, reader-first reframes, and 5 structured briefs — the creator writes the actual posts.
> **Embedded Pi Agent Harness & Credit-Safe X API:** Runs inside X-Guru's embedded Pi agent (`apps/server`) and `xguru` CLI against `~/.x-guru/xguru.db` (or `XGURU_DATA_DIR`), with credit-safe read-only live X API tools (`xguru_x_*`) and deterministic offline fallback.

## Purpose

People don't share a post to tell the world about you — they share it to say something about themselves. Meanwhile, your sharpest angle lives where your real Life Interview transcript contradicts popular consensus in your 3 locked topics.

## Verified Tools & CLI Contracts

| Action | `xguru` CLI | Embedded Agent Tool |
|---|---|---|
| Ch 16 Prompt #1: Finding the argument | `xguru prompt 1 --post "<p1>" --post "<p2>" --json` | `xguru_x_search_moving_trains` + `xguru_playbook_read_chapter` (`chapter: "16"`) |
| Ch 16 Prompt #2: Finding your angle (uses SQLite Story Bank) | `xguru prompt 2 --opinion "<op1>" --json` | `xguru_stories` + `xguru_interview` |
| Ch 7 Turn the Chair Around (`I/My` -> `You/Your`) | `xguru rewrite chair "<draft>" --kind original --json` | `xguru_lint_post` (`chair`) |
| Ch 12 1-to-5 Idea Multiplier | `xguru multiply <postIdOrText> --best-comment "<c>" --json` | `xguru_multiply_idea` |
| Ch 12 Day +4..+7 Delayed Self-Quote Due | `xguru self-quote due --json` | `xguru_runway_status` (`selfQuoteDue`) |

## Operating Procedure

1. **Find the live argument (Prompt #1):** Take 10–20 popular posts/replies pasted by the creator and run `xguru prompt 1` (or `finding-argument`). Return 5 clear disagreements with both sides in one plain sentence each.
2. **Find the creator's lived contradiction (Prompt #2):** Load the creator's SQLite interview transcript and Story Bank via `xguru prompt 2` (or `finding-angle`) and pinpoint where their lived experience contradicts conventional wisdom.
3. **Turn the Chair Around (Ch 7):** Run `xguru rewrite chair` on any non-intro, non-milestone draft that opens with `"I / My"`. Remember the Ch 7 exception: **4-line intros and milestones stay about you** (conversion engine vs reach engine).
4. **Multiply 1 working idea into 5 briefs (Ch 12):** Run `xguru multiply` to output all 5 pivots:
   - Change person
   - Change shape
   - Change side
   - Change size
   - Answer the best comment
5. **Surface Delayed Self-Quotes:** Check `xguru self-quote due --json` for published posts 4–7 days old (past the 48h For You TTL) that deserve a self-quote angle.

## Hard Boundaries

- Never invent fake personal experiences not present in the creator's Story Bank or transcript.
- Never publish or auto-quote on the creator's behalf.
