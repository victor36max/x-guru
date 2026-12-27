import { memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  MarkdownCheckbox,
  MarkdownCodeBlock,
  MarkdownImage,
  MarkdownLink,
} from "./agent-markdown-blocks";
import { extractCodeBlockData, markdownUrlTransform } from "./agent-markdown-helpers";

const REMARK_PLUGINS = [remarkGfm];

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <h1 className="mt-4 mb-1.5 text-[17px] font-bold leading-[1.3] tracking-[-0.015em] text-white first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-3.5 mb-1.5 border-b border-[#24345e] pb-1 text-[15px] font-bold leading-[1.35] tracking-[-0.01em] text-white first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-3 mb-1 text-[14px] font-bold leading-[1.35] text-[#f8fafc] first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-2.5 mb-1 text-[13px] font-bold tracking-[0.02em] text-[#dbe4f5] first:mt-0">
      {children}
    </h4>
  ),
  h5: ({ children }) => (
    <h5 className="mt-2 mb-1 text-[12.5px] font-bold text-[#dbe4f5] first:mt-0">{children}</h5>
  ),
  h6: ({ children }) => (
    <h6 className="mt-2 mb-1 text-[12px] font-semibold text-[#94a3b8] first:mt-0">{children}</h6>
  ),
  p: ({ children }) => <p className="my-0 leading-[1.6] text-[#f8fafc]">{children}</p>,
  strong: ({ children }) => <strong className="font-bold text-white">{children}</strong>,
  em: ({ children }) => <em className="italic text-[#dbe4f5]">{children}</em>,
  del: ({ children }) => (
    <del className="text-[#94a3b8] line-through decoration-[#94a3b8]">{children}</del>
  ),
  hr: () => <hr className="my-3 border-0 border-t border-[#24345e]" />,
  ul: ({ children, className }) => {
    const isTaskList = className !== undefined && className.includes("contains-task-list");
    return (
      <ul
        className={
          isTaskList
            ? "my-1.5 list-none space-y-1 pl-1 text-[#f8fafc] [&_ol]:mt-1 [&_ul]:mt-1"
            : "my-1.5 list-disc space-y-1 pl-5 text-[#f8fafc] marker:text-[#93c5fd] [&_ol]:mt-1 [&_ol]:mb-0 [&_ul]:mt-1 [&_ul]:mb-0"
        }
      >
        {children}
      </ul>
    );
  },
  ol: ({ children }) => (
    <ol className="my-1.5 list-decimal space-y-1 pl-5 text-[#f8fafc] marker:font-semibold marker:text-[#93c5fd] [&_ol]:mt-1 [&_ol]:mb-0 [&_ul]:mt-1 [&_ul]:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-[1.55] [&>p+p]:mt-1.5">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 space-y-1.5 border-l-2 border-[#1e5bff] bg-[#080e24] px-3 py-2 text-[13px] leading-[1.55] text-[#dbe4f5]">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="my-2 w-full max-w-full overflow-x-auto rounded-[6px] border border-[#24345e] bg-[#080e24]">
      <table className="tnum w-full border-collapse text-left text-[12.5px] leading-[1.45]">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-[#080e24] text-[#dbe4f5]">{children}</thead>,
  tbody: ({ children }) => (
    <tbody className="divide-y divide-[#24345e] bg-[#111b3e]/60">{children}</tbody>
  ),
  tr: ({ children }) => <tr className="border-b border-[#24345e] last:border-b-0">{children}</tr>,
  th: ({ children, style }) => (
    <th
      className="border-r border-b border-[#24345e] bg-[#080e24] px-2.5 py-2 text-[11.5px] font-bold tracking-[0.03em] whitespace-nowrap text-[#dbe4f5] last:border-r-0"
      style={style}
    >
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td
      className="tnum border-r border-[#24345e] px-2.5 py-2 align-top text-[#f8fafc] last:border-r-0"
      style={style}
    >
      {children}
    </td>
  ),
  pre: ({ node }) => {
    const { code, language } = extractCodeBlockData(node);
    return <MarkdownCodeBlock code={code} language={language} />;
  },
  code: ({ children }) => (
    <code className="rounded-[4px] border border-[#24345e] bg-[#080e24] px-1.5 py-0.5 font-mono text-[12px] text-[#bfdbfe]">
      {children}
    </code>
  ),
  a: ({ children, href }) => <MarkdownLink href={href}>{children}</MarkdownLink>,
  img: ({ alt, src }) => <MarkdownImage alt={alt} src={src} />,
  input: ({ checked, type }) => <MarkdownCheckbox checked={checked} type={type} />,
};

export interface AgentMarkdownProps {
  readonly content: string;
}

export const AgentMarkdown = memo(function AgentMarkdown({ content }: AgentMarkdownProps) {
  return (
    <div
      className="min-w-0 max-w-[70ch] space-y-2.5 break-words text-[13.5px] leading-[1.6] text-[#f8fafc]"
      data-testid="agent-markdown"
    >
      <Markdown
        components={MARKDOWN_COMPONENTS}
        remarkPlugins={REMARK_PLUGINS}
        urlTransform={markdownUrlTransform}
      >
        {content}
      </Markdown>
    </div>
  );
});
