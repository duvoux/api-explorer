// /api: how an answer is shown. JSON pretty-printed and coloured (with a fallback when it does not parse), a path
// filter (.items[0].name, .items[].id), XML / HTML indented, images, a hex dump for the rest.
import { escapeHtml, fromUtf8 } from './apiModel';

export type Kind = 'json' | 'xml' | 'html' | 'image' | 'text' | 'binary';

export function kindOf(ctype: string, body: Uint8Array): Kind {
  const ct = ctype.toLowerCase();
  if (ct.startsWith('image/')) return 'image';
  if (/[/+]json\b/.test(ct)) return 'json';
  if (ct.includes('html')) return 'html';
  if (/[/+]xml\b/.test(ct)) return 'xml';
  const head = fromUtf8.decode(body.subarray(0, 512)).trimStart();
  if (looksBinary(body)) return 'binary';
  if (/^[[{]/.test(head)) return 'json';
  if (/^<!doctype html|^<html/i.test(head)) return 'html';
  if (/^<\?xml|^<[a-z]/i.test(head)) return 'xml';
  return 'text';
}
export function looksBinary(b: Uint8Array): boolean {
  const n = Math.min(b.length, 1024);
  let bad = 0;
  for (let i = 0; i < n; i++) { const c = b[i]; if (c === 0) return true; if (c < 9 || (c > 13 && c < 32)) bad++; }
  return n > 0 && bad / n > 0.1;
}

/** coloured, indented JSON */
export function jsonHtml(v: unknown, ind = 0): string {
  const pad = '  '.repeat(ind);
  if (v === null) return '<span class="j-null">null</span>';
  if (typeof v === 'string') return `<span class="j-str">${escapeHtml(JSON.stringify(v))}</span>`;
  if (typeof v === 'number') return `<span class="j-num">${v}</span>`;
  if (typeof v === 'boolean') return `<span class="j-bool">${v}</span>`;
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    return `[<span class="j-n">${v.length}</span>\n${v.map((x) => pad + '  ' + jsonHtml(x, ind + 1)).join(',\n')}\n${pad}]`;
  }
  const e = Object.entries(v as Record<string, unknown>);
  if (!e.length) return '{}';
  return `{\n${e.map(([k, x]) => `${pad}  <span class="j-key">${escapeHtml(JSON.stringify(k))}</span>: ${jsonHtml(x, ind + 1)}`).join(',\n')}\n${pad}}`;
}

/** .a.b[0].c, .items[].name, ["key with space"], [-1]: a small path filter for JSON answers */
export function jsonPath(v: unknown, path: string): unknown {
  const p = path.trim().replace(/^\$/, '');
  if (!p || p === '.') return v;
  const toks: (string | number | '*')[] = [];
  const re = /\.([A-Za-z_$][\w$-]*)|\[(-?\d+)\]|\[\]|\[\*\]|\[(["'])(.*?)\3\]|\.\*/gy;
  let m: RegExpExecArray | null;
  let last = 0;
  while ((m = re.exec(p))) {
    if (m[1] !== undefined) toks.push(m[1]);
    else if (m[2] !== undefined) toks.push(parseInt(m[2], 10));
    else if (m[4] !== undefined) toks.push(m[4]);
    else toks.push('*');
    last = re.lastIndex;
  }
  if (last !== p.length) throw new Error(`filter: cannot read "${p.slice(last)}"`);
  let cur: unknown[] = [v], spread = false;
  for (const t of toks) {
    const next: unknown[] = [];
    for (const c of cur) {
      if (t === '*') { if (Array.isArray(c)) next.push(...c); else if (c && typeof c === 'object') next.push(...Object.values(c)); spread = true; continue; }
      if (typeof t === 'number') { if (Array.isArray(c)) { const x = c[t < 0 ? c.length + t : t]; if (x !== undefined) next.push(x); } continue; }
      if (c && typeof c === 'object' && t in (c as object)) next.push((c as Record<string, unknown>)[t]);
    }
    cur = next;
  }
  return spread ? cur : cur[0];
}

/** XML / HTML indented one tag per line (the text inside is kept as it is) */
export function prettyMarkup(s: string): string {
  const toks = s.replace(/>\s+</g, '><').match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]+>|[^<]+/g) ?? [];
  let ind = 0;
  const out: string[] = [];
  const VOID = /^<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b/i;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (/^<\//.test(t)) { ind = Math.max(0, ind - 1); out.push('  '.repeat(ind) + t); continue; }
    if (/^<[^!?]/.test(t) && !/\/>$/.test(t) && !VOID.test(t)) {
      // <a>text</a> on one line
      if (toks[i + 1] && !toks[i + 1].startsWith('<') && toks[i + 2]?.startsWith('</')) { out.push('  '.repeat(ind) + t + toks[i + 1] + toks[i + 2]); i += 2; continue; }
      out.push('  '.repeat(ind) + t); ind++; continue;
    }
    out.push('  '.repeat(ind) + t.trim());
  }
  return out.filter((l) => l.trim()).join('\n');
}

export function hexDump(b: Uint8Array, max = 4096): string {
  const lines: string[] = [];
  for (let o = 0; o < Math.min(b.length, max); o += 16) {
    const row = b.subarray(o, Math.min(o + 16, b.length));
    const hex = [...row].map((x) => x.toString(16).padStart(2, '0')).join(' ').padEnd(47);
    const asc = [...row].map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : '.')).join('');
    lines.push(`${o.toString(16).padStart(8, '0')}  ${hex}  ${asc}`);
  }
  if (b.length > max) lines.push(`… ${b.length - max} more bytes`);
  return lines.join('\n');
}

/** colour of a status; st-2 … st-5: its class for the control-room look */
export const statusClass = (s: number) => `st-${Math.floor(s / 100)} ` + (s >= 500 ? 'text-terminal-red' : s >= 400 ? 'text-terminal-yellow' : s >= 300 ? 'text-terminal-cyan' : s >= 200 ? 'text-terminal-green' : 'text-terminal-gray');
