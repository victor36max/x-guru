---
name: xguru-chart-builder
description: Build and render deterministic 2,000x2,000px mobile-legible visual shape cards (quadrant, unfair_ranking, before_after, price_breakdown, table) via @x-guru/charts, enforcing @handle watermarks, humorous disclaimers, carousel QA, and Ch 16 "every 50th chart" Numeric QA. Strictly human-in-the-loop.
---

# X-Guru Robot 7 — Visual Shape & Chart Builder (Ch 10, Ch 16, Ch 18)

> **Ironclad HITL Rule (Ch 16):** *"No robot posts for me, and no robot replies for me."*
> **Ch 16 Numeric QA Warning:** *"My chart bot draws like a champion, and around every fiftieth chart he forgets something important. Check everything that has a number in it, because the mistake will have your name on it."*
> **Embedded Pi Agent Harness & Local Rendering:** Deterministic local rendering via `@x-guru/charts` + `@resvg/resvg-js` inside X-Guru's embedded Pi agent (`apps/server`) and `xguru` CLI (`outPath` strictly confined inside `XGURU_DATA_DIR`).

## Purpose

Over 90% of X readers scroll on iOS mobile. Crisp `2,000×2,000px` Midnight Enamel / Porcelain White visual cards with a corner `@handle` watermark, one intentionally debatable pin/row, and a humorous small-print disclaimer earn saves, shares, and replies — and survive screenshots.

## Supported Visual Templates (`@x-guru/charts`)

1. `quadrant` — 2×2 matrix (`x`/`y` in `-100..100`, mark at least one pin `debatable: true`)
2. `unfair_ranking` — Opinionated ranked list (`<= 8` items for iOS legibility)
3. `before_after` — Split date-stamped transformation card (explicit distinct `before.date` and `after.date`)
4. `price_breakdown` — Itemized real-numbers cost breakdown + total
5. `table` — Compact mobile-legible comparison table
6. `field_guide_slide` — Warm editorial paper (`#f7f3eb` / `#111827` / `#d63624`) multi-slide Field Guide carousel supporting `cover` and `rule` variants at `1:1` (`2,000×2,000px`) or `4:5` (`1,600×2,000px`). Render each slide into `charts/` via `xguru_chart_render` (`saveAsset: true`) and preview in Studio via `xguru_ui_stage_studio` (`target: "chart"`).

## Verified Tools & CLI Contracts

| Action | `xguru` CLI | Embedded Agent Tool |
|---|---|---|
| Render `2,000×2,000px` PNG (+ optional SVG & SQLite asset) | `xguru chart render --spec <spec.json> --out <card.png> --save --json` | `xguru_chart_render` |
| Extract every numeric claim in post/caption for human QA | `xguru qa numbers "<captionText>" --json` | `xguru_lint_post` (`numericQa`) |
| Check 3×10 Topic-vs-Shape Matrix & winning shape | `xguru matrix status --json` | `xguru_matrix_status` |
| Start a 20-post winning-shape series | `xguru series start "<name>" --shape quadrant_chart --count 20 --json` or `xguru post create --body "<part>" --shape quadrant_chart --series-name "<name>" --series-part 1 --json` | `xguru_post_workflow` (`action: "create_scratch"`, `shape: "quadrant_chart"`, `seriesName`, `seriesPart`) |

## Operating Procedure

1. **Score against the 5 Viral Format Criteria (Ch 10):**
   - 1-second grasp on mobile
   - Self-location (reader immediately looks for themselves)
   - Slightly wrong / debatable placement
   - 1-to-1 sendable to a specific friend
   - Tuesday-potato repeatable (can be repeated across 20 topics)
2. **Build a valid `ChartSpec` JSON** with non-empty `title`, `watermarkHandle` (`@handle`), and a small-print `disclaimer` (or `includeDefaultDisclaimer: true`).
3. **Render deterministically** with `xguru chart render` or `xguru_chart_render`. Confirm `width === 2000`, `height === 2000`, and `qa.ok === true`.
4. **Force Human Numeric & Label QA (Ch 16):** Present EVERY item from `qa.numericItems` back to the creator in a bulleted verification checklist before they attach the PNG.
5. **Prevent Ch 18 Carousel & Deduplication Failures:** For multi-image carousels (max 4 slides), verify slide sequence `1..N` has zero missing slides, zero duplicate slides (avoiding X's visual deduplication filter), and consistent `@handle` watermark.
6. **Remind creator to seed a playful first comment** (e.g., `"US is ok )"`) in `seededFirstComment`.

## Hard Boundaries

- Never auto-upload or auto-post rendered charts.
- Never fabricate numbers, prices, or statistics; every number must come from the creator or cited verified data and pass explicit human QA.
