---
name: X-Guru
description: Local-first, agent-native X writing and audience-growth operating system in the Midnight Transit enamel wayfinding grammar.
world: "wayfinding-cartography-signage-midnight-transit-diagram"
colors:
  midnight-enamel: "#0b1230"
  midnight-rail: "#080e24"
  midnight-panel: "#111b3e"
  midnight-border: "#24345e"
  porcelain-white: "#f8fafc"
  porcelain-surface: "#ffffff"
  porcelain-border: "#cbd5e1"
  ink-dark: "#0f172a"
  ink-muted: "#475569"
  enamel-text: "#f8fafc"
  enamel-muted: "#94a3b8"
  transit-cobalt: "#1e5bff"
  transit-cobalt-hover: "#1548cc"
  signal-green: "#22b14c"
  signal-amber: "#ffc20e"
  signal-amber-ink: "#b45309"
  signal-scarlet: "#e21d2d"
typography:
  headline:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "0em"
  body:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.04em"
  metric:
    fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
rounded:
  none: "0px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.transit-cobalt}"
    textColor: "{colors.porcelain-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "9px 16px"
  button-primary-hover:
    backgroundColor: "{colors.transit-cobalt-hover}"
  button-secondary:
    backgroundColor: "{colors.midnight-panel}"
    textColor: "{colors.enamel-text}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "9px 16px"
  input-field:
    backgroundColor: "{colors.porcelain-surface}"
    textColor: "{colors.ink-dark}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  work-card-porcelain:
    backgroundColor: "{colors.porcelain-white}"
    textColor: "{colors.ink-dark}"
    rounded: "{rounded.lg}"
    padding: "18px"
  telemetry-card-enamel:
    backgroundColor: "{colors.midnight-panel}"
    textColor: "{colors.enamel-text}"
    rounded: "{rounded.lg}"
    padding: "16px"
  status-pill:
    backgroundColor: "{colors.midnight-panel}"
    textColor: "{colors.enamel-text}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "5px 11px"
---

# Design System: X-Guru

> **Reference image:** `.impeccable/reference/midnight-transit-board.webp` (craft bar; catalog world `wayfinding-cartography-signage-midnight-transit-diagram`)
> **Chosen sketch:** `.impeccable/mocks/decision/challenger-midnight-transit.html` (Operate-mode code-led build)

## Overview

**Creative North Star: "Midnight Transit Enamel"**

X-Guru is styled like a metropolitan rail map fired into midnight-blue enamel: calm, deeply legible under glare or late-night desk lamps, and governed by functional color discipline rather than SaaS decoration. The shell commits to deep midnight-blue enamel (`#0b1230` ground, `#080e24` left rail) so chrome recedes cleanly into one unified frame, while active writing, hook-drafting, and editing work sit on crisp Porcelain White (`#f8fafc`) surfaces where prose breathes without dark-mode fatigue.

Four saturated line inks—Transit Cobalt, Signal Green, Signal Amber, and Signal Scarlet—act strictly as operational wayfinding signals: which workspace line you are on, whether the 2-hour Audition window is open, whether your reply count is approaching the `80/day` anti-shadowban line, and whether a post passed the 5-Check Publish Gate. We explicitly reject generic dark-slate Twitter SaaS dashboards (glowing neon borders, streak flames, rainbow sparklines) and soft cream editorial clones.

**Key Characteristics:**
- Committed Midnight Enamel shell (`#0b1230`) framing high-contrast Porcelain White (`#f8fafc`) writing surfaces and deep enamel (`#111b3e`) telemetry cards.
- Strictly functional four-ink signal vocabulary (Cobalt, Green, Amber, Scarlet) borrowed from metropolitan transit signage—never decorative gradients.
- Crisp 1px architectural hairline borders (`#24345e` on enamel, `#cbd5e1` on porcelain) with zero blurry elevation shadows.
- Signature Operate move: the **30-Day Zero-to-Traction Quest** and **2-Hour Audition Window** rendered as a crisp station-progress transit line with porcelain interchange nodes.
- Tabular numerals (`font-variant-numeric: tabular-nums`) on every timer, Batch-30 counter, reply cap, and funnel ratio so live numbers never jitter.

## Colors

The palette pairs a committed deep midnight-blue enamel shell with crisp porcelain writing surfaces and four unambiguous transit-line signal inks.

### Primary
- **Transit Cobalt** (`#1e5bff`): Primary interactive buttons, active selection focus rings, active 2-hour Audition timer pill, active 20-minute sprint highlight, and `Today` workspace indicator.
- **Transit Cobalt Hover** (`#1548cc`): Hover/pressed fill for primary actions.

