// /api: an offline demo server that lives in the page. Requests to https://demo.local (and wss://demo.local/echo)
// never leave the browser: they are answered here, with httpbin-like endpoints, so the page can be tried without
// network, without CORS and without the bridge.
import type { Answer, Prepared, WsClient, WsEvents } from './apiSend';

export const DEMO_HOST = 'demo.local';
export const DEMO_URL = 'https://demo.local';
export const isDemo = (url: string) => { try { return new URL(url).hostname === DEMO_HOST; } catch { return false; } };

const utf8 = new TextEncoder();
const jar = new Map<string, string>();
const STATUS: Record<number, string> = {
  200: 'OK', 201: 'Created', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified', 400: 'Bad Request',
  401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 418: "I'm a teapot",
  422: 'Unprocessable Entity', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable',
};
type Out = { status: number; headers: [string, string][]; body: Uint8Array };
const json = (x: unknown, status = 200, extra: [string, string][] = []): Out =>
  ({ status, headers: [['Content-Type', 'application/json'], ...extra], body: utf8.encode(JSON.stringify(x, null, 2) + '\n') });
const text = (s: string, ctype: string, status = 200): Out => ({ status, headers: [['Content-Type', ctype]], body: utf8.encode(s) });
const hdr = (h: [string, string][], n: string) => h.find(([k]) => k.toLowerCase() === n)?.[1] ?? '';

async function parseBody(p: Prepared) {
  const ct = hdr(p.headers, 'content-type');
  const out: { data: string; json: unknown; form: Record<string, string>; files: Record<string, string> } = { data: '', json: null, form: {}, files: {} };
  if (!p.body?.length) return out;
  if (/multipart\/form-data|application\/x-www-form-urlencoded/i.test(ct)) {
    try {
      const fd = await new Response(p.body as BodyInit, { headers: { 'Content-Type': ct } }).formData();
      for (const [k, v] of fd) {
        if (typeof v === 'string') out.form[k] = v;
        else out.files[k] = `${v.name} (${v.size} B, ${v.type || 'application/octet-stream'})`;
      }
      return out;
    } catch { /* shown as data */ }
  }
  out.data = new TextDecoder().decode(p.body);
  try { out.json = JSON.parse(out.data); } catch { /* not JSON */ }
  return out;
}

function echoBase(p: Prepared, u: URL) {
  const args: Record<string, string | string[]> = {};
  for (const [k, v] of u.searchParams) args[k] = k in args ? ([] as string[]).concat(args[k], v) : v;
  const headers: Record<string, string> = { Host: DEMO_HOST };
  for (const [k, v] of p.headers) headers[k.replace(/(^|-)\w/g, (c) => c.toUpperCase())] = v;
  return { args, headers, origin: '127.0.0.1', url: u.href };
}

