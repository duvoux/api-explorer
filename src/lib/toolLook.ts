// Icons and labels of /db and /api in the control-room look. The terminal look uses characters and emoji as icons
// (▶ 🔒 ⇩): g() and label() give them back unchanged there, and a line icon in the other look.

/** The control-room look is on (read once: switching looks loads the page again) */
export const LOOK = document.documentElement.matches('.topic-theme[data-redone]');

const P = {
  play: 'M7 4.5 15 10l-8 5.5v-11Z', stop: 'M6 6h8v8H6z', plus: 'M10 4.5v11M4.5 10h11', x: 'm5.5 5.5 9 9M14.5 5.5l-9 9', check: 'm4.5 10.5 3.5 3.5 7.5-8',
  lock: 'M5.5 9h9v7h-9V9ZM7.5 9V6.5a2.5 2.5 0 0 1 5 0V9', unlock: 'M5.5 9h9v7h-9V9ZM7.5 9V6.5a2.5 2.5 0 0 1 4.8-1',
  search: 'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4ZM12.7 12.7 16 16', down: 'M10 3.5v9M6.5 9.5 10 13l3.5-3.5M4 16.5h12', up: 'M10 13V4M6.5 7.5 10 4l3.5 3.5M4 16.5h12',
  save: 'M4 4h9.5L16 6.5V16H4V4ZM7 4v4h5V4M7 16v-4h6v4', copy: 'M7.5 7.5h8v8h-8v-8ZM12.5 7.5v-3h-8v8h3', edit: 'm4 16 .8-3.5L13 4.3l2.7 2.7-8.2 8.2L4 16Z',
  eye: 'M2.5 10C4.5 6.5 7 5 10 5s5.5 1.5 7.5 5c-2 3.5-4.5 5-7.5 5s-5.5-1.5-7.5-5ZM10 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z', clip: 'm14.5 9.5-5 5a3 3 0 0 1-4.3-4.3l6-6a2 2 0 0 1 2.9 2.9l-5.8 5.8',
  folder: 'M3 5h5l1.5 2H17v9H3V5Z', gear: 'M4 6h7M15 6h1M4 14h1M9 14h7M13 4v4M7 12v4', globe: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM3 10h14M10 3c4 4 4 10 0 14M10 3c-4 4-4 10 0 14',
  warn: 'm10 3.5 7 12.5H3l7-12.5ZM10 8.5v3.5M10 14v.1', clock: 'M10 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM10 6.5V10l2.5 1.5', reload: 'M15.5 8A6 6 0 1 0 16 11.5M16 4v4h-4',
  table: 'M3.5 4.5h13v11h-13v-11ZM3.5 8h13M8 8v7.5', view: 'M3.5 4.5h13v11h-13v-11ZM10 4.5v11', db: 'M4 5.5C4 4 7 3 10 3s6 1 6 2.5S13 8 10 8 4 7 4 5.5ZM4 5.5v9C4 16 7 17 10 17s6-1 6-2.5v-9M4 10c0 1.5 3 2.5 6 2.5s6-1 6-2.5',
  bolt: 'M11 3 5 11.5h4.5L9 17l6-8.5h-4.5L11 3Z', key: 'M7 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10 10h7v3M14 10v2', link: 'M6 14 14 6M8 6h6v6', code: 'M7 6 3 10l4 4M13 6l4 4-4 4', plug: 'M3 7h13M13 4l3 3-3 3M17 13H4M7 10l-3 3 3 3',
  back: 'M16 10H4M8.5 5.5 4 10l4.5 4.5', into: 'M16 10H4M8.5 5.5 4 10l4.5 4.5M16 5v10', undo: 'M4 8h8a4 4 0 0 1 0 8H8M7.5 4.5 4 8l3.5 3.5', home: 'M3.5 9.5 10 4l6.5 5.5M5.5 8.5V16h9V8.5', full: 'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4',
  more: 'M5 10h.01M10 10h.01M15 10h.01', dot: 'M10 9.99v.02', info: 'M10 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM10 9.5V13M10 7v.1', graph: 'M5 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM15 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM10 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM6 7l3.2 6M14 7l-3.2 6M6.5 5.5h7',
  text: 'M4 5.5h12M10 5.5V15', braces: 'M8 4C5 4 7.5 9.5 4.5 10 7.5 10.5 5 16 8 16M12 4c3 0 .5 5.5 3.5 6-3 .5-.5 6-3.5 6',
};
export type IconName = keyof typeof P;
export const icon = (name: IconName, size = 16) =>
  `<svg class="lk-ico" viewBox="0 0 20 20" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name]}"/></svg>`;

const OF: Record<string, IconName> = {
  '▶': 'play', '■': 'stop', '+': 'plus', '＋': 'plus', '✕': 'x', '✗': 'x', '✓': 'check', '🔒': 'lock', '🔓': 'unlock', '⌕': 'search', '⇩': 'down', '⤓': 'down', '↧': 'down', '⇧': 'up', '↥': 'up',
  '💾': 'save', '⧉': 'copy', '✎': 'edit', '👁': 'eye', '📎': 'clip', '📁': 'folder', '⚙': 'gear', '🌐': 'globe', '⚠': 'warn', '⏱': 'clock', '↻': 'reload', '▦': 'table', '◫': 'view', '🗄': 'db', '▤': 'view',
  '⚡': 'bolt', '🔑': 'key', '↗': 'link', '⌨': 'code', '⇄': 'plug', '←': 'back', '⇠': 'into', '↺': 'undo', '⌂': 'home', '⛶': 'full', '⋯': 'more', 'ⓘ': 'info', 'Aa': 'text', '{ }': 'braces', '{{ }}': 'braces',
};
/** A character used as an icon */
export const g = (ch: string) => (LOOK && OF[ch] ? icon(OF[ch]) : ch);
/** First letter in capital, in this look only */
export const cap = (s: string) => (LOOK ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** A text whose first character is an icon ("⇩ CSV"), as HTML */
export function label(text: string): string {
  if (!LOOK) return esc(text);
  const m = /^([^\p{L}\p{N}]+?)\s*(?=[\p{L}\p{N}]|$)/u.exec(text);
  const ch = m?.[1].trim() ?? '';
  return (OF[ch] ? icon(OF[ch]) : '') + `<span>${esc(cap(m ? text.slice(m[0].length) : text))}</span>`;
}
/** The buttons written in the page: their characters become icons too */
export function dress(root: HTMLElement) {
  if (LOOK) for (const b of root.querySelectorAll<HTMLElement>('button:not([data-raw])')) if (b.childElementCount === 0 && b.textContent) b.innerHTML = label(b.textContent.trim());
}
