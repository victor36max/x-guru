import { QUICK_CAPTURE_SCRIPT, QUICK_CAPTURE_STYLES } from "./quick-capture-assets.js";

const QUICK_CAPTURE_BODY = `
  <div class="shell">
    <div class="header">
      <div class="brand"><span class="dot"></span>Quick Capture · No Drafts</div>
      <div class="tabs" role="tablist" aria-label="Capture destination">
        <button id="tab-tomorrow" class="tab" role="tab" aria-selected="true" type="button">1 · Tomorrow's 3 Lines</button>
        <button id="tab-story" class="tab" role="tab" aria-selected="false" type="button">2 · Story Bank</button>
      </div>
    </div>
    <form id="capture-form" class="body">
      <div id="panel-tomorrow" class="card">
        <label class="field-label" for="tomorrow-input">
          <span>One concrete line for tomorrow (Ch 19)</span>
          <span id="tomorrow-count">0 / 3 today</span>
        </label>
        <textarea id="tomorrow-input" rows="4" placeholder="Capture a specific observation, number, or real tension for tomorrow's morning block..."></textarea>
      </div>
      <div id="panel-story" class="card hidden">
        <label class="field-label" for="story-title"><span>Story title (lived life, rough or bilingual OK)</span></label>
        <input id="story-title" type="text" placeholder="e.g. The 14-hour deploy that broke billing" />
        <textarea id="story-note" rows="2" placeholder="Raw note or bilingual brain-dump..."></textarea>
        <div class="grid-2">
          <input id="story-detail" type="text" placeholder="Sharp concrete detail" />
          <input id="story-fact" type="text" placeholder="Only-I-know fact or number" />
        </div>
      </div>
      <div class="footer">
        <div id="status-msg" class="hint">Saves directly to Tomorrow's 3 Lines or Story Bank · Esc to close</div>
        <div class="actions">
          <button id="cancel-btn" class="btn btn-secondary" type="button">Esc</button>
          <button id="submit-btn" class="btn btn-primary" type="submit">Save (Cmd+Enter)</button>
        </div>
      </div>
    </form>
  </div>`;

/**
 * Self-contained Midnight Transit Enamel floating Quick-Capture HTML document (Ch 19 & Ch 6).
 * Strictly saves ONLY to `Tomorrow's 3 Lines` or `Story Bank` — never a passive Drafts graveyard.
 */
export function renderQuickCaptureHtml(): string {
  return [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />`,
    "<title>X-Guru Quick Capture</title>",
    `<style>${QUICK_CAPTURE_STYLES}</style>`,
    "</head>",
    `<body>${QUICK_CAPTURE_BODY}<script>${QUICK_CAPTURE_SCRIPT}</script></body>`,
    "</html>",
  ].join("\n");
}
