export const QUICK_CAPTURE_STYLES = `
  :root {
    --enamel: #0b1230;
    --rail: #080e24;
    --panel: #111b3e;
    --border: #24345e;
    --porcelain: #f8fafc;
    --surface: #ffffff;
    --p-border: #cbd5e1;
    --ink: #0f172a;
    --ink-muted: #475569;
    --text: #f8fafc;
    --muted: #94a3b8;
    --cobalt: #1e5bff;
    --cobalt-hover: #1548cc;
    --green: #22b14c;
    --scarlet: #e21d2d;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--enamel);
    color: var(--text);
    font-family: Figtree, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-size: 14px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
  .shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
    border: 1px solid var(--cobalt);
    border-radius: 8px;
    background: var(--enamel);
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    background: var(--rail);
    border-bottom: 1px solid var(--border);
    -webkit-app-region: drag;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 9999px;
    background: var(--cobalt);
    display: inline-block;
  }
  .tabs { display: flex; gap: 6px; -webkit-app-region: no-drag; }
  .tab {
    background: var(--panel);
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
  }
  .tab[aria-selected="true"] {
    background: var(--cobalt);
    color: var(--surface);
    border-color: var(--cobalt);
  }
  .tab:focus-visible, .btn:focus-visible, input:focus-visible, textarea:focus-visible {
    outline: 2px solid #93c5fd;
    outline-offset: 2px;
  }
  .body { flex: 1; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
  .card {
    background: var(--porcelain);
    color: var(--ink);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex: 1;
  }
  .field-label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ink-muted);
    display: flex;
    justify-content: space-between;
  }
  input, textarea {
    width: 100%;
    background: var(--surface);
    color: var(--ink);
    border: 1px solid var(--p-border);
    border-radius: 6px;
    padding: 8px 10px;
    font: inherit;
    resize: none;
  }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .hidden { display: none; }
  .footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .hint { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .hint.ok { color: var(--green); font-weight: 600; }
  .hint.err { color: var(--scarlet); font-weight: 600; }
  .actions { display: flex; gap: 8px; }
  .btn {
    border-radius: 4px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    cursor: pointer;
    border: 1px solid var(--border);
  }
  .btn-secondary { background: var(--panel); color: var(--text); }
  .btn-primary { background: var(--cobalt); color: var(--surface); border-color: var(--cobalt); }
  .btn-primary:hover { background: var(--cobalt-hover); }
  .btn-primary:disabled { opacity: 0.45; cursor: not-allowed; }
`;

export const QUICK_CAPTURE_SCRIPT = `
(() => {
  let target = "tomorrow_line";
  const tabTomorrow = document.getElementById("tab-tomorrow");
  const tabStory = document.getElementById("tab-story");
  const panelTomorrow = document.getElementById("panel-tomorrow");
  const panelStory = document.getElementById("panel-story");
  const tomorrowInput = document.getElementById("tomorrow-input");
  const tomorrowCount = document.getElementById("tomorrow-count");
  const storyTitle = document.getElementById("story-title");
  const storyNote = document.getElementById("story-note");
  const storyDetail = document.getElementById("story-detail");
  const storyFact = document.getElementById("story-fact");
  const statusMsg = document.getElementById("status-msg");
  const submitBtn = document.getElementById("submit-btn");
  const cancelBtn = document.getElementById("cancel-btn");
  const form = document.getElementById("capture-form");

  function setStatus(text, kind) {
    statusMsg.textContent = text;
    statusMsg.className = kind ? "hint " + kind : "hint";
  }

  function switchTarget(next) {
    target = next;
    const isTomorrow = next === "tomorrow_line";
    tabTomorrow.setAttribute("aria-selected", String(isTomorrow));
    tabStory.setAttribute("aria-selected", String(!isTomorrow));
    panelTomorrow.classList.toggle("hidden", !isTomorrow);
    panelStory.classList.toggle("hidden", isTomorrow);
    (isTomorrow ? tomorrowInput : storyTitle).focus();
  }

  async function hydrateContext() {
    if (!window.xguruDesktop) return;
    try {
      const ctx = await window.xguruDesktop.getQuickCaptureContext();
      tomorrowCount.textContent = ctx.tomorrowLinesCount + " / 3 today";
    } catch {
      // Ignore transient context read error.
    }
  }

  async function handleSubmit() {
    if (!window.xguruDesktop) return;
    submitBtn.disabled = true;
    try {
      let result;
      if (target === "tomorrow_line") {
        const line = tomorrowInput.value.trim();
        if (!line) { setStatus("Write one concrete line first.", "err"); return; }
        result = await window.xguruDesktop.submitQuickCapture({ target: "tomorrow_line", line });
        if (result.ok) {
          tomorrowInput.value = "";
          if (typeof result.tomorrowLinesCount === "number") {
            tomorrowCount.textContent = result.tomorrowLinesCount + " / 3 today";
          }
        }
      } else {
        const title = storyTitle.value.trim();
        const rawNote = storyNote.value.trim();
        const sharpDetail = storyDetail.value.trim() || rawNote;
        const onlyIKnowFact = storyFact.value.trim() || rawNote;
        if (!title || !rawNote) { setStatus("Story Bank requires a title and raw note.", "err"); return; }
        result = await window.xguruDesktop.submitQuickCapture({
          target: "story_bank", title, rawNote, sharpDetail, onlyIKnowFact,
        });
        if (result.ok) {
          storyTitle.value = "";
          storyNote.value = "";
          storyDetail.value = "";
          storyFact.value = "";
        }
      }
      setStatus(result.message, result.ok ? "ok" : "err");
      if (result.ok) {
        setTimeout(() => { void window.xguruDesktop.closeQuickCapture(); }, 350);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Save failed", "err");
    } finally {
      submitBtn.disabled = false;
    }
  }

  tabTomorrow.addEventListener("click", () => switchTarget("tomorrow_line"));
  tabStory.addEventListener("click", () => switchTarget("story_bank"));
  cancelBtn.addEventListener("click", () => { if (window.xguruDesktop) void window.xguruDesktop.closeQuickCapture(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); void handleSubmit(); });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && window.xguruDesktop) {
      void window.xguruDesktop.closeQuickCapture();
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void handleSubmit();
    } else if (e.altKey && e.key === "1") {
      switchTarget("tomorrow_line");
    } else if (e.altKey && e.key === "2") {
      switchTarget("story_bank");
    }
  });
  window.addEventListener("focus", () => {
    void hydrateContext();
    (target === "tomorrow_line" ? tomorrowInput : storyTitle).focus();
  });
  void hydrateContext();
  tomorrowInput.focus();
})();
`;
