// /api: curl ⇄ request. Parses a pasted curl command line (bash or cmd quoting, continuation lines, the common
// options) into a request, and writes a request as a curl command.
import { newBody, newReq, paramsFromUrl, type Auth, type KV, type Part, type Req } from './apiModel';

/** shell words: '…', "…" (with \ escapes), $'…' (ANSI-C), \ outside quotes, line continuations (\ or ^ or `) */
export function shellWords(src: string): string[] {
  const s = src.replace(/\\\r?\n/g, ' ').replace(/\^\r?\n/g, ' ').replace(/`\r?\n/g, ' ');
  const out: string[] = [];
  let i = 0, cur = '', inWord = false;
  const ansi: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '0': '\0', e: '\x1b', a: '\x07', b: '\b', f: '\f', v: '\v' };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { if (inWord) { out.push(cur); cur = ''; inWord = false; } i++; continue; }
    inWord = true;
    if (c === "'") { const j = s.indexOf("'", i + 1); cur += s.slice(i + 1, j < 0 ? undefined : j); i = j < 0 ? s.length : j + 1; continue; }
    if (c === '$' && s[i + 1] === "'") {
      i += 2;
      while (i < s.length && s[i] !== "'") {
        if (s[i] === '\\' && i + 1 < s.length) {
          const n = s[i + 1];
          if (n === 'x') { cur += String.fromCharCode(parseInt(s.slice(i + 2, i + 4), 16)); i += 4; continue; }
          if (n === 'u') { cur += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16)); i += 6; continue; }
          cur += ansi[n] ?? n; i += 2; continue;
        }
        cur += s[i++];
      }
      i++; continue;
    }
    if (c === '"') {
      i++;
      while (i < s.length && s[i] !== '"') {
        if (s[i] === '\\' && i + 1 < s.length && '"\\$`\n'.includes(s[i + 1])) { cur += s[i + 1]; i += 2; continue; }
        if (s[i] === '^' && i + 1 < s.length && s[i + 1] === '"') { cur += '"'; i += 2; continue; } // cmd.exe
        cur += s[i++];
      }
      i++; continue;
    }
    if (c === '\\' && i + 1 < s.length) { cur += s[i + 1]; i += 2; continue; }
    if (c === '^' && i + 1 < s.length && /[\^"&|<>]/.test(s[i + 1])) { cur += s[i + 1]; i += 2; continue; }
    cur += c; i++;
  }
  if (inWord) out.push(cur);
  return out;
}

// options that take a value (the others are flags)
const WITH_ARG = new Set(['-X', '--request', '-H', '--header', '-d', '--data', '--data-ascii', '--data-raw', '--data-binary', '--data-urlencode',
  '--json', '-F', '--form', '--form-string', '-u', '--user', '-b', '--cookie', '-A', '--user-agent', '-e', '--referer', '--url', '-o', '--output',
  '-w', '--write-out', '-m', '--max-time', '--connect-timeout', '--aws-sigv4', '-x', '--proxy', '--cacert', '--cert', '--key', '-E', '-c',
  '--cookie-jar', '-T', '--upload-file', '--retry', '--resolve', '--oauth2-bearer', '-r', '--range', '-K', '--config', '--limit-rate', '-U', '--proxy-user']);
const SHORT_FLAGS = new Set('sSvikLIGfNnq#0123456ZJOlR'.split(''));

export interface CurlResult { req: Req; warnings: string[] }

