// The control-room look of the technical tools, for what their scripts draw: the emoji and symbols of the terminal look
// become line icons (the character stays in the text, for copies, tests and screen readers), state colours for canvases,
// long help texts folded. In the terminal look nothing here does anything.

/** The redesigned look is on (chosen before the page is painted; switching looks loads the page again) */
export const LOOK = typeof document !== 'undefined' && document.documentElement.matches('.topic-theme[data-redone]');

const P: Record<string, string> = {
  lock: 'M5 9h10v8H5V9ZM7 9V6.500a3 3 0 0 1 6 0V9',
  screen: 'M3 4h14v9H3V4ZM7 17h6M10 13v4',
  trail: 'M10 5v5l3 2M4 10a6 6 0 1 1 1.800 4.300M4 16v-3h3',
  key: 'M9.500 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9.500 10H17v3M13.500 10v2.500',
  tag: 'M3 4h7l7 7-6 6-8-7V4ZM6.500 7.500v.100',
  bolt: 'M11 3 5 11h4.500L9 17l6-8h-4.500L11 3Z',
  trash: 'M4 6h12M8 6V4h4v2M5.500 6l.800 11h7.400l.800-11M8.500 9v5M11.500 9v5',
  globe: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM3 10h14M10 3c4 4 4 10 0 14M10 3c-4 4-4 10 0 14',
  ban: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM5.200 5.200l9.600 9.600',
  shield: 'm10 3 6 2v5c0 3.500-2.500 6-6 7.500C6.500 16 4 13.500 4 10V5l6-2Z',
  book: 'M10 5.500C8 4 5.500 4 3 4.500v11c2.500-.500 5-.500 7 1 2-1.500 4.500-1.500 7-1v-11c-2.500-.500-5-.500-7 1ZM10 5.500v11',
  wheel: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM10 2v16M3 6l14 8M17 6 3 14',
  person: 'M10 3.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM4 17c0-3.500 2.500-5.500 6-5.500s6 2 6 5.500',
  pencil: 'M4 16l.800-3.500L13 4.300l2.700 2.700-8.200 8.200L4 16ZM11.500 6l2.700 2.700',
  warn: 'M10 3.500 17.500 16h-15L10 3.500ZM10 8.500v3.500M10 14v.100',
  check: 'm4 10.500 4 4 8-9',
  cross: 'm5 5 10 10M15 5 5 15',
  path: 'M4 5.500h4M12 10h4M4 14.500h4M8 5.500c3 0 1 4.500 4 4.500M8 14.500c3 0 1-4.500 4-4.500',
  cloud: 'M6 15.500a3.500 3.500 0 0 1-.300-7A4.500 4.500 0 0 1 14.300 8a3.800 3.800 0 0 1-.300 7.500H6Z',
  refresh: 'M16 10a6 6 0 1 1-1.800-4.300M16 3.500v3h-3',
  play: 'M7 4.500 15 10l-8 5.500v-11Z',
  stop: 'M5.500 5.500h9v9h-9v-9Z',
  pause: 'M7 4.500v11M13 4.500v11',
  search: 'M9 3.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11ZM13 13l4 4',
  copy: 'M7 7h9v9H7V7ZM4 13V4h9',
  plus: 'M4 4h12v12H4V4ZM10 7v6M7 10h6',
  minus: 'M4 4h12v12H4V4ZM7 10h6',
  lines: 'M5 3h7l3 3v11H5V3ZM8 9h4M8 12h4',
  reach: 'M3 7h13M13 4l3 3-3 3M17 13H4M7 10l-3 3 3 3',
  updown: 'M7 16V4M4 7l3-3 3 3M13 4v12M10 13l3 3 3-3',
  home: 'm3 10 7-6 7 6M5 8.500V16h10V8.500',
  full: 'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4',
  net: 'm10 2.800 6.200 3.600v7.200L10 17.200l-6.200-3.600V6.400L10 2.800Z',
  wave: 'M3 10c2-4 4-4 7 0s5 4 7 0',
  moon: 'M15.500 12A6.500 6.500 0 0 1 8 4.500a6 6 0 1 0 7.500 7.500Z',
  sun: 'M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10 2.500v2M10 15.500v2M2.500 10h2M15.500 10h2M4.700 4.700l1.400 1.400M13.900 13.900l1.400 1.400M15.300 4.700l-1.400 1.400M6.100 13.900l-1.400 1.400',
  half: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 3v14M13 5v10',
  up: 'm5 12 5-5 5 5',
  down: 'm5 8 5 5 5-5',
  picture: 'M3 4h14v12H3V4ZM3 13.500l4-4 3.500 3.500 2.500-2 4 3.500M13 7.500v.100',
  frame: 'M4 4h12v12H4V4ZM8 8h4v4H8V8Z',
  info: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 9v4.500M10 6.500v.100',
};
const G: Record<string, string> = {
  '🔒': 'lock', '🔐': 'lock', '🖥': 'screen', '🕵': 'trail', '🪪': 'key', '🏷': 'tag', '⚡': 'bolt', '🗑': 'trash', '🌍': 'globe', '🌐': 'globe', '⛔': 'ban',
  '🛡': 'shield', '⛨': 'shield', '📖': 'book', '☸': 'wheel', '👥': 'person', '👤': 'person', '✎': 'pencil', '⚠': 'warn', '✔': 'check', '✓': 'check', '✖': 'cross',
  '✕': 'cross', '✗': 'cross', '⛓': 'path', '☁': 'cloud', '↻': 'refresh', '⟳': 'refresh', '↺': 'refresh', '▶': 'play', '■': 'stop', '⏸': 'pause', '⌕': 'search',
  '⧉': 'copy', '⊞': 'plus', '⊟': 'minus', '≡': 'lines', '⇄': 'reach', '⇅': 'updown', '⌂': 'home', '⛶': 'full', '⬡': 'net', '≋': 'wave', '☽': 'moon', '☀': 'sun',
  '◐': 'half', '▴': 'up', '▾': 'down', 'ⓘ': 'info', '🖼': 'picture', '▣': 'frame',
};
const RE = new RegExp(`(${Object.keys(G).join('|')})\\uFE0F?`, 'gu');
/** what holds text of the visitor's own systems, or that a script writes character by character */
const SKIP = 'pre, code, textarea, script, style, svg, .lk-g, .xterm, [contenteditable], [data-raw]';
const NS = 'http://www.w3.org/2000/svg';

