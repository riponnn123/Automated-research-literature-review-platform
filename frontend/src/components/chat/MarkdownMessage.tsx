import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { useState } from 'react'
import { ClipboardIcon, CheckIcon } from '@heroicons/react/24/outline'

/* ── Copy button for code blocks ─────────────────────────────────── */
function CopyButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }
  return (
    <button
      onClick={copy}
      title="Copy code"
      className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium
                 text-slate-400 hover:text-white hover:bg-white/10
                 transition-all duration-150"
    >
      {copied
        ? <><CheckIcon className="w-3 h-3 text-emerald-400" /><span className="text-emerald-400">Copied</span></>
        : <><ClipboardIcon className="w-3 h-3" /><span>Copy</span></>}
    </button>
  )
}

/* ── Main renderer ───────────────────────────────────────────────── */
const components: Components = {
  /* Paragraphs */
  p({ children }) {
    return (
      <p className="mb-3 last:mb-0 leading-7 text-[0.875rem]">
        {children}
      </p>
    )
  },

  /* Headings */
  h1({ children }) {
    return <h1 className="text-base font-bold mb-2 mt-5 first:mt-0 text-slate-900 dark:text-slate-50">{children}</h1>
  },
  h2({ children }) {
    return <h2 className="text-sm font-bold mb-2 mt-4 first:mt-0 text-slate-900 dark:text-slate-50">{children}</h2>
  },
  h3({ children }) {
    return <h3 className="text-sm font-semibold mb-1.5 mt-3 first:mt-0 text-slate-800 dark:text-slate-100">{children}</h3>
  },

  /* Lists */
  ul({ children }) {
    return (
      <ul className="mb-3 last:mb-0 pl-5 space-y-1.5
                     [&>li]:relative [&>li]:pl-3
                     [&>li]:before:absolute [&>li]:before:left-[-0.6rem] [&>li]:before:top-[0.6rem]
                     [&>li]:before:w-1.5 [&>li]:before:h-1.5
                     [&>li]:before:rounded-full [&>li]:before:bg-violet-400 [&>li]:before:dark:bg-violet-500">
        {children}
      </ul>
    )
  },
  ol({ children }) {
    return (
      <ol className="mb-3 last:mb-0 pl-5 space-y-1.5 list-decimal list-outside">
        {children}
      </ol>
    )
  },
  li({ children }) {
    return (
      <li className="text-[0.875rem] leading-7 text-slate-700 dark:text-slate-200">
        {children}
      </li>
    )
  },

  /* Inline code */
  code({ className, children, ...props }) {
    const match = /language-(\w+)/.exec(className || '')
    const raw   = String(children).replace(/\n$/, '')

    /* Fenced code block with language tag */
    if (match) {
      return (
        <div className="my-3 rounded-xl overflow-hidden border border-slate-700/60">
          {/* Header bar */}
          <div className="flex items-center justify-between px-4 py-2
                          bg-[#1a1d2e] border-b border-slate-700/60">
            <span className="text-[10px] font-mono font-semibold text-slate-400 uppercase tracking-wider">
              {match[1]}
            </span>
            <CopyButton code={raw} />
          </div>
          <SyntaxHighlighter
            language={match[1]}
            style={oneDark}
            PreTag="div"
            customStyle={{
              margin: 0,
              borderRadius: 0,
              fontSize: '0.78rem',
              lineHeight: '1.6',
              padding: '1rem',
              background: '#0d0f1a',
            }}
            showLineNumbers={raw.split('\n').length > 4}
            lineNumberStyle={{ color: '#4b5563', minWidth: '2rem', paddingRight: '1rem' }}
          >
            {raw}
          </SyntaxHighlighter>
        </div>
      )
    }

    /* Unfenced code block (inside <pre> but no language) */
    if (className === undefined && raw.includes('\n')) {
      return (
        <div className="my-3 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between px-4 py-2
                          bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-400">code</span>
            <CopyButton code={raw} />
          </div>
          <pre className="bg-slate-50 dark:bg-slate-900 p-4 overflow-x-auto
                          text-[0.78rem] leading-relaxed font-mono text-slate-700 dark:text-slate-200">
            {raw}
          </pre>
        </div>
      )
    }

    /* True inline code */
    return (
      <code
        className="px-1.5 py-0.5 mx-0.5 rounded-md
                   bg-slate-200 dark:bg-slate-700/80
                   text-violet-700 dark:text-violet-300
                   font-mono text-[0.82em] font-medium"
        {...props}
      >
        {children}
      </code>
    )
  },

  /* Suppress default <pre> wrapper — our code component handles it */
  pre({ children }) {
    return <>{children}</>
  },

  /* Blockquote */
  blockquote({ children }) {
    return (
      <blockquote className="pl-4 border-l-[3px] border-violet-400 dark:border-violet-500
                             my-3 text-slate-500 dark:text-slate-400 italic text-sm leading-relaxed">
        {children}
      </blockquote>
    )
  },

  /* Emphasis */
  strong({ children }) {
    return (
      <strong className="font-semibold text-slate-900 dark:text-slate-50">
        {children}
      </strong>
    )
  },
  em({ children }) {
    return <em className="italic text-slate-600 dark:text-slate-300">{children}</em>
  },

  /* Links */
  a({ href, children }) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-violet-600 dark:text-violet-400 font-medium
                   underline underline-offset-2 decoration-violet-300 dark:decoration-violet-700
                   hover:decoration-violet-500 transition-colors"
      >
        {children}
      </a>
    )
  },

  /* Horizontal rule */
  hr() {
    return <hr className="my-4 border-slate-200 dark:border-slate-700" />
  },

  /* Tables (from remark-gfm) */
  table({ children }) {
    return (
      <div className="overflow-x-auto my-4 rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="min-w-full text-xs divide-y divide-slate-200 dark:divide-slate-700">
          {children}
        </table>
      </div>
    )
  },
  thead({ children }) {
    return (
      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
        {children}
      </thead>
    )
  },
  tbody({ children }) {
    return (
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
        {children}
      </tbody>
    )
  },
  th({ children }) {
    return (
      <th className="px-4 py-2.5 text-left font-semibold text-[11px] uppercase tracking-wide">
        {children}
      </th>
    )
  },
  td({ children }) {
    return (
      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300 leading-relaxed">
        {children}
      </td>
    )
  },
}

/* ── Exported component ──────────────────────────────────────────── */
export function MarkdownMessage({ content }: { content: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  )
}
