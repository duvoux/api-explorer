// Explorer pages (<main data-explorer>): a "collapse header" button that folds the title and intro away,
// a full-screen mode (whole window, no width limit, browser full screen when allowed), and the main viewports
// (sphere/3D canvases, maps, tables, lists declared with a vh height) sized to what is left of the window.
// Components need no change: their tall vh boxes are found by their classes or inline style.

import { label, type Sign } from './signs';

type Lang = 'fr' | 'en' | 'es';
const L = {
  fr: { fold: 'réduire l’en-tête', unfold: 'en-tête', full: 'plein écran', exit: 'quitter le plein écran', dark: 'sombre', light: 'clair', auto: 'auto', theme: 'Changer de thème' },
  en: { fold: 'collapse header', unfold: 'header', full: 'full screen', exit: 'exit full screen', dark: 'dark', light: 'light', auto: 'auto', theme: 'Switch theme' },
  es: { fold: 'plegar el encabezado', unfold: 'encabezado', full: 'pantalla completa', exit: 'salir de pantalla completa', dark: 'oscuro', light: 'claro', auto: 'auto', theme: 'Cambiar de tema' },
};
const btn = 'text-xs border border-terminal-green/50 text-terminal-green hover:bg-terminal-green/10 px-3 py-1 rounded transition-colors';
/** below this, layouts stack and the components' own heights are kept */
const MIN_W = 768, MIN_H = 480;
/** only boxes declared this tall are main viewports (smaller ones are side panes, kept as they are) */
const MIN_VH = 40;
const GAP = 16;

interface Fit { el: HTMLElement; vh: number; mode: 'height' | 'max'; orig: string; origMax: string }

