import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptMessage } from "../../lib";
import { getActiveAgentEntries } from "../../test/test-helpers";
import { AgentMarkdown } from "./agent-markdown";
import { extractCodeBlockData, sanitizeMarkdownUrl } from "./agent-markdown-helpers";
import { AgentTranscriptList } from "./agent-transcript";

const agent = createAgent();
const originalClipboard = navigator.clipboard;

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
}

function requireElement(el: HTMLElement | undefined): HTMLElement {
  if (el === undefined) {
    throw new Error("Expected rendered element");
  }
  return el;
}

function assertHeadingsAndFormatting() {
  const md = `# Main Heading
## Section Two
### Subheading Three
#### Detail Four
##### Minor Five
###### Note Six

Plain **bold** and *italic* and ~~stale~~ copy.

---

> Stranger-first line 1 beats insider framing.`;
  const { container } = render(<AgentMarkdown content={md} />);
  expect(screen.getByRole("heading", { level: 1, name: "Main Heading" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "Section Two" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 3, name: "Subheading Three" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 4, name: "Detail Four" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 5, name: "Minor Five" })).toBeTruthy();
  expect(screen.getByRole("heading", { level: 6, name: "Note Six" })).toBeTruthy();
  expect(container.querySelector("strong")?.textContent).toBe("bold");
  expect(container.querySelector("em")?.textContent).toBe("italic");
  expect(container.querySelector("del")?.textContent).toBe("stale");
  expect(container.querySelector("hr")).toBeTruthy();
  const quote = container.querySelector("blockquote");
  expect(quote?.className).toContain("border-[#1e5bff]");
  expect(quote?.className).toContain("bg-[#080e24]");
}

function assertListsAndTables() {
  const md = `- Outer bullet
  - Nested bullet
1. First ordered step

- [x] Passed 5-check gate
- [ ] Answer replies for 2 hours

| Format | Median Views | Bookmarks |
| --- | ---: | ---: |
| 2x2 Quadrant | 4,210 | 312 |`;
  const { container } = render(<AgentMarkdown content={md} />);
  expect(container.querySelectorAll("ul").length).toBeGreaterThanOrEqual(3);
  expect(container.querySelector("ol")?.textContent).toContain("First ordered step");
  const boxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
  expect(boxes).toHaveLength(2);
  expect(boxes[0]?.checked).toBe(true);
  expect(boxes[1]?.checked).toBe(false);
  const table = container.querySelector("table");
  expect(table?.className).toContain("tnum");
  expect(table?.parentElement?.className).toContain("overflow-x-auto");
  expect(screen.getByText("4,210")).toBeTruthy();
}

function assertImagesAndRawHtmlSafety() {
  const md =
    '![Chart](https://example.com/chart.png)\n\n![Bad](data:image/svg+xml,<svg/>)\n\n![Mail](mailto:test@example.com)\n\n<script>window.__xss = true;</script><img src="x" onerror="window.__xss=true">';
  const { container } = render(<AgentMarkdown content={md} />);
  const images = container.querySelectorAll("img");
  expect(images).toHaveLength(1);
  expect(images[0]?.getAttribute("src")).toBe("https://example.com/chart.png");
  expect(screen.getByText("[Bad]")).toBeTruthy();
  expect(screen.getByText("[Mail]")).toBeTruthy();
  expect(container.querySelector("script")).toBeNull();
}

async function assertCodeBlockCopySuccess() {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
  stubClipboard(writeText);
  const md =
    "Run `xguru status` first.\n\n```ts\nconst views = 420;\nconsole.log(views);\n```\n\n```\nplain fenced block\n```";
  const { unmount } = render(<AgentMarkdown content={md} />);
  expect(screen.getByText("xguru status").tagName).toBe("CODE");
  expect(screen.getAllByTestId("agent-markdown-codeblock")).toHaveLength(2);
  expect(screen.getByText("ts")).toBeTruthy();
  expect(getActiveAgentEntries(agent).every((entry) => Boolean(entry.label))).toBe(true);
  const buttons = screen.getAllByRole("button", { name: "Copy" });
  await act(async () => {
    fireEvent.click(requireElement(buttons[0]));
    await Promise.resolve();
  });
  expect(writeText).toHaveBeenCalledWith("const views = 420;\nconsole.log(views);");
  expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copied" }));
    await Promise.resolve();
  });
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  await act(async () => {
    fireEvent.click(requireElement(buttons[1]));
    await Promise.resolve();
  });
  expect(writeText).toHaveBeenLastCalledWith("plain fenced block");
  unmount();
}

async function assertCodeBlockCopyFailure() {
  const writeText = vi
    .fn<(text: string) => Promise<void>>()
    .mockRejectedValue(new Error("Clipboard denied"));
  stubClipboard(writeText);
  render(<AgentMarkdown content={"```bash\nxguru today\n```"} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await Promise.resolve();
  });
  expect(screen.getByRole("button", { name: "Copy failed" })).toBeTruthy();
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
}

function assertSafeAndBlockedLinks() {
  const md = [
    "[X Playbook](https://x.com/MaximLevoshin)",
    "[Local Docs](http://localhost:3000/docs)",
    "[Email](mailto:hi@example.com)",
    "[Bad JS](javascript:alert(1))",
    "[Bad Data](data:text/html,<h1>x</h1>)",
  ].join(" · ");
  render(<AgentMarkdown content={md} />);
  const httpsLink = screen.getByRole("link", { name: "X Playbook" });
  expect(httpsLink.getAttribute("href")).toBe("https://x.com/MaximLevoshin");
  expect(httpsLink.getAttribute("target")).toBe("_blank");
  expect(httpsLink.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getByRole("link", { name: "Local Docs" }).getAttribute("target")).toBe("_blank");
  expect(screen.getByRole("link", { name: "Email" }).getAttribute("target")).toBeNull();
  expect(screen.queryByRole("link", { name: "Bad JS" })).toBeNull();
  expect(screen.getByText("Bad JS").tagName).toBe("SPAN");
  expect(screen.queryByRole("link", { name: "Bad Data" })).toBeNull();
}

