// /api: HTTP / API client. Data model (requests, folders, collections, environments, history), the workspace kept
// in this browser (localStorage, never sent to duvoux.net), {{variables}} and the URL ⇄ query parameters sync.

export interface KV { k: string; v: string; on: boolean; secret?: boolean; desc?: string }
/** a multipart part: text, or a file chosen in the page (its bytes stay in memory, never in the workspace) */
export interface Part extends KV { file?: boolean; fname?: string; ctype?: string; fid?: string }
export type BodyMode = 'none' | 'json' | 'text' | 'xml' | 'form' | 'multipart' | 'graphql';
export interface Body { mode: BodyMode; raw: string; form: KV[]; parts: Part[]; gqlVars?: string }
export type AuthType = 'inherit' | 'none' | 'bearer' | 'basic' | 'apikey' | 'sigv4';
export interface Auth {
  type: AuthType;
  token?: string; prefix?: string;
  user?: string; pass?: string;
  key?: string; value?: string; in?: 'header' | 'query';
  accessKey?: string; secretKey?: string; sessionToken?: string; region?: string; service?: string;
}
export interface Settings { timeout: number; follow: boolean; verify: boolean }
export interface Req {
  kind: 'req'; id: string; name: string; method: string; url: string;
  params: KV[]; headers: KV[]; body: Body; auth: Auth; settings?: Partial<Settings>; doc?: string;
}
export interface Folder { kind: 'folder'; id: string; name: string; items: Item[]; auth?: Auth; open?: boolean; doc?: string }
export type Item = Req | Folder;
export interface Collection { id: string; name: string; items: Item[]; vars: KV[]; auth: Auth; open?: boolean; doc?: string }
export interface Env { id: string; name: string; vars: KV[] }
export interface HistoryEntry { at: number; req: Req; status: number; ms: number; size: number; via: 'bridge' | 'direct' | 'demo'; error?: string }
export interface Workspace {
  v: 1; collections: Collection[]; envs: Env[]; activeEnv: string; globals: KV[]; history: HistoryEntry[];
  /** the request in the editor, and where it was saved from (collection id + item id) */
  draft?: Req; draftFrom?: { col: string; id: string } | null;
}

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
export const HISTORY_MAX = 200;
const KEY = 'api-workspace';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const newBody = (): Body => ({ mode: 'none', raw: '', form: [], parts: [] });
export const newReq = (p: Partial<Req> = {}): Req => ({
  kind: 'req', id: uid(), name: p.name ?? '', method: 'GET', url: '', params: [], headers: [], body: newBody(),
  auth: { type: 'inherit' }, ...p,
});
export const newCollection = (name: string, p: Partial<Collection> = {}): Collection =>
  ({ id: uid(), name, items: [], vars: [], auth: { type: 'none' }, open: true, ...p });
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function emptyWorkspace(): Workspace {
  const demo = newCollection('demo · httpbin', {
    vars: [{ k: 'base_url', v: 'https://httpbin.org', on: true }],
    items: [
      newReq({ name: 'GET with parameters', url: '{{base_url}}/get?q=hello&lang=fr', params: [{ k: 'q', v: 'hello', on: true }, { k: 'lang', v: 'fr', on: true }] }),
      newReq({ name: 'POST JSON', method: 'POST', url: '{{base_url}}/post', headers: [],
        body: { ...newBody(), mode: 'json', raw: '{\n  "id": "{{$uuid}}",\n  "at": "{{$isoTimestamp}}",\n  "items": [1, 2, 3]\n}' } }),
      newReq({ name: 'Bearer token', url: '{{base_url}}/bearer', auth: { type: 'bearer', token: '{{token}}' } }),
      newReq({ name: 'Basic auth', url: '{{base_url}}/basic-auth/alice/s3cret', auth: { type: 'basic', user: 'alice', pass: 's3cret' } }),
      { kind: 'folder', id: uid(), name: 'responses', open: false, items: [
        newReq({ name: 'HTML page', url: '{{base_url}}/html' }),
        newReq({ name: 'redirects ×3', url: '{{base_url}}/redirect/3' }),
        newReq({ name: 'gzip', url: '{{base_url}}/gzip' }),
        newReq({ name: 'image', url: '{{base_url}}/image/png' }),
        newReq({ name: 'status 418', url: '{{base_url}}/status/418' }),
        newReq({ name: 'cookies (bridge: Set-Cookie readable)', url: '{{base_url}}/cookies/set?session=abc123' }),
      ] },
    ],
  });
  return {
    v: 1, collections: [demo], history: [],
    envs: [{ id: uid(), name: 'demo', vars: [{ k: 'token', v: 'my-secret-token', on: true, secret: true }] }],
    activeEnv: '', globals: [],
  };
}

export function loadWorkspace(): Workspace {
  try {
    const w = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (w && w.v === 1 && Array.isArray(w.collections)) return { ...emptyWorkspace(), ...w };
  } catch { /* fresh start */ }
  const w = emptyWorkspace();
  w.activeEnv = w.envs[0].id;
  return w;
}
let quotaWarned = false;
export function saveWorkspace(w: Workspace, onQuota?: () => void) {
  try { localStorage.setItem(KEY, JSON.stringify(w)); } catch {
    // full: drop the oldest half of the history and try again
    w.history = w.history.slice(0, Math.floor(w.history.length / 2));
    try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { if (!quotaWarned) { quotaWarned = true; onQuota?.(); } }
  }
}

