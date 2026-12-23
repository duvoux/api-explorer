// Full-screen mode shared by the open-data spheres and maps: the view fills the screen, a side
// panel (a bottom sheet on phones) holds group chips, a list that follows the selection on the
// view, and the tool's own detail card. The tool's view block and detail element are moved into
// the overlay while it is open, then put back: their listeners and state are untouched.
// A view plugs in through an FsSource (sphereSource below; the fuel map has its own).
// Native fullscreen is used when the browser allows it (needs a click); otherwise, and for a
// shared link with ?fs=1, the overlay covers the window.

import { SphereGraph, type SphereItem, type Selection } from './sphereGraph';

export type Lang = 'fr' | 'en' | 'es';

export interface FsRow {
  primary: string;
  secondary?: string;
  /** Right-aligned figure (price, score, distance…) */
  value?: string;
  valueClass?: string;
  /** Dot colour (default: the item's colour) */
  color?: string;
}

/** What the panel needs from a view (sphere, map…) */
export interface FsItem { id: string; group: string; color?: string; data?: unknown }
export interface FsSource {
  /** Element filling the view block; the button shows only while it is visible */
  view: HTMLElement;
  /** Nothing to show yet (data not loaded) */
  ready(): boolean;
  items(): FsItem[];
  groups(): { name: string; count: number; color: string | null }[];
  /** Selected item and/or group */
  selection(): { group: string | null; id: string | null } | null;
  focusItem(id: string): void;
  focusGroup(name: string): void;
  clear(): void;
  setHover(id: string | null): void;
  /** kind 'data' = new items (also used to auto-open a shared ?fs=1 link) */
  onChange(cb: (kind: 'select' | 'data') => void): void;
  /** Corner of the open button (default top right) */
  buttonPos?: string;
}

export function sphereSource(canvas: HTMLCanvasElement): FsSource {
  const s = () => SphereGraph.of(canvas);
  return {
    view: canvas,
    ready: () => !!s(),
    items: () => s()?.items ?? [],
    groups: () => s()?.groups ?? [],
    selection: () => {
      const sel: Selection = s()?.selection ?? null;
      if (!sel) return null;
      return sel.kind === 'item' ? { group: sel.item.group, id: sel.item.id } : { group: sel.group, id: null };
    },
    focusItem: (id) => s()?.focusItem(id),
    focusGroup: (g) => s()?.focusGroup(g),
    clear: () => s()?.clearSelection(),
    setHover: (id) => s()?.setHover(id),
    onChange: (cb) => {
      canvas.addEventListener('sphereselect', () => cb('select'));
      canvas.addEventListener('spheredata', () => cb('data'));
    },
  };
}

export interface FsOptions {
  canvas: HTMLCanvasElement;
  /** The tool's detail card for the selected item */
  detail: HTMLElement;
  lang: Lang;
  row: (it: SphereItem) => FsRow;
  /** List order (default: sphere order) */
  sort?: (a: SphereItem, b: SphereItem) => number;
  /** Panel title (default: the canvas aria-label) */
  title?: () => string;
  /** What the list is ordered by, e.g. "moins chères d'abord" */
  order?: () => string;
  /** URL flag, distinct when a page has several spheres */
  param?: string;
  /** Prefix rows with their rank in the list (default true) */
  numbered?: boolean;
}

const L = {
  fr: { open: 'Plein écran', close: 'Quitter le plein écran', all: 'Tout', native: 'Plein écran natif', sheet: 'Agrandir ou réduire le panneau', more: (n: number) => `… et ${n} de plus (choisissez un groupe)` },
  en: { open: 'Full screen', close: 'Exit full screen', all: 'All', native: 'Native full screen', sheet: 'Expand or collapse the panel', more: (n: number) => `… and ${n} more (pick a group)` },
  es: { open: 'Pantalla completa', close: 'Salir de pantalla completa', all: 'Todo', native: 'Pantalla completa nativa', sheet: 'Ampliar o reducir el panel', more: (n: number) => `… y ${n} más (elija un grupo)` },
};

const MAX_ROWS = 400;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function sphereFullscreen(o: FsOptions) {
  const { canvas, ...rest } = o;
  return fullscreenPanel({ ...rest, source: sphereSource(canvas), row: o.row as (it: FsItem) => FsRow, sort: o.sort as ((a: FsItem, b: FsItem) => number) | undefined });
}

export interface FsPanelOptions extends Omit<FsOptions, 'canvas' | 'row' | 'sort'> {
  source: FsSource;
  row: (it: FsItem) => FsRow;
  sort?: (a: FsItem, b: FsItem) => number;
}

