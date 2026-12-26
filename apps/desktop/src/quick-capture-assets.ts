export { QUICK_CAPTURE_STYLES } from "./quick-capture-styles.js";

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
  const defaultSubmitLabel = submitBtn.textContent || "Save (Cmd+Enter)";
  const validatedFields = [tomorrowInput, storyTitle, storyNote];

  function clearInvalidFields() {
    for (const field of validatedFields) {
      field.removeAttribute("aria-invalid");
    }
  }

  function setStatus(text, kind) {
    statusMsg.textContent = text;
    statusMsg.className = kind ? "hint " + kind : "hint";
  }

  function setSavingState(saving) {
    submitBtn.disabled = saving;
    cancelBtn.disabled = saving;
    tabTomorrow.disabled = saving;
    tabStory.disabled = saving;
    if (saving) {
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.textContent = "Saving...";
    } else {
      submitBtn.removeAttribute("aria-busy");
      submitBtn.textContent = defaultSubmitLabel;
    }
  }

  function switchTarget(next) {
    target = next;
    clearInvalidFields();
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
    if (!window.xguruDesktop || submitBtn.disabled) return;
    clearInvalidFields();

    let payload;
    if (target === "tomorrow_line") {
      const line = tomorrowInput.value.trim();
      if (!line) {
        tomorrowInput.setAttribute("aria-invalid", "true");
        tomorrowInput.focus();
        setStatus("Write one concrete line first.", "err");
        return;
      }
      payload = { target: "tomorrow_line", line };
    } else {
      const title = storyTitle.value.trim();
      const rawNote = storyNote.value.trim();
      const sharpDetail = storyDetail.value.trim() || rawNote;
      const onlyIKnowFact = storyFact.value.trim() || rawNote;
      if (!title || !rawNote) {
        if (!title) storyTitle.setAttribute("aria-invalid", "true");
        if (!rawNote) storyNote.setAttribute("aria-invalid", "true");
        (!title ? storyTitle : storyNote).focus();
        setStatus("Story Bank requires a title and raw note.", "err");
        return;
      }
      payload = { target: "story_bank", title, rawNote, sharpDetail, onlyIKnowFact };
    }

    setSavingState(true);
    setStatus("Saving...", "");
    try {
      const result = await window.xguruDesktop.submitQuickCapture(payload);
      if (result.ok) {
        if (payload.target === "tomorrow_line") {
          tomorrowInput.value = "";
          if (typeof result.tomorrowLinesCount === "number") {
            tomorrowCount.textContent = result.tomorrowLinesCount + " / 3 today";
          }
        } else {
          storyTitle.value = "";
          storyNote.value = "";
          storyDetail.value = "";
          storyFact.value = "";
        }
      } else {
        (target === "tomorrow_line" ? tomorrowInput : storyTitle).setAttribute("aria-invalid", "true");
      }
      setStatus(result.message, result.ok ? "ok" : "err");
      if (result.ok) {
        setTimeout(() => { void window.xguruDesktop.closeQuickCapture(); }, 350);
      }
    } catch (err) {
      (target === "tomorrow_line" ? tomorrowInput : storyTitle).setAttribute("aria-invalid", "true");
      setStatus(err instanceof Error ? err.message : "Save failed", "err");
    } finally {
      setSavingState(false);
    }
  }

  for (const field of validatedFields) {
    field.addEventListener("input", () => {
      field.removeAttribute("aria-invalid");
    });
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
