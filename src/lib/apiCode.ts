// /api, control-room look: a request body coloured as it is typed (JSON, XML, text; {{variables}} stand out). A
// highlighted <pre> lies under the transparent textarea: same font, same box, no wrapping, scroll kept in step.
import { escapeHtml } from './apiModel';

const RE = /(\{\{[^{}]*\}\})|("(?:[^"\\\n]|\\.)*"?)(\s*:)?|(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|\b(true|false|null)\b/gi;
const vars = (s: string) => escapeHtml(s).replace(/\{\{[^{}]*\}\}/g, (m) => `<span class="j-var">${m}</span>`);
export function highlightBody(text: string): string {
  let out = '', last = 0;
  for (const m of text.matchAll(RE)) {
    out += escapeHtml(text.slice(last, m.index));
    out += m[1] ? vars(m[1]) : m[2] ? `<span class="${m[3] ? 'j-key' : 'j-str'}">${vars(m[2])}</span>${m[3] ?? ''}` : `<span class="${m[4] ? 'j-num' : 'j-bool'}">${escapeHtml(m[0])}</span>`;
    last = m.index! + m[0].length;
  }
  return out + escapeHtml(text.slice(last)) + '\n';
}
export function codeBox(ta: HTMLTextAreaElement) {
  const box = document.createElement('div');
  box.className = 'api-ed';
  const pre = document.createElement('pre');
  pre.setAttribute('aria-hidden', 'true');
  ta.replaceWith(box);
  ta.wrap = 'off';
  box.append(pre, ta);
  const sync = () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; };
  const paint = () => { pre.innerHTML = highlightBody(ta.value); sync(); };
  ta.addEventListener('input', paint);
  ta.addEventListener('scroll', sync);
  paint();
}