### Semantic Line Inks
- **Signal Green** (`#22b14c`): Completed quest stations, `4–5/5` Pre-Flight Publish Gate passes, `S` (Stranger-legible) grades, healthy plan-adjusted medians, and `Studio` workspace indicator.
- **Signal Amber** (`#ffc20e` on dark enamel; `#b45309` ink on porcelain surfaces): Caution thresholds (`65/80` reply cap warning), `3/5` Line-1 rewrite nudges, `>=5x` V2 breakout banners, and `Radar & Rooms` workspace indicator.
- **Signal Scarlet** (`#e21d2d`): Hard stops and risk alerts—`80/80` anti-shadowban reply friction lock, `F` (Insider) warnings, Failure Museum anti-pattern lints, `-61.8` Not Interested / bait-and-switch flags, and shadowban notices.

### Neutral
- **Midnight Enamel** (`#0b1230`): Main application canvas ground.
- **Midnight Rail** (`#080e24`): Left navigation rail and top status strip ground.
- **Midnight Panel** (`#111b3e`): Telemetry cards, secondary buttons, status pills, and dark enamel containers.
- **Midnight Border** (`#24345e`): 1px structural dividers and container borders on dark enamel.
- **Porcelain White** (`#f8fafc`) & **Porcelain Surface** (`#ffffff`): Writing, hook-drafting, list-editing, interview, and form surfaces where extended prose legibility leads.
- **Porcelain Border** (`#cbd5e1`): 1px dividers and input borders inside porcelain panels.
- **Ink Dark** (`#0f172a`) & **Ink Muted** (`#475569`): Primary and secondary text on porcelain surfaces.
- **Enamel Text** (`#f8fafc`) & **Enamel Muted** (`#94a3b8`): Primary and secondary text on dark enamel surfaces.

### Named Rules
- **The Line-Ink Discipline Rule.** Never apply Cobalt, Green, Amber, or Scarlet as decorative backgrounds across full cards or inactive navigation items; each ink carries a single state or line identity and earns contrast cleanly on enamel or porcelain.
- **The Porcelain Prose Rule.** Every multi-line writing or reading editor (Composer, 4-Line Intro, 5-Hook Lab, Bookmarkable List, Bilingual Diff, Life Interview) renders on Porcelain White (`#f8fafc`/`#ffffff`) with Ink Dark (`#0f172a`) so non-native English drafting stays crisp and glare-free.
- **The Shared Chart Palette Rule.** `packages/charts` (`2,000×2,000px` PNG exports) draws from the same Midnight Enamel / Porcelain White grounds and four transit inks so exported X visuals stay unmistakably cohesive and legible on >90% iOS mobile screens. **Scoped Exception (`field_guide_slide`, ENG-26):** The exported `field_guide_slide` editorial carousel chart template intentionally renders on warm editorial paper (`#f7f3eb` ground, `#111827` charcoal ink, `#d63624` vermilion editorial accent) inside `packages/charts` SVG/PNG outputs, while Studio web chrome and controls remain strictly on Midnight Enamel / Porcelain White tokens.

## Typography

**Primary Workhorse Family:** `Figtree`, falling back cleanly to `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. One crisp humanist-geometric grotesque carries every heading, button, label, editor, and data cell—matching Operate-mode precision and transit wayfinding clarity without decorative display fonts.

### Hierarchy
- **Headline** (`700`, `22px` / `1.375rem`, `1.25` line-height, `-0.015em` tracking): Workspace page headings (`Today`, `Studio`, `Vault`, `Lab`). Fixed `rem` scale—never fluid `clamp()`.
- **Title** (`700`, `15px` / `0.9375rem`, `1.35` line-height): Card headers, mission titles, modal/drawer headings.
- **Body** (`400`, `14px` / `0.875rem`, `1.55` line-height, `65–75ch` max measure in editors/transcripts): Post copy, interview answers, repair guidance, and table rows.
- **Label** (`600`, `12px` / `0.75rem`, `1.25` line-height, `+0.04em` tracking): Status pills, table column headers, station labels, and buttons.
- **Metric** (`700`, `24px` / `1.5rem`, `1.15` line-height, `tabular-nums`): Live 2h Audition counter (`118 / 200`), Batch-30 hit probability (`34%`), daily reply count (`64 / 80`), and 5-Number Health medians.

## Layout

- **Desktop Operate Shell (`>= 1024px`):** Fixed `232px` Midnight Rail on the left (5 workspaces + bottom stage/account/anchor footer), fixed `54px` Top Status Strip (`X API OFF/ON`, `2h Audition`, `N/80 Replies`, `Cmd+K`), optional horizontal **Transit Progress Strip** on `Today`, and a `1.55fr / 1fr` primary/secondary split inside `20px–24px` workspace padding (`16px–20px` grid gap).
- **Mobile Responsive (`< 768px`, tested at `390×844`):** Left rail collapses into a standard accessible navigation drawer/bottom bar; Top Status Strip condenses to `X API` + `Audition/Reply` pills; two-column splits stack cleanly into single-column priority order (active task first).
- **Spacing Rhythm:** Base `4px` unit (`4 / 8 / 16 / 20 / 24px`); maintain slightly more space above section headings (`20px`) than below (`12px`).

## Elevation & Depth

**Flat Enamel Layering — No Drop Shadows.** Depth is communicated strictly through surface value stepping (`#080e24` rail -> `#0b1230` canvas -> `#111b3e` telemetry cards -> `#f8fafc` porcelain work cards) and crisp `1px` structural borders (`#24345e` / `#cbd5e1`). Overlays (`Cmd+K`, 5-Check Publish Gate, popovers) use `@ui-sdk/react` portals with a crisp `1px` cobalt-tinted border and dark enamel backdrop scrim (`rgba(8, 14, 36, 0.72)`).

