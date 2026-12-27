import type { PlaybookChapterReference } from "./types.js";

const ALL_STAGES = [
  "stage_0_foundation",
  "stage_1_signal",
  "stage_2_winners",
  "stage_3_scale",
] as const;

export const PLAYBOOK_CHAPTERS_PART_3: readonly PlaybookChapterReference[] = [
  {
    chapter: "25",
    number: 25,
    slug: "four-lines-again-persistence",
    title: "25. Second-Chance Proof Revisited & Long-Horizon Persistence",
    stageRelevance: ALL_STAGES,
    summary:
      "Closes the core arc by reinforcing why great ideas fail on try #1 and how calm repetition compounds across 90 days and beyond.",
    keyPrinciples: [
      "Distribution variance hides good ideas on their first run; keep a resurrection queue.",
      "Consistency across 90 days builds permanent skills and peer relationships even before outliers hit.",
      "Pair the core playbook with weekly companion diagnostics to catch account issues early.",
    ],
    formulasAndRules: [
      "3-Tries Resurrection loop (Dec 2026): old posts drop from For You after 48h and already-seen posts are removed, but rewritten posts start fresh. Give every gate-passed <2K-view idea 3 tries (Attempt 1/3 -> 2/3 -> 3/3) spaced 7 days apart with a fresh first line.",
    ],
    tags: ["persistence", "resurrection", "second-chance", "three-tries", "90-day", "closing"],
  },
  {
    chapter: "26",
    number: 26,
    slug: "companion-guides-health-shadowban-rates",
    title:
      "26. Companion Guides — 5-Number Health Check, Shadowban Audit, 19-Step Checklist & Rate Specs",
    stageRelevance: ["stage_2_winners", "stage_3_scale"],
    summary:
      "Consolidates weekly account diagnostics: ordered 5-Number Health Check, 6-Step Shadowban Self-Audit, 6 core funnel ratios, 19-step checklist, mobile chart specs, and official X rate ceilings.",
    keyPrinciples: [
      "Run the 5-Number Health Check in strict order and stop at the first failing step: Status -> Reach -> Engagement -> Profile Visits -> Follows.",
      "Diagnose visibility filtering manually in 6 steps without trusting third-party shadowban sites.",
      "Calibrate view medians by plan tier (Free <100, Premium ~600, Premium+ >1,550) and respect official cadence ladders.",
    ],
    formulasAndRules: [
      "5-Number stop-at-first-No sequence: Status -> Reach -> Engagement -> Profile Visits -> Follows.",
      "6-Step Shadowban Self-Audit: post labels, login notices, non-follower Latest search, search suggestions, busy-thread reply visibility, non-follower vs follower impression split.",
      "Critical recovery rule: if X offers phone/email verification at login, complete it immediately rather than waiting out a limited state.",
      "Under the Hood & Bad-Link rule (Dec 2026): inspect active account labels directly at https://x.com/i/jf/under_the_hood; a bad link or shortener in a pinned post can trigger a 1-week account label (followers still see posts, strangers don't).",
      "Official rate ceilings & cadence ladder: 1/day -> 3/day -> 10/day -> 25/day + V2 on >=5x; keep human reply cap <80/day.",
    ],
    tags: [
      "companion-guides",
      "health-check",
      "shadowban",
      "under-the-hood",
      "funnel-ratios",
      "19-step-checklist",
      "rate-ceilings",
    ],
  },
] as const;
