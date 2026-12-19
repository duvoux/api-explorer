// /api: turns the editor's request into bytes and headers (variables, auth, body, AWS SigV4), then sends it, either
// through the visitor's local bridge (public/api/api-bridge.py: any host, any header, the whole answer) or straight
// from the browser with fetch (CORS rules, forbidden headers, HTTPS only). WebSocket both ways too.
import { b64, b64utf8, ctypeOf, resolve, unb64, utf8, type Auth, type Folder, type Collection, type Req, type Scope } from './apiModel';
import { sigv4, guessAws } from './apiSigv4';
import type { Resolved } from './apiCurl';

// ── the bridge ──
export interface Bridge { base: string; token: string }
export interface BridgeInfo { version: string; store: string; maxBody: number; ws: boolean; python: string }
export class BridgeError extends Error { constructor(public status: number, message: string, public phase = '') { super(message); } }
const KEY = 'api-bridge';

/** the bridge from the link it prints (#bridge=…&token=…, then dropped from the URL), else this tab's last one */
export function loadBridge(): Bridge | null {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('bridge') && h.get('token')) {
    const b = { base: `http://${h.get('bridge')}`, token: h.get('token')! };
    sessionStorage.setItem(KEY, JSON.stringify(b));
    h.delete('bridge'); h.delete('token');
    history.replaceState(null, '', location.pathname + location.search + (h.toString() ? `#${h}` : ''));
    return b;
  }
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; }
}
export function saveBridge(b: Bridge | null) { if (b) sessionStorage.setItem(KEY, JSON.stringify(b)); else sessionStorage.removeItem(KEY); }
async function bfetch<T>(b: Bridge, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(b.base + path, {
      method: body === undefined ? 'GET' : 'POST', cache: 'no-store', signal,
      headers: { Authorization: `Bearer ${b.token}`, Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new BridgeError(0, 'bridge unreachable');
  }
  let data: any = null;
  try { data = await r.json(); } catch { /* empty */ }
  if (!r.ok) throw new BridgeError(r.status, data?.message ?? `HTTP ${r.status}`, data?.phase ?? '');
  return data as T;
}
export const bridgeInfo = (b: Bridge) => bfetch<BridgeInfo>(b, '/bridge');
export const loadStore = (b: Bridge) => bfetch<{ path: string; data: any }>(b, '/workspace');
export const saveStore = (b: Bridge, data: unknown) => bfetch<{ path: string }>(b, '/workspace', data);

// ── preparing a request ──
/** the auth that applies: the request's own, else the nearest folder's, else the collection's */
export function effectiveAuth(req: Req, path: Folder[], col: Collection | null): Auth {
  if (req.auth.type !== 'inherit') return req.auth;
  for (let i = path.length - 1; i >= 0; i--) if (path[i].auth && path[i].auth!.type !== 'inherit') return path[i].auth!;
  return col?.auth ?? { type: 'none' };
}

export interface Prepared {
  method: string; url: string; headers: [string, string][]; body: Uint8Array | null;
  /** for curl export (auth kept apart, multipart files by name) */
  resolved: Resolved;
  missing: Set<string>; secrets: Set<string>; warnings: string[];
  settings: { timeout: number; follow: boolean; verify: boolean };
}
export type Files = Map<string, File>;

function concat(chunks: Uint8Array[]): Uint8Array {
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
const quoteName = (s: string) => s.replace(/"/g, '%22').replace(/\r|\n/g, ' ');

export async function prepare(req: Req, scope: Scope, auth: Auth, files: Files): Promise<Prepared> {
  const missing = new Set<string>(), secrets = new Set<string>(), warnings: string[] = [];
  const R = (s: string | undefined) => resolve(s ?? '', scope, missing, secrets);
  const method = R(req.method).toUpperCase() || 'GET';
  let url = R(req.url).trim();
  if (url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
  const headers: [string, string][] = req.headers.filter((h) => h.on && h.k.trim()).map((h) => [R(h.k).trim(), R(h.v)]);
  const has = (n: string) => headers.some(([k]) => k.toLowerCase() === n);
  // auth (its secrets are masked on display, whether they come from a variable or not)
  const a: Auth = { ...auth };
  for (const f of ['token', 'prefix', 'user', 'pass', 'key', 'value', 'accessKey', 'secretKey', 'sessionToken', 'region', 'service'] as const) if (a[f] !== undefined) (a as any)[f] = R(a[f]);
  for (const f of ['token', 'pass', 'value', 'secretKey', 'sessionToken'] as const) if (a[f] && !/^\{\{[^{}]+\}\}$/.test(a[f]!)) secrets.add(a[f]!);
  // body
  const b = req.body;
  let body: Uint8Array | null = null, ctype = '';
  const rb: Resolved['body'] = { mode: b.mode };
  switch (b.mode) {
    case 'json': case 'text': case 'xml': rb.text = R(b.raw); body = utf8.encode(rb.text); ctype = ctypeOf(b.mode); break;
    case 'graphql': {
      let variables: unknown;
      const v = R(b.gqlVars ?? '').trim();
      if (v) { try { variables = JSON.parse(v); } catch { warnings.push('GraphQL variables: invalid JSON, not sent'); } }
      rb.text = JSON.stringify({ query: R(b.raw), ...(variables !== undefined ? { variables } : {}) });
      body = utf8.encode(rb.text); ctype = 'application/json'; rb.mode = 'json';
      break;
    }
    case 'form': {
      rb.form = b.form.filter((x) => x.on && x.k).map((x) => [R(x.k), R(x.v)]);
      body = utf8.encode(new URLSearchParams(rb.form).toString()); ctype = ctypeOf('form');
      break;
    }
    case 'multipart': {
      const boundary = '----apiExplorer' + crypto.getRandomValues(new Uint32Array(3)).join('');
      const chunks: Uint8Array[] = [];
      rb.parts = [];
      for (const p of b.parts.filter((x) => x.on && x.k)) {
        const k = R(p.k);
        if (p.file) {
          const f = p.fid ? files.get(p.fid) : undefined;
          if (!f) { warnings.push(`multipart "${k}": no file chosen, part not sent`); continue; }
          const ct = p.ctype || f.type || 'application/octet-stream';
          chunks.push(utf8.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${quoteName(k)}"; filename="${quoteName(f.name)}"\r\nContent-Type: ${ct}\r\n\r\n`),
            new Uint8Array(await f.arrayBuffer()), utf8.encode('\r\n'));
          rb.parts.push({ k, v: '', file: true, fname: f.name, ...(p.ctype ? { ctype: p.ctype } : {}) });
        } else {
          const v = R(p.v);
          chunks.push(utf8.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${quoteName(k)}"\r\n${p.ctype ? `Content-Type: ${p.ctype}\r\n` : ''}\r\n${v}\r\n`));
          rb.parts.push({ k, v, ...(p.ctype ? { ctype: p.ctype } : {}) });
        }
      }
      chunks.push(utf8.encode(`--${boundary}--\r\n`));
      body = concat(chunks); ctype = `multipart/form-data; boundary=${boundary}`;
      // a Content-Type without our boundary would make the body unreadable
      for (let i = headers.length - 1; i >= 0; i--) if (headers[i][0].toLowerCase() === 'content-type') headers.splice(i, 1);
      break;
    }
  }
  if (body && ctype && !has('content-type')) headers.push(['Content-Type', ctype]);
  if (body && (method === 'GET' || method === 'HEAD')) warnings.push(`${method} with a body: the bridge sends it, a browser refuses it`);
  // auth → headers / query
  const resolvedHeaders = headers.map(([k, v]) => [k, v] as [string, string]);
  if (a.type === 'bearer' && a.token) headers.push(['Authorization', `${a.prefix || 'Bearer'} ${a.token}`]);
  if (a.type === 'basic') headers.push(['Authorization', 'Basic ' + b64utf8(`${a.user ?? ''}:${a.pass ?? ''}`)]);
  if (a.type === 'apikey' && a.key) {
    if (a.in === 'query') url += (url.includes('?') ? '&' : '?') + encodeURIComponent(a.key) + '=' + encodeURIComponent(a.value ?? '');
    else headers.push([a.key, a.value ?? '']);
  }
  if (a.type === 'sigv4') {
    const g = guessAws(url);
    a.region ||= g?.region ?? 'us-east-1';
    a.service ||= g?.service ?? 'execute-api';
    if (!a.accessKey || !a.secretKey) warnings.push('SigV4: access key and secret key needed');
    else {
      try {
        const add = await sigv4({ method, url, headers, body: body ?? new Uint8Array(), accessKey: a.accessKey, secretKey: a.secretKey, sessionToken: a.sessionToken, region: a.region, service: a.service });
        headers.push(...add);
      } catch (e) { warnings.push(`SigV4: ${(e as Error).message}`); }
    }
  }
  if (a.type === 'basic') { const enc = b64utf8(`${a.user ?? ''}:${a.pass ?? ''}`); secrets.add(enc); }
  const s = req.settings ?? {};
  const settings = { timeout: s.timeout ?? 30, follow: s.follow ?? true, verify: s.verify ?? true };
  if (missing.size) warnings.push(`unknown variable${missing.size > 1 ? 's' : ''}: ${[...missing].map((m) => `{{${m}}}`).join(', ')}`);
  return {
    method, url, headers, body, missing, secrets, warnings, settings,
    resolved: { method, url: a.type === 'apikey' && a.in === 'query' ? url.replace(/[?&][^?&]*$/, '') : url, headers: resolvedHeaders, auth: a, body: rb, ...settings },
  };
}

// ── sending ──
export interface Timing { dns?: number; connect?: number; tls?: number; send?: number; wait?: number; download?: number; total: number }
export interface Answer {
  via: 'bridge' | 'direct' | 'demo'; status: number; reason: string; httpVersion?: string; headers: [string, string][]; body: Uint8Array;
  size: number; wireSize?: number; decoded?: boolean; truncated?: boolean; timing: Timing; url: string;
  redirects?: { status: number; url: string; location: string; ms: number; cookies?: string[] }[]; peer?: string;
  tls?: { version: string; cipher: string; verified: boolean; cert: { subject: string; issuer: string; notBefore: string; notAfter: string; san: string[] } | null } | null;
  sent?: [string, string][];
  /** direct: the browser shows only the headers the server exposes with CORS */
  partialHeaders?: boolean; opaqueRedirect?: boolean;
}
export class SendFailure extends Error { constructor(message: string, public phase: string, public hint = '') { super(message); } }

export async function viaBridge(b: Bridge, p: Prepared, signal: AbortSignal): Promise<Answer> {
  type R = Omit<Answer, 'body' | 'via'> & { body: string };
  try {
    const r = await bfetch<R>(b, '/send', {
      method: p.method, url: p.url, headers: p.headers, body: p.body ? b64(p.body) : '', timeout: p.settings.timeout,
      follow: p.settings.follow, verify: p.settings.verify,
    }, signal);
    return { ...r, via: 'bridge', body: unb64(r.body) };
  } catch (e) {
    if (e instanceof BridgeError) throw new SendFailure(e.message, e.phase || (e.status === 0 ? 'bridge' : 'bridge'), e.status === 0 ? 'bridge' : '');
    throw e;
  }
}

// headers a page cannot set (fetch drops them or refuses the request)
const FORBIDDEN = /^(accept-charset|accept-encoding|access-control-request-.*|connection|content-length|cookie2?|date|dnt|expect|host|keep-alive|origin|referer|set-cookie|te|trailer|transfer-encoding|upgrade|via|proxy-.*|sec-.*)$/i;
export const isLoopback = (u: URL) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(u.hostname) || u.hostname.endsWith('.localhost');

export async function direct(p: Prepared, signal: AbortSignal): Promise<Answer> {
  let u: URL;
  try { u = new URL(p.url); } catch { throw new SendFailure(`invalid URL: ${p.url}`, 'request'); }
  if (!/^https?:$/.test(u.protocol)) throw new SendFailure('only http:// and https:// URLs', 'request');
  if (location.protocol === 'https:' && u.protocol === 'http:' && !isLoopback(u)) throw new SendFailure('an HTTPS page cannot call a plain-HTTP host (mixed content)', 'mixed', 'bridge');
  const dropped = p.headers.filter(([k]) => FORBIDDEN.test(k)).map(([k]) => k);
  const h = new Headers();
  for (const [k, v] of p.headers) {
    if (FORBIDDEN.test(k)) continue;
    try { h.append(k, v); } catch { throw new SendFailure(`header "${k}" refused by the browser`, 'request'); }
  }
  const t0 = performance.now();
  let r: Response;
  try {
    r = await fetch(u, {
      method: p.method, headers: h, body: p.body && p.method !== 'GET' && p.method !== 'HEAD' ? (p.body as BodyInit) : undefined,
      redirect: p.settings.follow ? 'follow' : 'manual', credentials: 'omit', cache: 'no-store', mode: 'cors', referrerPolicy: 'no-referrer', signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new SendFailure((e as Error).message || 'network error', 'cors', 'bridge');
  }
  const t1 = performance.now();
  const body = new Uint8Array(await r.arrayBuffer());
  const t2 = performance.now();
  const headers: [string, string][] = [];
  r.headers.forEach((v, k) => headers.push([k, v]));
  const timing: Timing = { total: Math.round((t2 - t0) * 100) / 100, wait: Math.round((t1 - t0) * 100) / 100, download: Math.round((t2 - t1) * 100) / 100 };
  // the details, when the server allows them (Timing-Allow-Origin)
  const e = performance.getEntriesByName(r.url || u.href).pop() as PerformanceResourceTiming | undefined;
  if (e && e.requestStart > 0) {
    const ms = (a: number, b: number) => Math.max(0, Math.round((b - a) * 100) / 100);
    Object.assign(timing, {
      dns: ms(e.domainLookupStart, e.domainLookupEnd), connect: ms(e.connectStart, e.secureConnectionStart || e.connectEnd),
      tls: e.secureConnectionStart ? ms(e.secureConnectionStart, e.connectEnd) : 0, wait: ms(e.requestStart, e.responseStart), download: ms(e.responseStart, e.responseEnd),
    });
  }
  const ans: Answer = {
    via: 'direct', status: r.status, reason: r.statusText, headers, body, size: body.length, timing, url: r.url || u.href,
    partialHeaders: true, opaqueRedirect: r.type === 'opaqueredirect',
    ...(r.redirected ? { redirects: [{ status: 0, url: u.href, location: r.url, ms: 0 }] } : {}),
    sent: p.headers.filter(([k]) => !FORBIDDEN.test(k)),
  };
  if (dropped.length) (ans as any).dropped = dropped;
  return ans;
}

// ── WebSocket ──
export interface WsEvents {
  open(info: { status?: string; headers?: [string, string][]; protocol?: string; ms: number }): void;
  message(kind: 'text' | 'binary', data: string, at: number): void;
  close(code: number, reason: string): void;
  error(msg: string): void;
}
export interface WsClient { send(data: string): Promise<void>; close(): void }

export function wsDirect(url: string, protocols: string[], ev: WsEvents): WsClient {
  const t0 = performance.now();
  let ws: WebSocket;
  try { ws = new WebSocket(url, protocols.length ? protocols : undefined); } catch (e) { ev.error((e as Error).message); return { send: async () => {}, close: () => {} }; }
  ws.binaryType = 'arraybuffer';
  let opened = false;
  ws.onopen = () => { opened = true; ev.open({ protocol: ws.protocol, ms: Math.round(performance.now() - t0) }); };
  ws.onmessage = (m) => {
    if (typeof m.data === 'string') ev.message('text', m.data, Date.now());
    else ev.message('binary', b64(new Uint8Array(m.data as ArrayBuffer)), Date.now());
  };
  ws.onerror = () => { if (!opened) ev.error('connection failed (the browser gives no detail: unreachable host, refused handshake, TLS…)'); };
  ws.onclose = (c) => ev.close(c.code, c.reason);
  return { send: async (d) => ws.send(d), close: () => ws.close(1000) };
}

export function wsBridge(b: Bridge, url: string, headers: [string, string][], protocols: string[], verify: boolean, ev: WsEvents): WsClient {
  let id = '';
  const ctl = new AbortController();
  let closed = false;
  (async () => {
    let info: any;
    try { info = await bfetch(b, '/ws/open', { url, headers, protocols, verify }); }
    catch (e) { ev.error((e as Error).message); return; }
    id = info.id;
    ev.open({ status: info.status, headers: info.headers, ms: info.ms });
    try {
      const r = await fetch(`${b.base}/ws/out?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${b.token}` }, signal: ctl.signal, cache: 'no-store' });
      const rd = r.body!.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let n;
        while ((n = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, n); buf = buf.slice(n + 1);
          if (!line) continue;
          const m = JSON.parse(line);
          if (m.t === 'text' || m.t === 'binary') ev.message(m.t, m.data, Math.round(m.at * 1000));
          else if (m.t === 'close') { closed = true; ev.close(m.code, m.reason); return; }
        }
      }
      if (!closed) ev.close(1006, 'stream ended');
    } catch (e) {
      if (!closed && (e as Error).name !== 'AbortError') ev.close(1006, (e as Error).message);
    }
  })();
  return {
    send: async (data) => { if (id) await bfetch(b, '/ws/send', { id, data }); },
    close: () => { if (id) bfetch(b, '/ws/close', { id }).catch(() => {}); else ctl.abort(); },
  };
}