export function initExplorerChrome() {
  const main = document.querySelector<HTMLElement>('main[data-explorer]');
  if (!main) return;
  const lang = (['fr', 'en', 'es'].includes(document.documentElement.lang) ? document.documentElement.lang : 'fr') as Lang;
  const T = L[lang];
  const root = document.documentElement;
  const page = location.pathname.replace(/^\/(en|es)(?=\/)/, '').replace(/\/$/, '') || '/';
  const KEY = `explorer-fold:${page}`;

  // ── header: top row (← home … languages), then h1 and its intro paragraphs ──
  const top = main.firstElementChild as HTMLElement | null;
  const h1 = main.querySelector<HTMLElement>(':scope > h1') ?? main.querySelector<HTMLElement>('h1'); // some titles are written inside the page's scene
  const intro: HTMLElement[] = [];
  for (let e = h1?.nextElementSibling as HTMLElement | null; e && e.tagName === 'P'; e = e.nextElementSibling as HTMLElement | null) intro.push(e);
  const bar = top?.lastElementChild as HTMLElement | null;
  if (!top || !h1 || !bar) return;
  const title = document.createElement('span');
  title.className = 'text-terminal-green font-bold text-sm ml-3';
  title.innerHTML = h1.innerHTML; // with the parts one look or the other hides
  title.hidden = true;
  top.firstElementChild?.after(title);
  const fold = document.createElement('button');
  fold.type = 'button';
  fold.className = btn;
  const full = document.createElement('button');
  full.type = 'button';
  full.className = btn;
  bar.prepend(fold, full);

  // ── theme, where the page has no theme toggle of its own. Dark unless light was chosen; in the desktop apps
  // (<html data-app>) whatever the system's setting (a light desktop turned the whole explorer light); on a
  // page of the site: dark → light → auto (the system's), like the site's own toggle ──
  if (!document.getElementById('theme-toggle')) {
    const app = root.hasAttribute('data-app');
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = btn;
    tb.title = T.theme;
    // dark unless the visitor chose otherwise ('auto' follows the system, except in the desktop apps)
    type Th = 'light' | 'dark' | 'auto';
    const saved = (): Th => { const v = localStorage.getItem('theme'); return v === 'light' || v === 'auto' || v === 'dark' ? v : root.dataset.themeDefault === 'light' ? 'light' : 'dark'; };
    const apply = (t: Th) => {
      const eff = t === 'auto' ? (app ? 'dark' : null) : t;
      if (eff) root.setAttribute('data-theme', eff); else root.removeAttribute('data-theme');
      const [drawn, words]: [Sign, string] = t === 'auto' && !app ? ['half', T.auto] : eff === 'light' ? ['sun', T.light] : ['moon', T.dark];
      label(tb, drawn, words);
    };
    apply(saved());
    tb.addEventListener('click', () => {
      const cur = saved();
      const next: Th = app ? (cur === 'light' ? 'dark' : 'light') : cur === 'dark' ? 'light' : cur === 'light' ? 'auto' : 'dark';
      localStorage.setItem('theme', next);
      apply(next);
    });
    bar.prepend(tb);
  }
  bar.classList.add('flex-wrap', 'justify-end');

  let folded = localStorage.getItem(KEY) === '1';
  let isFull = false;
  const paint = () => {
    const hide = folded || isFull;
    h1.hidden = hide;
    for (const p of intro) p.hidden = hide;
    title.hidden = !hide;
    top.style.marginBottom = hide ? '0.5rem' : '';
    label(fold, folded ? 'down' : 'up', folded ? T.unfold : T.fold);
    fold.hidden = isFull;
    fold.setAttribute('aria-expanded', String(!folded));
    label(full, isFull ? 'cross' : 'full', isFull ? T.exit : T.full);
    root.classList.toggle('explorer-full', isFull);
    schedule();
  };
  fold.addEventListener('click', () => {
    folded = !folded;
    localStorage.setItem(KEY, folded ? '1' : '0');
    paint();
  });
  full.addEventListener('click', () => {
    if (isFull) {
      isFull = false;
      if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    } else {
      isFull = true;
      // browser full screen when allowed; otherwise the page still fills the window
      if (!document.fullscreenElement) root.requestFullscreen?.().catch(() => {});
      window.scrollTo(0, 0);
    }
    paint();
  });
  // Esc (or the browser's own exit) from the page's full screen leaves the mode. A view's own full screen
  // (3D stage, sphere overlay) opened on top of it can end all browser full screen at once (Esc): the page
  // mode is kept then, only the browser full screen is lost.
  let lastFs: Element | null = null;
  document.addEventListener('fullscreenchange', () => {
    const fs = document.fullscreenElement;
    if (!fs && lastFs === root && isFull) { lastFs = null; isFull = false; paint(); return; }
    lastFs = fs;
    schedule();
  });

  // ── viewports sized to the window ──
  const fits = new Map<HTMLElement, Fit>();
  const vhOf = (el: HTMLElement): { vh: number; max: boolean } | null => {
    const cls = typeof el.className === 'string' ? el.className : '';
    let m = /(?:^|\s)(?:lg:)?h-\[(\d+)vh\]/.exec(cls);
    if (m) return { vh: +m[1], max: false };
    m = /(?:^|\s)max-h-\[(\d+)vh\]/.exec(cls);
    if (m) return { vh: +m[1], max: true };
    const st = el.getAttribute('style') || '';
    m = /(?:^|;)\s*height:\s*(\d+)vh/.exec(st);
    if (m) return { vh: +m[1], max: false };
    m = /max-height:\s*(\d+)vh/.exec(st);
    if (m) return { vh: +m[1], max: true };
    return null;
  };
  const scan = () => {
    for (const el of main.querySelectorAll<HTMLElement>('[class*="vh]"], [style*="vh"]')) {
      if (fits.has(el)) continue;
      const d = vhOf(el);
      if (!d || d.vh < MIN_VH) continue;
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed' || pos === 'absolute') continue;
      // a table or a list follows its content (up to the window); canvases, maps, terminals, editors fill it
      const mode = d.max || el.tagName === 'UL' || el.querySelector(':scope > table') ? 'max' : 'height';
      fits.set(el, { el, vh: d.vh, mode, orig: el.style.height, origMax: el.style.maxHeight });
    }
  };
  /** Height of what follows the box in its component (status line, key hints…), so it stays on screen.
   *  Only what sits below the box counts (not a side panel), capped so a tall detail pane does not squash it. */
  const below = (el: HTMLElement, r: DOMRect): number => {
    let bottom = r.bottom;
    for (let a: HTMLElement | null = el; a && a !== main && a.parentElement; a = a.parentElement) {
      if (a.parentElement === main && a !== el) break;
      for (let s = a.nextElementSibling as HTMLElement | null; s; s = s.nextElementSibling as HTMLElement | null) {
        const sr = s.getBoundingClientRect();
        if (!sr.height || sr.top < r.bottom - 2) continue;
        if (getComputedStyle(s).position === 'absolute' || getComputedStyle(s).position === 'fixed') continue;
        bottom = Math.max(bottom, sr.bottom + parseFloat(getComputedStyle(s).marginBottom || '0'));
      }
      if (a.parentElement === main) break;
    }
    return Math.min(140, Math.max(0, bottom - r.bottom));
  };
  const restore = (f: Fit) => { f.el.style.height = f.orig; f.el.style.maxHeight = f.origMax; };
  const fit = () => {
    scan();
    const W = innerWidth, H = innerHeight;
    const fs = document.fullscreenElement;
    for (const f of fits.values()) {
      if (!f.el.isConnected) { fits.delete(f.el); continue; }
      // a component's own full screen (3D stage…) manages its sizes
      if (fs && fs !== root) continue;
      const r = f.el.getBoundingClientRect();
      if (!r.width && !r.height) continue; // hidden view
      if (W < MIN_W || H < MIN_H) { restore(f); continue; }
      const docTop = r.top + scrollY;
      if (docTop > H * 0.75) { restore(f); continue; } // below the first screen (detail panes…)
      // a viewport only grows (never below its own size, under a tall header or filters); a capped list stops at the window's bottom
      const left = Math.round(H - docTop - below(f.el, r) - GAP);
      const px = f.mode === 'height' ? Math.max(Math.round(H * f.vh / 100), left) : Math.max(left, 160);
      const v = `${px}px`;
      if (f.mode === 'height') {
        if (f.el.style.height !== v) f.el.style.height = v;
      } else {
        if (f.el.style.maxHeight !== v) f.el.style.maxHeight = v;
        if (f.el.style.height) f.el.style.height = '';
      }
    }
  };
  let queued = 0;
  function schedule() {
    if (queued) return;
    queued = requestAnimationFrame(() => { queued = 0; fit(); });
  }
  addEventListener('resize', schedule);
  // views shown or hidden, panels added: re-fit
  new MutationObserver(schedule).observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  new ResizeObserver(schedule).observe(main);
  paint();
}
