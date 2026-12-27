export const E2E_STAGED_DRAFT =
  "Your $5 VPS replaces a $200 database cluster.\n\nHere are 3 SQLite WAL pragmas we measured this morning.";

export const E2E_UI_TOOL_CALLS = [
  {
    index: 0,
    id: "call_ui_nav",
    type: "function",
    function: {
      name: "xguru_ui_navigate",
      arguments: JSON.stringify({ route: "/studio", tab: "composer" }),
    },
  },
  {
    index: 1,
    id: "call_ui_stage",
    type: "function",
    function: {
      name: "xguru_ui_stage_studio",
      arguments: JSON.stringify({
        target: "composer",
        content: E2E_STAGED_DRAFT,
        title: "VPS WAL Draft",
      }),
    },
  },
  {
    index: 2,
    id: "call_ui_gate",
    type: "function",
    function: {
      name: "xguru_ui_open_panel",
      arguments: JSON.stringify({ panel: "publish_gate" }),
    },
  },
  {
    index: 3,
    id: "call_ui_notify",
    type: "function",
    function: {
      name: "xguru_ui_notify",
      arguments: JSON.stringify({
        tone: "success",
        title: "Draft staged for human review",
        detail: "Check all 5 gates and click ship when ready.",
        action: { label: "Stay in Studio", route: "/studio" },
      }),
    },
  },
];