## Shapes

- **Cards & Containers:** Gently disciplined corners (`8px` radius) with `1px` crisp borders—no soft SaaS pillow cards and no skewed/costume geometry.
- **Inputs & Controls:** Standard web controls (`6px` radius on text inputs/selects; `4px` radius on primary/secondary buttons).
- **Status Pills & Station Nodes:** Full pill (`9999px`) for status chips and circular transit interchange nodes (`14px` completed/pending dots; `18px` active porcelain ring with `4px` Transit Cobalt stroke).

## Components

Every interactive component is built on **`@ui-sdk/react` + `@ui-sdk/core`** behaviors styled with Tailwind CSS v4 tokens and ships all 7 Operate states (`default`, `hover`, `focus-visible`, `active`, `disabled`, `loading` skeleton, `error`).

- **Primary Button (`button-primary`):** Committed Transit Cobalt fill (`#1e5bff`), Porcelain Surface text (`#ffffff`), `4px` radius, `9px 16px` padding. Hover darkens to `#1548cc`; focus shows a `2px` offset `#93c5fd` ring; disabled drops to `45%` opacity with `not-allowed`.
- **Secondary Button (`button-secondary`):** Midnight Panel fill (`#111b3e`), `1px` Midnight Border (`#24345e`), Enamel Text (`#f8fafc`), `4px` radius, `9px 16px` padding. Hover brightens border to `#3b5998`.
- **Porcelain Work Card (`work-card-porcelain`):** `#f8fafc` fill, `#0f172a` text, `1px solid #24345e` outer seam, `8px` radius, crisp `1px solid #cbd5e1` internal row dividers. Active row highlighted with `#eff6ff` tint and a `4px` left Transit Cobalt bar.
- **Enamel Telemetry Card (`telemetry-card-enamel`):** `#111b3e` fill, `1px solid #24345e`, `8px` radius, hosting recessed `#080e24` metric tiles with tabular numerals.
- **Text Input / Editor (`input-field`):** `#ffffff` fill, `1px solid #cbd5e1`, `#0f172a` text, `6px` radius, `10px 12px` padding. Focus border shifts to `#1e5bff` with `2px` cobalt focus ring; error border shifts to `#e21d2d`.
- **Status Pill (`status-pill`):** `#111b3e` fill, `1px` semantic border (`#24345e` neutral / `#1e5bff` live / `#ffc20e` warning / `#e21d2d` hard cap), `9999px` radius, `9px` leading line dot, `5px 11px` padding.
- **Signature Component — 30-Day Transit Station Strip:** Horizontal `4px` track (`#223857` pending, `#1e5bff` completed progress) with `14px` Signal Green completed nodes, an `18px` Porcelain White active interchange ring (`4px` Cobalt stroke), and `11px` station labels (`D1 4-Lines`, `D5 Connect`, `D14 Batch`, `D21 Shape`, `D30 Numbers`).

## Do's and Don'ts

### Do:
- **Do** keep chrome on Midnight Enamel (`#0b1230` / `#080e24`) and extended writing/editing surfaces on Porcelain White (`#f8fafc` / `#ffffff`) for effortless long-session legibility.
- **Do** apply `font-variant-numeric: tabular-nums` to every timer, counter, batch progress ratio, and analytics table column.
- **Do** use standard accessible `@ui-sdk/react` controls (buttons, tabs, inputs, dialogs, popovers, command palette) with `150–250ms` state transitions and zero decorative page-load animation.
- **Do** display `X API OFF · Local Mode` as a calm neutral status pill—never a red error banner.

### Don't:
- **Don't** turn working screens into literal subway-map costumes (no skewed/45° containers, no fake train-ticket stubs replacing inputs, no glowing neon edges or heavy drop shadows).
- **Don't** use red/green single-post vanity badges on ordinary `<5K`-view posts—reserve Signal Scarlet (`#e21d2d`) for real guardrails (`80/80` reply cap, `F` insider lints, shadowban alerts, `-61.8` clickbait warnings).
- **Don't** invent placeholder data, fake best-time heatmaps, or passive Drafts folders in UI mocks or empty states.
- **Don't** add display serif fonts or fluid `clamp()` heading scales to Operate-mode labels, buttons, or data tables.
