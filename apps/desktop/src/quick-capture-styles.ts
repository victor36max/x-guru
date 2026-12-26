export const QUICK_CAPTURE_STYLES = `
  :root {
    --enamel: #0b1230;
    --rail: #080e24;
    --panel: #111b3e;
    --border: #24345e;
    --border-hover: #3b5998;
    --porcelain: #f8fafc;
    --surface: #ffffff;
    --p-border: #cbd5e1;
    --ink: #0f172a;
    --ink-muted: #475569;
    --text: #f8fafc;
    --muted: #94a3b8;
    --cobalt: #1e5bff;
    --cobalt-hover: #1548cc;
    --cobalt-active: #1038a3;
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
    transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease, opacity 150ms ease;
  }
  .tab:hover:not(:disabled):not([aria-selected="true"]) {
    border-color: var(--border-hover);
    color: var(--text);
  }
  .tab:active:not(:disabled) {
    background: var(--cobalt-active);
    color: var(--surface);
    border-color: var(--cobalt-active);
  }
  .tab[aria-selected="true"] {
    background: var(--cobalt);
    color: var(--surface);
    border-color: var(--cobalt);
  }
  .tab[aria-selected="true"]:hover:not(:disabled) {
    background: var(--cobalt-hover);
    border-color: var(--cobalt-hover);
  }
  .tab:disabled {
    opacity: 0.45;
    cursor: not-allowed;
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
    transition: border-color 150ms ease, opacity 150ms ease;
  }
  input:focus, textarea:focus {
    border-color: #1e5bff;
    outline: 2px solid #93c5fd;
    outline-offset: 1px;
  }
  input[aria-invalid="true"], textarea[aria-invalid="true"] {
    border-color: #e21d2d;
  }
  input:disabled, textarea:disabled {
    opacity: 0.55;
    cursor: not-allowed;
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
    transition: background-color 150ms ease, border-color 150ms ease, opacity 150ms ease;
  }
  .btn-secondary { background: var(--panel); color: var(--text); }
  .btn-secondary:hover:not(:disabled) { border-color: #3b5998; background: #16234e; }
  .btn-secondary:active:not(:disabled) { border-color: #3b5998; background: #0e1738; }
  .btn-secondary:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-primary { background: var(--cobalt); color: var(--surface); border-color: var(--cobalt); }
  .btn-primary:hover:not(:disabled) { background: var(--cobalt-hover); border-color: var(--cobalt-hover); }
  .btn-primary:active:not(:disabled) { background: var(--cobalt-active); border-color: var(--cobalt-active); }
  .btn-primary:disabled { opacity: 0.45; cursor: not-allowed; }
`;
