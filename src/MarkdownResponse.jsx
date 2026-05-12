import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import "katex/dist/katex.min.css";

function prepareMarkdown(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/(\S)\s+(#{2,6}\s+)/g, "$1\n\n$2");
}

export default function MarkdownResponse({ children }) {
  return (
    <div className="markdown-response">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ children: linkChildren, ...props }) => (
            <a {...props} target="_blank" rel="noreferrer">
              {linkChildren}
            </a>
          ),
        }}
      >
        {prepareMarkdown(children)}
      </ReactMarkdown>
    </div>
  );
}