function icon(ch: string): HTMLElement {
  const s = document.createElement('span');
  s.className = 'lk-g';
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  svg.append(Object.assign(document.createElementNS(NS, 'path')));
  svg.firstElementChild!.setAttribute('d', P[G[ch]]);
  const i = document.createElement('i');
  i.textContent = ch;
  s.append(svg, i);
  return s;
}

function draw(node: Node) {
  const texts: Text[] = [];
  if (node.nodeType === Node.TEXT_NODE) texts.push(node as Text);
  else if (node.nodeType === Node.ELEMENT_NODE) {
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) texts.push(w.currentNode as Text);
  }
  for (const t of texts) {
    const el = t.parentElement;
    const found = [...t.data.matchAll(RE)];
    if (!el || !found.length || el.closest(SKIP)) continue;
    // a list of choices only shows characters
    if (el.closest('option')) { t.data = t.data.replace(RE, '').trimStart(); continue; }
    const out = document.createDocumentFragment();
    let at = 0;
    for (const m of found) {
      if (m.index! > at) out.append(t.data.slice(at, m.index));
      out.append(icon(m[1]));
      at = m.index! + m[0].length;
    }
    if (at < t.data.length) out.append(t.data.slice(at));
    t.replaceWith(out);
  }
}

/** Draws the symbols of this part of the page as icons, now and as its content changes */
export function drawIcons(root: HTMLElement | null) {
  if (!LOOK || !root) return;
  draw(root);
  new MutationObserver((list) => {
    for (const m of list) if (m.type === 'characterData') draw(m.target); else m.addedNodes.forEach(draw);
  }).observe(root, { childList: true, subtree: true, characterData: true });
}

/** Colours of the states on a canvas: those of the look, readable on its background */
export type LookState = 'ok' | 'warn' | 'bad' | 'pending' | 'done' | 'term';
const DARK: Record<LookState, string> = { ok: '#c8f560', warn: '#ffcf5c', bad: '#ff8a5c', pending: '#8fd8e8', done: '#8f9995', term: '#6b7571' };
const LIGHT: Record<LookState, string> = { ok: '#5c9411', warn: '#a87000', bad: '#c8420f', pending: '#0e7f99', done: '#7b8781', term: '#a3ada8' };
export function lightNow(): boolean {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'light' : matchMedia('(prefers-color-scheme: light)').matches;
}
/** the terminal look's own colours, or the look's (always the dark ones on a stage that stays dark) */
export function stateColors(terminal: Record<LookState, string>, stage = false): Record<LookState, string> {
  return !LOOK ? terminal : !stage && lightNow() ? LIGHT : DARK;
}

/** Help text kept for those who ask: folded under a word in this look, as it is in the terminal look */
const HELP = { fr: 'Aide', en: 'Help', es: 'Ayuda' };
export function fold(el: HTMLElement | null, lang: string, label = HELP[lang as keyof typeof HELP] ?? HELP.fr) {
  if (!LOOK || !el) return;
  const d = document.createElement('details');
  d.className = 'lk-help';
  const s = document.createElement('summary');
  s.textContent = label;
  el.replaceWith(d);
  d.append(s, el);
}
