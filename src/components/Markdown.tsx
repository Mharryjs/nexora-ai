import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function inlineNodes(text: string, key: string): React.ReactNode[] {
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))/g;
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const token = match[0];
    const k = `${key}-${i++}`;
    if (token.startsWith('`')) out.push(<code key={k}>{token.slice(1, -1)}</code>);
    else if (token.startsWith('**')) out.push(<strong key={k} className="font-semibold text-white">{inlineNodes(token.slice(2, -2), k)}</strong>);
    else if (token.startsWith('*')) out.push(<em key={k}>{inlineNodes(token.slice(1, -1), k)}</em>);
    else {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const href = m?.[2] || '#';
      const safe = /^(https?:|mailto:)/i.test(href);
      out.push(safe ? <a key={k} href={href} target="_blank" rel="noreferrer">{m?.[1]}</a> : <span key={k}>{m?.[1]}</span>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-3 overflow-hidden rounded-[14px] border border-white/8 bg-[#0d0d12]">
      <div className="flex items-center justify-between px-3 py-1.5 text-[11px] uppercase tracking-wider text-white/35">
        <span>{lang || 'code'}</span>
        <button
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-white/55 hover:bg-white/5 hover:text-white"
          onClick={() => {
            navigator.clipboard.writeText(code).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1400);
            }).catch(() => {});
          }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="!m-0 !rounded-none !border-0"><code>{code.replace(/\n$/, '')}</code></pre>
    </div>
  );
}

export default function Markdown({ text }: { text: string }) {
  const parts = text.split(/```/);
  const blocks: React.ReactNode[] = [];
  parts.forEach((part, idx) => {
    if (idx % 2 === 1) {
      const nl = part.indexOf('\n');
      const lang = nl === -1 ? part.trim() : part.slice(0, nl).trim();
      const code = nl === -1 ? '' : part.slice(nl + 1);
      blocks.push(<CodeBlock key={`c-${idx}`} code={code} lang={lang} />);
      return;
    }
    const lines = part.split('\n');
    let list: { type: 'ul' | 'ol'; items: string[] } | null = null;
    const flush = () => {
      if (!list) return;
      const items = list.items;
      const type = list.type;
      blocks.push(type === 'ul'
        ? <ul key={`u-${idx}-${blocks.length}`}>{items.map((it, i) => <li key={i}>{inlineNodes(it, `li-${idx}-${i}`)}</li>)}</ul>
        : <ol key={`o-${idx}-${blocks.length}`}>{items.map((it, i) => <li key={i}>{inlineNodes(it, `ol-${idx}-${i}`)}</li>)}</ol>);
      list = null;
    };
    lines.forEach((line, li) => {
      const ul = line.match(/^\s*[-*]\s+(.*)/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
      if (ul || ol) {
        const type = ul ? 'ul' : 'ol';
        if (!list || list.type !== type) { flush(); list = { type, items: [] }; }
        list.items.push((ul || ol)![1]);
        return;
      }
      flush();
      if (!line.trim()) return;
      if (line.startsWith('### ')) blocks.push(<h3 key={`h-${idx}-${li}`}>{inlineNodes(line.slice(4), `h3-${idx}-${li}`)}</h3>);
      else if (line.startsWith('## ')) blocks.push(<h2 key={`h-${idx}-${li}`}>{inlineNodes(line.slice(3), `h2-${idx}-${li}`)}</h2>);
      else if (line.startsWith('# ')) blocks.push(<h1 key={`h-${idx}-${li}`}>{inlineNodes(line.slice(2), `h1-${idx}-${li}`)}</h1>);
      else if (line.startsWith('> ')) blocks.push(<blockquote key={`q-${idx}-${li}`}>{inlineNodes(line.slice(2), `q-${idx}-${li}`)}</blockquote>);
      else if (line.trim() === '---') blocks.push(<hr key={`hr-${idx}-${li}`} />);
      else blocks.push(<p key={`p-${idx}-${li}`}>{inlineNodes(line, `p-${idx}-${li}`)}</p>);
    });
    flush();
  });
  return <div className="md-body">{blocks}</div>;
}
