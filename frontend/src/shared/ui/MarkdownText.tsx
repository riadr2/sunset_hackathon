import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

export function MarkdownText({ content, className = "" }: { content: string; className?: string }) {
  return (
    <div className={`space-y-2 leading-relaxed ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          p: ({ children }) => <p className="leading-relaxed whitespace-pre-line last:mb-0">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
          em: ({ children }) => <em className="italic text-teal-100">{children}</em>,
          ul: ({ children }) => <ul className="list-disc ps-5 space-y-1 text-white/90">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal ps-5 space-y-1 text-white/90">{children}</ol>,
          li: ({ children }) => <li className="leading-snug">{children}</li>,
          h1: ({ children }) => <h3 className="text-sm font-bold text-white pt-1">{children}</h3>,
          h2: ({ children }) => <h3 className="text-sm font-bold text-white pt-1">{children}</h3>,
          h3: ({ children }) => <h4 className="text-xs font-bold uppercase tracking-wider text-teal-200 pt-1">{children}</h4>,
          code: ({ children }) => (
            <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px] text-teal-200">{children}</code>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-s-2 border-teal-300/60 ps-3 italic text-white/80">{children}</blockquote>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-lg border border-white/15 bg-black/25 my-1.5">
              <table className="w-full text-start text-xs">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="border-b border-white/15 px-2.5 py-1.5 font-semibold text-teal-200">{children}</th>,
          td: ({ children }) => <td className="border-b border-white/10 px-2.5 py-1.5 text-white/85">{children}</td>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