function assertDesktopLinkBridge() {
  const openExternalAuthUrl = vi.fn<(url: string) => Promise<void>>().mockResolvedValue();
  Object.defineProperty(window, "xguruDesktop", {
    configurable: true,
    value: { isDesktop: true, openExternalAuthUrl },
  });
  const { container } = render(
    <AgentMarkdown content="[Guide](https://example.com/guide) [Local](http://localhost:3000)" />,
  );
  const httpsClick = new MouseEvent("click", { bubbles: true, cancelable: true });
  screen.getByRole("link", { name: "Guide" }).dispatchEvent(httpsClick);
  expect(httpsClick.defaultPrevented).toBe(true);
  expect(openExternalAuthUrl).toHaveBeenCalledWith("https://example.com/guide");
  let sawDefaultNotPrevented = false;
  container.addEventListener("click", (event) => {
    sawDefaultNotPrevented = !event.defaultPrevented;
    event.preventDefault();
  });
  const httpClick = new MouseEvent("click", { bubbles: true, cancelable: true });
  screen.getByRole("link", { name: "Local" }).dispatchEvent(httpClick);
  expect(sawDefaultNotPrevented).toBe(true);
  expect(openExternalAuthUrl).toHaveBeenCalledTimes(1);
}

function assertStreamingAndTranscriptIntegration() {
  const { rerender } = render(<AgentMarkdown content="## Hook Audit\n\n**Unclosed bold" />);
  for (const chunk of [
    "## Hook Audit\n\n**Bold** with `unclosed",
    "## Hook Audit\n\n```ts\nconst ratio = 0.042;",
    "## Hook Audit\n\n| Metric | Value |\n| ---",
    "## Hook Audit\n\n| Metric | Value |\n| --- | --- |\n| Views | 1,240 |\n\n[Draft](https://x.com",
  ]) {
    rerender(<AgentMarkdown content={chunk} />);
    expect(screen.getByTestId("agent-markdown")).toBeTruthy();
  }
  expect(screen.getByText("1,240")).toBeTruthy();
}

function assertTranscriptRoleRendering() {
  const messages: readonly TranscriptMessage[] = [
    {
      id: "u-1",
      role: "user",
      text: "**Keep raw** `user` text",
      thinking: "",
      toolCalls: [],
      isStreaming: false,
      errorMessage: null,
    },
    {
      id: "a-1",
      role: "assistant",
      text: "### Hook Rewrite\n\nUse **concrete numbers** in Line 1.",
      thinking: "",
      toolCalls: [],
      isStreaming: false,
      errorMessage: null,
    },
  ];
  render(
    <AgentTranscriptList
      disableActions={false}
      isLoadingSession={false}
      messages={messages}
      onNavigateSettings={vi.fn<() => void>()}
      onRunQuickAction={vi.fn<() => void>()}
      quickActions={[]}
    />,
  );
  expect(screen.getByTestId("agent-message-user").querySelector("strong")).toBeNull();
  expect(screen.getByTestId("agent-message-user").textContent).toContain(
    "**Keep raw** `user` text",
  );
  const assistantMsg = screen.getByTestId("agent-message-assistant");
  expect(assistantMsg.querySelector('[data-testid="agent-markdown"]')).toBeTruthy();
  expect(assistantMsg.querySelector("strong")?.textContent).toBe("concrete numbers");
}

function assertUrlSanitization() {
  expect(sanitizeMarkdownUrl("https://x.com/MaximLevoshin")).toBe("https://x.com/MaximLevoshin");
  expect(sanitizeMarkdownUrl("  http://localhost:3000/today  ")).toBe(
    "http://localhost:3000/today",
  );
  expect(sanitizeMarkdownUrl("mailto:founder@example.com")).toBe("mailto:founder@example.com");
  expect(sanitizeMarkdownUrl("javascript:alert(1)")).toBeNull();
  expect(sanitizeMarkdownUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
  expect(sanitizeMarkdownUrl("/relative")).toBeNull();
  expect(sanitizeMarkdownUrl("   ")).toBeNull();
}

describe("AgentMarkdown renderer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: originalClipboard });
    Object.defineProperty(window, "xguruDesktop", { configurable: true, value: undefined });
    vi.restoreAllMocks();
  });

  it("sanitizes allowed URL schemes and handles missing code block nodes", () => {
    assertUrlSanitization();
    expect(extractCodeBlockData()).toEqual({ code: "", language: null });
  });

  it("renders headings, formatting, lists, tables, and safe images", () => {
    assertHeadingsAndFormatting();
    cleanup();
    assertListsAndTables();
    cleanup();
    assertImagesAndRawHtmlSafety();
    expect(screen.getByTestId("agent-markdown")).toBeTruthy();
  });

  it("copies fenced code blocks with Copied and failure feedback", async () => {
    await assertCodeBlockCopySuccess();
    cleanup();
    await assertCodeBlockCopyFailure();
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
  });

  it("enforces safe links, desktop bridge, streaming, and transcript split", () => {
    assertSafeAndBlockedLinks();
    cleanup();
    assertDesktopLinkBridge();
    cleanup();
    assertStreamingAndTranscriptIntegration();
    cleanup();
    assertTranscriptRoleRendering();
    expect(screen.getByTestId("agent-message-assistant")).toBeTruthy();
  });
});