function pngImage(): Promise<Uint8Array> {
  const W = 160, H = 90;
  if (typeof OffscreenCanvas === 'undefined') return Promise.resolve(new Uint8Array());
  const c = new OffscreenCanvas(W, H);
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b0f0c'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#4ade80'; g.lineWidth = 3; g.strokeRect(4, 4, W - 8, H - 8);
  g.fillStyle = '#4ade80'; g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.fillText('demo.local', W / 2, H / 2 + 8);
  return c.convertToBlob({ type: 'image/png' }).then((b) => b.arrayBuffer()).then((a) => new Uint8Array(a));
}
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#0b0f0c"/><rect x="4" y="4" width="152" height="82" fill="none" stroke="#4ade80" stroke-width="3"/><text x="80" y="53" fill="#4ade80" font-family="monospace" font-size="20" font-weight="bold" text-anchor="middle">demo.local</text></svg>';
const HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>demo.local</title></head>
<body style="font-family:monospace;background:#0b0f0c;color:#4ade80;padding:1rem">
<h1>demo.local</h1>
<p>An HTML page served by the offline demo server, inside your browser.</p>
<ul><li>no network</li><li>no CORS</li><li>no bridge</li></ul>
</body></html>
`;
const XML = '<?xml version="1.0" encoding="UTF-8"?><slideshow title="demo" author="demo.local"><slide type="all"><title>Offline</title><item>no network</item><item>no CORS</item></slide></slideshow>\n';
export const ROUTES = ['/get', '/post', '/put', '/patch', '/delete', '/anything', '/headers', '/ip', '/user-agent', '/uuid', '/json', '/html', '/xml',
  '/status/{code}', '/bearer', '/basic-auth/{user}/{pass}', '/redirect/{n}', '/cookies', '/cookies/set?k=v', '/gzip', '/image/png', '/image/svg',
  '/delay/{s}', '/bytes/{n}', 'wss://demo.local/echo'];

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((ok, ko) => {
    const t = setTimeout(ok, ms);
    signal.addEventListener('abort', () => { clearTimeout(t); ko(new DOMException('aborted', 'AbortError')); }, { once: true });
  });
}

async function route(p: Prepared, u: URL, signal: AbortSignal): Promise<Out> {
  const m = p.method, path = u.pathname.replace(/\/+$/, '') || '/';
  const seg = path.split('/').filter(Boolean);
  const methodEcho = ['get', 'post', 'put', 'patch', 'delete'];
  if (path === '/') return json({ server: 'demo.local (offline, in your browser)', routes: ROUTES });
  if (methodEcho.includes(seg[0]) && seg.length === 1) {
    if (m !== seg[0].toUpperCase()) return json({ error: `use ${seg[0].toUpperCase()}` }, 405, [['Allow', seg[0].toUpperCase()]]);
    return json(seg[0] === 'get' ? echoBase(p, u) : { ...echoBase(p, u), ...(await parseBody(p)) });
  }
  if (seg[0] === 'anything') return json({ method: m, ...echoBase(p, u), ...(await parseBody(p)) });
  if (path === '/headers') return json({ headers: echoBase(p, u).headers });
  if (path === '/ip') return json({ origin: '127.0.0.1' });
  if (path === '/user-agent') return json({ 'user-agent': hdr(p.headers, 'user-agent') || navigator.userAgent });
  if (path === '/uuid') return json({ uuid: crypto.randomUUID() });
  if (path === '/json') return json({ slideshow: { author: 'demo.local', title: 'Offline demo', slides: [{ title: 'no network', type: 'all' }, { title: 'no CORS', items: ['fetch', 'bridge'], type: 'all' }] } });
  if (path === '/html') return text(HTML, 'text/html; charset=utf-8');
  if (path === '/xml') return text(XML, 'application/xml');
  if (seg[0] === 'status' && seg[1]) {
    const codes = seg[1].split(',').map(Number).filter((n) => n >= 100 && n < 600);
    const c = codes[Math.floor(Math.random() * codes.length)] ?? 400;
    return c === 418 ? text('\n    -=[ teapot ]=-\n\n       _...._\n     .\'  _ _ `.\n    | ."` ^ `". _,\n    \\_;`"---"`|//\n      |       ;/\n      \\_     _/\n        `"""`\n', 'text/plain', 418)
      : { status: c, headers: c >= 300 && c < 400 ? [['Location', '/get']] : [], body: new Uint8Array() };
  }
  if (path === '/bearer') {
    const a = hdr(p.headers, 'authorization');
    return /^Bearer\s+\S/i.test(a) ? json({ authenticated: true, token: a.replace(/^Bearer\s+/i, '') }) : json({ authenticated: false }, 401, [['WWW-Authenticate', 'Bearer']]);
  }
  if (seg[0] === 'basic-auth' && seg.length === 3) {
    const want = 'Basic ' + btoa(unescape(encodeURIComponent(`${decodeURIComponent(seg[1])}:${decodeURIComponent(seg[2])}`)));
    return hdr(p.headers, 'authorization') === want ? json({ authenticated: true, user: decodeURIComponent(seg[1]) })
      : { status: 401, headers: [['WWW-Authenticate', 'Basic realm="demo"']], body: new Uint8Array() };
  }
  if (path === '/cookies') return json({ cookies: Object.fromEntries(jar) });
  if (path === '/cookies/set') {
    const set: [string, string][] = [];
    for (const [k, v] of u.searchParams) { jar.set(k, v); set.push(['Set-Cookie', `${k}=${v}; Path=/`]); }
    return { status: 302, headers: [['Location', '/cookies'], ...set], body: new Uint8Array() };
  }
  if (path === '/gzip') return json({ gzipped: true, note: 'demo.local sends it already decoded', ...echoBase(p, u) });
  if (path === '/image/png' || path === '/image') return { status: 200, headers: [['Content-Type', 'image/png']], body: await pngImage() };
  if (path === '/image/svg') return text(SVG, 'image/svg+xml');
  if (seg[0] === 'delay' && seg[1]) { await sleep(Math.min(10, Math.max(0, Number(seg[1]) || 0)) * 1000, signal); return json({ ...echoBase(p, u), delayed: Number(seg[1]) }); }
  if (seg[0] === 'bytes' && seg[1]) return { status: 200, headers: [['Content-Type', 'application/octet-stream']], body: crypto.getRandomValues(new Uint8Array(Math.min(65536, Math.max(0, Number(seg[1]) || 0)))) };
  if (seg[0] === 'redirect' && seg[1]) {
    const n = Math.max(0, Number(seg[1]) || 0);
    return { status: 302, headers: [['Location', n > 1 ? `/redirect/${n - 1}` : '/get']], body: new Uint8Array() };
  }
  return json({ error: 'not found on demo.local', routes: ROUTES }, 404);
}