// ── tree helpers ──
export function walk(items: Item[], f: (it: Item, parent: Item[], path: Folder[]) => void, path: Folder[] = []) {
  for (const it of items) {
    f(it, items, path);
    if (it.kind === 'folder') walk(it.items, f, [...path, it]);
  }
}
export function findItem(w: Workspace, colId: string, id: string): { col: Collection; item: Item; parent: Item[]; path: Folder[] } | null {
  const col = w.collections.find((c) => c.id === colId);
  if (!col) return null;
  let out: { col: Collection; item: Item; parent: Item[]; path: Folder[] } | null = null;
  walk(col.items, (item, parent, path) => { if (!out && item.id === id) out = { col, item, parent, path }; });
  return out;
}
export const countReqs = (items: Item[]) => { let n = 0; walk(items, (i) => { if (i.kind === 'req') n++; }); return n; };

// ── variables ──
export const VAR_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
export interface Scope { vars: Map<string, { v: string; secret: boolean; from: string }> }

/** globals < collection < environment, as in the other API clients */
export function scopeOf(w: Workspace, col?: Collection | null): Scope {
  const vars = new Map<string, { v: string; secret: boolean; from: string }>();
  const add = (list: KV[] | undefined, from: string) => { for (const x of list ?? []) if (x.on && x.k) vars.set(x.k, { v: x.v, secret: !!x.secret, from }); };
  add(w.globals, 'globals');
  if (col) add(col.vars, col.name);
  const env = w.envs.find((e) => e.id === w.activeEnv);
  if (env) add(env.vars, env.name);
  return { vars };
}
const rnd = (n: number) => Math.floor(Math.random() * n);
function dynamic(name: string): string | null {
  switch (name) {
    case '$guid': case '$uuid': case '$randomUUID': return crypto.randomUUID();
    case '$timestamp': return String(Math.floor(Date.now() / 1000));
    case '$isoTimestamp': return new Date().toISOString();
    case '$randomInt': return String(rnd(1001));
    case '$randomHex': return crypto.getRandomValues(new Uint8Array(8)).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
    case '$randomEmail': return `user${rnd(100000)}@example.com`;
    case '$randomBoolean': return String(Math.random() < 0.5);
    default: return null;
  }
}
/** {{name}} → value; unknown names are left as they are and reported; secrets: the values to mask on display */
export function resolve(s: string, scope: Scope, missing?: Set<string>, secrets?: Set<string>, depth = 0): string {
  if (!s || !s.includes('{{')) return s;
  return s.replace(VAR_RE, (m, name: string) => {
    const d = name.startsWith('$') ? dynamic(name) : null;
    if (d !== null) return d;
    const x = scope.vars.get(name);
    if (!x) { missing?.add(name); return m; }
    const v = depth < 5 ? resolve(x.v, scope, missing, secrets, depth + 1) : x.v;
    if (x.secret && v) secrets?.add(v);
    return v;
  });
}
/** a text with every known secret value replaced by •••• */
export function mask(s: string, secrets: Set<string>): string {
  let out = s;
  for (const v of [...secrets].filter((x) => x.length >= 3).sort((a, b) => b.length - a.length)) out = out.split(v).join('••••');
  return out;
}

// ── URL ⇄ params ──
/** the query of a URL that may hold {{vars}} (no URL parsing: it may not be a valid URL yet) */
export function splitUrl(url: string): { base: string; query: string; hash: string } {
  const h = url.indexOf('#');
  const hash = h >= 0 ? url.slice(h) : '';
  const rest = h >= 0 ? url.slice(0, h) : url;
  const q = rest.indexOf('?');
  return q >= 0 ? { base: rest.slice(0, q), query: rest.slice(q + 1), hash } : { base: rest, query: '', hash };
}
const dec = (s: string) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
const encQ = (s: string) => s.split(/(\{\{[^{}]*\}\})/).map((p, i) => (i % 2 ? p : encodeURIComponent(p).replace(/%20/g, '+').replace(/%2C/gi, ',').replace(/%3A/gi, ':').replace(/%2F/gi, '/').replace(/%40/gi, '@'))).join('');
export function paramsFromUrl(url: string, old: KV[]): KV[] {
  const { query } = splitUrl(url);
  const on: KV[] = query ? query.split('&').filter(Boolean).map((p) => {
    const i = p.indexOf('=');
    const k = dec(i >= 0 ? p.slice(0, i) : p), v = i >= 0 ? dec(p.slice(i + 1)) : '';
    const prev = old.find((o) => o.on && o.k === k);
    return { k, v, on: true, ...(prev?.desc ? { desc: prev.desc } : {}) };
  }) : [];
  // disabled parameters are not in the URL: keep them in the table
  return [...on, ...old.filter((o) => !o.on)];
}
export function urlWithParams(url: string, params: KV[]): string {
  const { base, hash } = splitUrl(url);
  const q = params.filter((p) => p.on && p.k).map((p) => encQ(p.k) + (p.v !== '' ? '=' + encQ(p.v) : '')).join('&');
  return base + (q ? '?' + q : '') + hash;
}

// ── encodings ──
export const utf8 = new TextEncoder();
export const fromUtf8 = new TextDecoder();
export function b64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const b64utf8 = (s: string) => b64(utf8.encode(s));
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}
export const fmtMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);
export const ctypeOf = (mode: BodyMode): string =>
  ({ json: 'application/json', graphql: 'application/json', xml: 'application/xml', text: 'text/plain', form: 'application/x-www-form-urlencoded', multipart: 'multipart/form-data', none: '' }[mode]);
