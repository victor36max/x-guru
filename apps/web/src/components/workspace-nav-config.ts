export type WorkspaceRoutePath =
  | "/"
  | "/studio"
  | "/radar"
  | "/vault"
  | "/lab"
  | "/calibration"
  | "/settings";

export interface WorkspaceNavItem {
  readonly id: "today" | "studio" | "radar" | "vault" | "lab";
  readonly path: WorkspaceRoutePath;
  readonly label: string;
  readonly shortCode: string;
  readonly lineDotClass: string;
  readonly summary: string;
  readonly keywords: string[];
}

export const PRIMARY_WORKSPACES: readonly WorkspaceNavItem[] = [
  {
    id: "today",
    path: "/",
    label: "Today",
    shortCode: "T1",
    lineDotClass: "bg-[#1e5bff]",
    summary: "60-min 20/20/20 sprint, Day 1–30 quest, 2h audition, 80/day reply cap",
    keywords: ["sprint", "quest", "audition", "daily", "home"],
  },
  {
    id: "studio",
    path: "/studio",
    label: "Studio",
    shortCode: "S2",
    lineDotClass: "bg-[#22b14c]",
    summary: "4-Line Intro (10:00), 5-Hook Lab, List Editor, Visual Shapes, 5-Check Gate",
    keywords: ["write", "composer", "intro", "hooks", "list", "chart", "v2", "gate"],
  },
  {
    id: "radar",
    path: "/radar",
    label: "Radar & Rooms",
    shortCode: "R3",
    lineDotClass: "bg-[#ffc20e]",
    summary: "<2h Moving-Train Quote Coach, Stranger Rooms, 2h Reply Sprint, Audience CRM",
    keywords: ["replies", "quote", "train", "rooms", "stranger", "crm", "triage"],
  },
  {
    id: "vault",
    path: "/vault",
    label: "Vault",
    shortCode: "V4",
    lineDotClass: "bg-[#f8fafc]",
    summary: "Text Life Interviewer, Personal Story Bank, 3-Topic Pillar Lock, 3x10 Matrix",
    keywords: ["stories", "interview", "topics", "pillars", "profile", "matrix"],
  },
  {
    id: "lab",
    path: "/lab",
    label: "Lab",
    shortCode: "L5",
    lineDotClass: "bg-[#80a4ff]",
    summary: "Batch-of-30, Stall Diagnosis, 8-Row Repair, 5-Number Health, Creator Studio",
    keywords: ["analytics", "batch", "repair", "health", "shadowban", "monetization", "experiment"],
  },
];