/** answers a request to https://demo.local like a server would, redirects included */
export async function demoSend(p: Prepared, signal: AbortSignal): Promise<Answer> {
  const t0 = performance.now();
  let u = new URL(p.url);
  let cur = p;
  const redirects: NonNullable<Answer['redirects']> = [];
  let out: Out;
  for (;;) {
    const ts = performance.now();
    // a little latency, so it feels like a server
    await sleep(15 + Math.random() * 25, signal);
    out = await route(cur, u, signal);
    const loc = hdr(out.headers, 'location');
    if (!p.settings.follow || !loc || out.status < 300 || out.status >= 400 || redirects.length >= 10) break;
    const next = new URL(loc, u);
    redirects.push({ status: out.status, url: u.href, location: next.href, ms: Math.round(performance.now() - ts),
      cookies: out.headers.filter(([k]) => k.toLowerCase() === 'set-cookie').map(([, v]) => v) });
    u = next;
    cur = { ...cur, method: out.status === 307 || out.status === 308 ? cur.method : 'GET', body: out.status === 307 || out.status === 308 ? cur.body : null, url: u.href };
  }
  const total = Math.round((performance.now() - t0) * 100) / 100;
  const headers: [string, string][] = [
    ...out.headers, ['Content-Length', String(out.body.length)], ['Date', new Date().toUTCString()], ['Server', 'demo.local (offline)'],
  ];
  return {
    via: 'demo', status: out.status, reason: STATUS[out.status] ?? '', httpVersion: 'HTTP/1.1', headers, body: out.body, size: out.body.length,
    timing: { total, wait: Math.max(0, total - 1), download: 1 }, url: u.href, ...(redirects.length ? { redirects } : {}), sent: p.headers, peer: DEMO_HOST,
  };
}

/** wss://demo.local/echo: sends back what it gets */
export function demoWs(url: string, ev: WsEvents): WsClient {
  let open = false;
  const path = (() => { try { return new URL(url).pathname; } catch { return ''; } })();
  setTimeout(() => {
    if (path !== '/echo') { ev.error('demo.local: only wss://demo.local/echo'); return; }
    open = true;
    ev.open({ status: '101 Switching Protocols', headers: [['Upgrade', 'websocket'], ['Server', 'demo.local (offline)']], ms: 12 });
    ev.message('text', JSON.stringify({ hello: 'demo.local echo: what you send comes back' }), Date.now());
  }, 20);
  return {
    send: async (d) => { if (open) setTimeout(() => ev.message('text', d, Date.now()), 15); },
    close: () => { if (open) { open = false; setTimeout(() => ev.close(1000, 'bye'), 10); } },
  };
}