export function parseCurl(cmd: string): CurlResult {
  const words = shellWords(cmd.trim());
  if (!words.length || !/^curl(\.exe)?$/i.test(words[0].split(/[\\/]/).pop()!)) throw new Error('not a curl command');
  const warnings: string[] = [];
  let method = '', url = '', get = false, head = false;
  const headers: KV[] = [], data: string[] = [], parts: Part[] = [];
  let auth: Auth = { type: 'inherit' }, user = '', sigv4 = '', json = false, timeout = 0, verify = true, follow = false;
  // split -XPOST, -sSL, --opt=value
  const args: string[] = [];
  for (const w of words.slice(1)) {
    if (/^--[a-z0-9-]+=/.test(w) && WITH_ARG.has(w.slice(0, w.indexOf('=')))) { args.push(w.slice(0, w.indexOf('=')), w.slice(w.indexOf('=') + 1)); continue; }
    if (/^-[a-zA-Z#]/.test(w) && !w.startsWith('--') && w.length > 2) {
      const f = '-' + w[1];
      if (WITH_ARG.has(f)) { args.push(f, w.slice(2)); continue; }
      if ([...w.slice(1)].every((c) => SHORT_FLAGS.has(c) || WITH_ARG.has('-' + c))) {
        const cs = [...w.slice(1)];
        for (let j = 0; j < cs.length; j++) {
          if (WITH_ARG.has('-' + cs[j])) { args.push('-' + cs[j], cs.slice(j + 1).join('')); break; }
          args.push('-' + cs[j]);
        }
        continue;
      }
    }
    args.push(w);
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const val = () => args[++i] ?? '';
    switch (a) {
      case '-X': case '--request': method = val().toUpperCase(); break;
      case '-H': case '--header': {
        const h = val(); const c = h.indexOf(':');
        if (c > 0) { const v = h.slice(c + 1).trim(); if (v || !h.endsWith(':')) headers.push({ k: h.slice(0, c).trim(), v, on: true }); }
        else if (h.endsWith(';')) headers.push({ k: h.slice(0, -1).trim(), v: '', on: true });
        break;
      }
      case '-d': case '--data': case '--data-ascii': case '--data-binary': case '--data-raw': {
        const v = val();
        if (v.startsWith('@') && a !== '--data-raw') warnings.push(`${a} ${v}: file contents cannot be read here, paste them into the body`);
        data.push(a === '--data-binary' || a === '--data-raw' ? v : v.replace(/\r?\n/g, ''));
        break;
      }
      case '--data-urlencode': {
        const v = val(); const e = v.indexOf('=');
        data.push(e < 0 ? encodeURIComponent(v) : e === 0 ? encodeURIComponent(v.slice(1)) : v.slice(0, e) + '=' + encodeURIComponent(v.slice(e + 1)));
        break;
      }
      case '--json': json = true; data.push(val()); break;
      case '-F': case '--form': case '--form-string': {
        const v = val(); const e = v.indexOf('=');
        const k = v.slice(0, e), rest = v.slice(e + 1);
        if (a !== '--form-string' && rest.startsWith('@')) {
          const [fname, ...opts] = rest.slice(1).split(';');
          const ct = opts.find((o) => o.startsWith('type='))?.slice(5);
          parts.push({ k, v: '', on: true, file: true, fname: fname.split(/[\\/]/).pop(), ...(ct ? { ctype: ct } : {}) });
          warnings.push(`-F ${k}=@${fname}: choose the file again in the multipart body`);
        } else if (a !== '--form-string' && rest.startsWith('<')) {
          parts.push({ k, v: '', on: true }); warnings.push(`-F ${k}=<${rest.slice(1)}: paste the file contents into the part`);
        } else {
          const [text, ...opts] = a === '--form-string' ? [rest] : rest.split(';');
          const ct = opts.find((o) => o.startsWith('type='))?.slice(5);
          parts.push({ k, v: text, on: true, ...(ct ? { ctype: ct } : {}) });
        }
        break;
      }
      case '-u': case '--user': user = val(); break;
      case '--oauth2-bearer': auth = { type: 'bearer', token: val() }; break;
      case '--aws-sigv4': sigv4 = val(); break;
      case '-b': case '--cookie': { const v = val(); if (v.includes('=')) headers.push({ k: 'Cookie', v, on: true }); else warnings.push(`-b ${v}: cookie file ignored`); break; }
      case '-A': case '--user-agent': headers.push({ k: 'User-Agent', v: val(), on: true }); break;
      case '-e': case '--referer': headers.push({ k: 'Referer', v: val(), on: true }); break;
      case '--url': url = val(); break;
      case '-G': case '--get': get = true; break;
      case '-I': case '--head': head = true; break;
      case '-k': case '--insecure': verify = false; break;
      case '-L': case '--location': follow = true; break;
      case '-m': case '--max-time': timeout = parseFloat(val()) || 0; break;
      case '--compressed': case '-s': case '--silent': case '-S': case '--show-error': case '-v': case '--verbose': case '-i': case '--include':
      case '-f': case '--fail': case '-N': case '--no-buffer': case '--http1.1': case '--http2': case '--globoff': case '-g': case '-#': case '--progress-bar':
      case '--location-trusted': case '-O': case '--remote-name': case '-J': case '-q': break;
      case '-x': case '--proxy': val(); warnings.push(`${a}: proxies are not supported, ignored`); break;
      case '-T': case '--upload-file': { const v = val(); method ||= 'PUT'; warnings.push(`-T ${v}: file contents cannot be read here`); break; }
      default:
        if (WITH_ARG.has(a)) { val(); break; }
        if (a.startsWith('-') && a.length > 1) { warnings.push(`${a}: ignored`); break; }
        if (!url) url = a; else warnings.push(`extra argument ignored: ${a}`);
    }
  }
  if (!url) throw new Error('no URL in the curl command');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url) && !url.startsWith('{{')) url = 'http://' + url;
  const body = newBody();
  const ct = headers.find((h) => h.k.toLowerCase() === 'content-type')?.v.toLowerCase() ?? '';
  if (json) {
    if (!headers.some((h) => h.k.toLowerCase() === 'content-type')) headers.push({ k: 'Content-Type', v: 'application/json', on: true });
    if (!headers.some((h) => h.k.toLowerCase() === 'accept')) headers.push({ k: 'Accept', v: 'application/json', on: true });
  }
  const joined = data.join('&');
  if (get && data.length) {
    url += (url.includes('?') ? '&' : '?') + joined;
  } else if (parts.length) {
    body.mode = 'multipart'; body.parts = parts;
    dropHeader(headers, 'content-type', /multipart\/form-data/i);
  } else if (data.length) {
    const raw = json ? data.join('') : joined;
    const looksJson = /^\s*[[{]/.test(raw) && (() => { try { JSON.parse(raw); return true; } catch { return false; } })();
    if (json || ct.includes('json') || (!ct && looksJson)) { body.mode = 'json'; body.raw = looksJson ? JSON.stringify(JSON.parse(raw), null, 2) : raw; }
    else if (ct.includes('xml')) { body.mode = 'xml'; body.raw = raw; }
    else if ((!ct || ct.includes('x-www-form-urlencoded')) && /^[^=&\s]+=[^&]*(&[^=&\s]+=[^&]*)*$/.test(raw)) {
      body.mode = 'form';
      body.form = raw.split('&').map((p) => { const e = p.indexOf('='); return { k: dec(p.slice(0, e)), v: dec(p.slice(e + 1)), on: true }; });
    } else { body.mode = 'text'; body.raw = raw; }
    if (body.mode === 'form' || (body.mode === 'json' && ct.includes('json') && !ct.includes(';'))) dropHeader(headers, 'content-type');
  }
  if (!method) method = head ? 'HEAD' : data.length && !get ? 'POST' : parts.length ? 'POST' : 'GET';
  if (user) {
    const c = user.indexOf(':');
    const u = c < 0 ? user : user.slice(0, c), p = c < 0 ? '' : user.slice(c + 1);
    if (sigv4) {
      const [, , region = '', service = ''] = sigv4.split(':');
      const tok = takeHeader(headers, 'x-amz-security-token');
      auth = { type: 'sigv4', accessKey: u, secretKey: p, region, service, ...(tok ? { sessionToken: tok } : {}) };
    } else auth = { type: 'basic', user: u, pass: p };
  }
  // an Authorization header becomes the request's auth, so that its secret is masked
  const ah = headers.find((h) => h.k.toLowerCase() === 'authorization');
  if (ah && auth.type === 'inherit') {
    const m = ah.v.match(/^Bearer\s+(.+)$/i), b = ah.v.match(/^Basic\s+([A-Za-z0-9+/=]+)$/i);
    if (m) { auth = { type: 'bearer', token: m[1] }; headers.splice(headers.indexOf(ah), 1); }
    else if (b) {
      try {
        const s = atob(b[1]); const c = s.indexOf(':');
        if (c >= 0) { auth = { type: 'basic', user: s.slice(0, c), pass: s.slice(c + 1) }; headers.splice(headers.indexOf(ah), 1); }
      } catch { /* keep the header */ }
    }
  }
  if (auth.type === 'inherit') auth = { type: 'none' };
  const settings: Req['settings'] = {};
  if (!verify) settings.verify = false;
  if (follow) settings.follow = true; else settings.follow = false;
  if (timeout) settings.timeout = timeout;
  let name = method + ' ' + url.replace(/^https?:\/\//, '').split('?')[0];
  if (name.length > 60) name = name.slice(0, 57) + '…';
  const req = newReq({ name, method, url, headers, body, auth, settings, params: [] });
  req.params = paramsFromUrl(url, []);
  return { req, warnings };
}
const dec = (s: string) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch { return s; } };
function dropHeader(h: KV[], name: string, only?: RegExp) {
  const i = h.findIndex((x) => x.k.toLowerCase() === name && (!only || only.test(x.v)));
  if (i >= 0) h.splice(i, 1);
}
function takeHeader(h: KV[], name: string): string {
  const i = h.findIndex((x) => x.k.toLowerCase() === name);
  if (i < 0) return '';
  const v = h[i].v; h.splice(i, 1); return v;
}

// ── request → curl ──
const q = (s: string) => (/^[A-Za-z0-9_\-.,:/@%+=]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

export interface Resolved {
  method: string; url: string; headers: [string, string][]; auth: Auth;
  body: { mode: Req['body']['mode']; text?: string; form?: [string, string][]; parts?: { k: string; v: string; file?: boolean; fname?: string; ctype?: string }[] };
  verify: boolean; follow: boolean; timeout: number;
}

/** a curl command for a request whose variables are already resolved */
export function toCurl(r: Resolved): string {
  const lines: string[] = [];
  const m = r.method.toUpperCase();
  const hasBody = r.body.mode !== 'none';
  let url = r.url;
  if (r.auth.type === 'apikey' && r.auth.in === 'query' && r.auth.key) url += (url.includes('?') ? '&' : '?') + encodeURIComponent(r.auth.key) + '=' + encodeURIComponent(r.auth.value ?? '');
  const head = ['curl'];
  if (m === 'HEAD') head.push('-I');
  else if (!(m === 'GET' && !hasBody) && !(m === 'POST' && hasBody)) head.push('-X', m);
  if (r.follow) head.push('-L');
  if (!r.verify) head.push('-k');
  if (r.timeout && r.timeout !== 30) head.push('-m', String(r.timeout));
  head.push(q(url));
  lines.push(head.join(' '));
  for (const [k, v] of r.headers) lines.push(`-H ${q(`${k}: ${v}`)}`);
  const a = r.auth;
  if (a.type === 'bearer' && a.token) lines.push(`-H ${q(`Authorization: ${a.prefix || 'Bearer'} ${a.token}`)}`);
  if (a.type === 'basic') lines.push(`-u ${q(`${a.user ?? ''}:${a.pass ?? ''}`)}`);
  if (a.type === 'apikey' && a.in !== 'query' && a.key) lines.push(`-H ${q(`${a.key}: ${a.value ?? ''}`)}`);
  if (a.type === 'sigv4') {
    lines.push(`--aws-sigv4 ${q(`aws:amz:${a.region ?? ''}:${a.service ?? ''}`)}`, `-u ${q(`${a.accessKey ?? ''}:${a.secretKey ?? ''}`)}`);
    if (a.sessionToken) lines.push(`-H ${q(`X-Amz-Security-Token: ${a.sessionToken}`)}`);
  }
  const b = r.body;
  if (b.mode === 'form') for (const [k, v] of b.form ?? []) lines.push(`--data-urlencode ${q(`${k}=${v}`)}`);
  else if (b.mode === 'multipart') for (const p of b.parts ?? []) lines.push(p.file ? `-F ${q(`${p.k}=@${p.fname || 'file'}${p.ctype ? ';type=' + p.ctype : ''}`)}` : `--form-string ${q(`${p.k}=${p.v}`)}`);
  else if (hasBody && b.text !== undefined) lines.push(`--data-raw ${q(b.text)}`);
  return lines.join(' \\\n  ');
}