export function fullscreenPanel(o: FsPanelOptions) {
  const T = L[o.lang];
  const src = o.source;
  const view = src.view;
  const param = o.param ?? 'fs';
  const stage = view.parentElement as HTMLElement;
  const nf = new Intl.NumberFormat(o.lang);

  // ── Open button, in the corner of the sphere, only while the canvas is visible ──
  const openBtn = el('button', `absolute ${src.buttonPos ?? 'top-2 right-2'} z-20 border border-terminal-green/40 bg-black/60 text-terminal-green hover:bg-terminal-green/15 rounded px-2 py-0.5 font-mono text-xs`, `⛶ ${T.open}`);
  openBtn.type = 'button';
  openBtn.addEventListener('click', () => open(true));
  stage.append(openBtn);
  const syncBtn = () => { openBtn.hidden = view.hidden || isOpen; };
  new MutationObserver(syncBtn).observe(view, { attributes: true, attributeFilter: ['hidden'] });

  // ── Overlay ──
  const overlay = el('div', 'fixed inset-0 z-[70] bg-terminal-bg flex flex-col md:flex-row');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  const stageSlot = el('div', 'relative flex-1 min-h-0 min-w-0');
  const panel = el('aside', 'sfs-panel flex flex-col min-h-0 h-[45vh] md:h-auto md:w-[26rem] border-t md:border-t-0 md:border-l border-terminal-green/20 text-xs font-mono transition-[height]');
  const head = el('div', 'flex items-center gap-2 p-2 border-b border-terminal-green/20');
  const sheetBtn = el('button', 'md:hidden text-terminal-green px-1', '↕');
  sheetBtn.type = 'button';
  sheetBtn.title = T.sheet;
  sheetBtn.setAttribute('aria-label', T.sheet);
  const titleEl = el('p', 'flex-1 min-w-0 truncate text-terminal-green font-bold');
  const countEl = el('span', 'text-terminal-dim whitespace-nowrap');
  const nativeBtn = el('button', 'border border-terminal-green/40 text-terminal-green hover:bg-terminal-green/10 rounded px-1.5', '⛶');
  nativeBtn.type = 'button';
  nativeBtn.title = T.native;
  nativeBtn.setAttribute('aria-label', T.native);
  const closeBtn = el('button', 'border border-terminal-green/40 text-terminal-green hover:bg-terminal-green/10 rounded px-1.5', '✕');
  closeBtn.type = 'button';
  closeBtn.title = T.close;
  closeBtn.setAttribute('aria-label', T.close);
  head.append(sheetBtn, titleEl, countEl, nativeBtn, closeBtn);
  const chips = el('div', 'flex flex-wrap gap-1 p-2 max-h-28 overflow-y-auto border-b border-terminal-green/20');
  const body = el('div', 'flex-1 min-h-0 overflow-y-auto');
  const detailSlot = el('div', 'p-2');
  const orderEl = el('p', 'px-2 pt-1 text-terminal-dim');
  const list = el('ol', 'p-1 pb-4');
  list.setAttribute('role', 'listbox');
  body.append(detailSlot, orderEl, list);
  panel.append(head, chips, body);
  overlay.append(stageSlot, panel);

  let isOpen = false;
  let native = false;
  let rowIds: string[] = [];
  const stageMark = document.createComment('sphere');
  const detailMark = document.createComment('detail');
  let saved = { canvas: '', stage: '', body: '' };

  sheetBtn.addEventListener('click', () => {
    panel.classList.toggle('h-[45vh]');
    panel.classList.toggle('h-[85vh]');
  });
  closeBtn.addEventListener('click', () => close());
  nativeBtn.addEventListener('click', () => {
    overlay.requestFullscreen?.().then(() => { native = true; nativeBtn.hidden = true; }).catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    if (isOpen && native && document.fullscreenElement !== overlay) close();
  });
  // Escape: first clears the selection, then leaves (native fullscreen exits on its own)
  overlay.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (src.selection()) src.clear();
    else close();
  }, true);

  function setUrl(on: boolean) {
    const url = new URL(location.href);
    if (on) url.searchParams.set(param, '1');
    else url.searchParams.delete(param);
    history.replaceState(history.state, '', url);
  }

  function open(wantNative: boolean) {
    if (isOpen || !src.ready()) return;
    isOpen = true;
    syncBtn();
    saved = { canvas: view.style.cssText, stage: stage.style.cssText, body: document.body.style.overflow };
    stage.before(stageMark);
    stageSlot.append(stage);
    stage.style.height = '100%';
    stage.style.border = '0';
    view.style.height = '100%';
    view.style.minHeight = '0';
    o.detail.before(detailMark);
    detailSlot.append(o.detail);
    document.body.append(overlay);
    document.body.style.overflow = 'hidden';
    native = false;
    nativeBtn.hidden = !document.fullscreenEnabled;
    if (wantNative && document.fullscreenEnabled) {
      overlay.requestFullscreen().then(() => { native = true; nativeBtn.hidden = true; }).catch(() => {});
    }
    setUrl(true);
    render();
    view.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    if (document.fullscreenElement === overlay) document.exitFullscreen().catch(() => {});
    native = false;
    stageMark.replaceWith(stage);
    detailMark.replaceWith(o.detail);
    view.style.cssText = saved.canvas;
    stage.style.cssText = saved.stage;
    document.body.style.overflow = saved.body;
    overlay.remove();
    setUrl(false);
    syncBtn();
    openBtn.focus({ preventScroll: true });
  }

  function chip(label: string, count: number, color: string | null, active: boolean, onClick: () => void) {
    const b = el('button', `flex items-center gap-1 rounded border px-1.5 py-0.5 ${active ? 'border-terminal-green bg-terminal-green/15 text-terminal-green' : 'border-terminal-green/20 text-terminal-white hover:bg-terminal-green/10'}`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(active));
    if (color) {
      const dot = el('span', 'inline-block w-2 h-2 rounded-full shrink-0');
      dot.style.background = color;
      b.append(dot);
    }
    b.append(el('span', 'max-w-[11rem] truncate', label), el('span', 'text-terminal-dim', nf.format(count)));
    b.addEventListener('click', onClick);
    return b;
  }

  function render() {
    if (!isOpen || !src.ready()) return;
    const sel = src.selection();
    const group = sel?.group ?? null;
    const selId = sel?.id ?? null;
    const all = src.items();
    const items = (group ? all.filter((it) => it.group === group) : all.slice());
    if (o.sort) items.sort(o.sort);

    titleEl.textContent = o.title?.() ?? view.getAttribute('aria-label') ?? '';
    countEl.textContent = `${nf.format(items.length)} / ${nf.format(all.length)}`;
    chips.replaceChildren(
      chip(T.all, all.length, null, !group, () => src.clear()),
      ...src.groups().map((g) => chip(g.name, g.count, g.color, g.name === group, () => src.focusGroup(g.name))),
    );
    // The tool's own card lists a group's members: the panel list does it here
    detailSlot.hidden = !selId;
    orderEl.textContent = [group, o.order?.()].filter(Boolean).join(' — ');

    rowIds = items.slice(0, MAX_ROWS).map((it) => it.id);
    list.replaceChildren(...items.slice(0, MAX_ROWS).map((it, i) => {
      const r = o.row(it);
      const active = it.id === selId;
      const li = el('li');
      const b = el('button', `w-full grid grid-cols-[auto_1fr_auto] items-center gap-2 text-left px-1.5 py-1 rounded ${active ? 'bg-terminal-green/15 ring-1 ring-terminal-green/60' : 'hover:bg-terminal-green/10'}`);
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(active));
      b.dataset.id = it.id;
      const dot = el('span', 'inline-block w-2 h-2 rounded-full');
      dot.style.background = r.color ?? it.color ?? '#9ca3af';
      const txt = el('span', 'min-w-0');
      txt.append(el('span', 'block truncate text-terminal-white', o.numbered === false ? r.primary : `${i + 1}. ${r.primary}`));
      if (r.secondary) txt.append(el('span', 'block truncate text-terminal-dim', r.secondary));
      b.append(dot, txt, el('span', `whitespace-nowrap ${r.valueClass ?? 'text-terminal-yellow'}`, r.value ?? ''));
      b.addEventListener('click', () => src.focusItem(it.id));
      b.addEventListener('mouseenter', () => src.setHover(it.id));
      b.addEventListener('mouseleave', () => src.setHover(null));
      li.append(b);
      return li;
    }));
    if (items.length > MAX_ROWS) list.append(el('li', 'px-2 py-1 text-terminal-dim', T.more(items.length - MAX_ROWS)));
    if (selId) list.querySelector<HTMLElement>(`[data-id="${CSS.escape(selId)}"]`)?.scrollIntoView({ block: 'nearest' });
    else body.scrollTop = 0;
  }

  // ↑/↓ walk the list and select on the sphere
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const cur = (document.activeElement as HTMLElement | null)?.dataset.id;
    const i = cur ? rowIds.indexOf(cur) : -1;
    const next = rowIds[Math.max(0, Math.min(rowIds.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (!next) return;
    e.preventDefault();
    src.focusItem(next);
    list.querySelector<HTMLElement>(`[data-id="${CSS.escape(next)}"]`)?.focus();
  });

  // New data: refresh the panel; a shared link with ?fs=1 opens the overlay once the view is there
  let firstData = true;
  src.onChange((kind) => {
    if (kind === 'select') { render(); return; }
    if (firstData && new URLSearchParams(location.search).get(param) === '1' && !view.hidden) {
      firstData = false;
      setTimeout(() => open(false), 0);
      return;
    }
    firstData = false;
    render();
  });
  syncBtn();

  return { open: () => open(true), close, get isOpen() { return isOpen; } };
}
