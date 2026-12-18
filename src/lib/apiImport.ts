// /api: import and export. Postman collections (v2.0 / v2.1) and environments both ways, OpenAPI 3 and Swagger 2
// (JSON or YAML) into a collection, curl commands (apiCurl.ts), and the page's own workspace file.
import { parseCurl } from './apiCurl';
import { clone, newBody, newCollection, newReq, paramsFromUrl, uid, VAR_RE, type Auth, type Body, type Collection, type Env, type Folder, type Item, type KV, type Part, type Req, type Workspace } from './apiModel';

export type Imported =
  | { kind: 'curl'; req: Req; warnings: string[] }
  | { kind: 'collection'; col: Collection; warnings: string[]; from: string }
  | { kind: 'env'; env: Env; warnings: string[] }
  | { kind: 'workspace'; ws: Partial<Workspace>; warnings: string[] };

/** what a pasted text or a dropped file is, converted */
export function importText(text: string): Imported {
  const t = text.trim().replace(/^﻿/, '');
  if (/^curl(\.exe)?\s/i.test(t)) { const r = parseCurl(t); return { kind: 'curl', ...r }; }
  let doc: any;
  if (/^[[{]/.test(t)) {
    try { doc = JSON.parse(t); } catch (e) { throw new Error(`JSON: ${(e as Error).message}`); }
  } else {
    try { doc = parseYaml(t); } catch (e) { throw new Error(`neither curl, JSON nor YAML (${(e as Error).message})`); }
  }
  if (!doc || typeof doc !== 'object') throw new Error('nothing to import');
  if (doc.apiExplorer === 1) return { kind: 'workspace', ws: doc.workspace, warnings: [] };
  if (doc.info && Array.isArray(doc.item)) { const w: string[] = []; return { kind: 'collection', col: fromPostman(doc, w), warnings: w, from: 'Postman' }; }
  if (doc.collection?.info && Array.isArray(doc.collection.item)) { const w: string[] = []; return { kind: 'collection', col: fromPostman(doc.collection, w), warnings: w, from: 'Postman' }; }
  if (Array.isArray(doc.values) && typeof doc.name === 'string') return { kind: 'env', env: envFromPostman(doc), warnings: [] };
  if (doc.openapi || doc.swagger) { const w: string[] = []; return { kind: 'collection', col: fromOpenApi(doc, w), warnings: w, from: doc.openapi ? `OpenAPI ${doc.openapi}` : `Swagger ${doc.swagger}` }; }
  throw new Error('unknown format: expected a curl command, a Postman collection or environment, or an OpenAPI / Swagger document');
}

// ── Postman ──
const PM_SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const kvs = (a: any): KV[] => (Array.isArray(a) ? a : []).filter((x) => x && (x.key ?? '') !== '' || x?.value).map((x) => ({
  k: String(x.key ?? ''), v: x.value == null ? '' : typeof x.value === 'string' ? x.value : JSON.stringify(x.value), on: !x.disabled,
  ...(x.type === 'secret' ? { secret: true } : {}), ...(typeof x.description === 'string' && x.description ? { desc: x.description } : x.description?.content ? { desc: x.description.content } : {}),
}));
const desc = (d: any): string | undefined => (typeof d === 'string' ? d : d?.content) || undefined;

function authFromPostman(a: any, w: string[]): Auth | undefined {
  if (a === undefined) return undefined;
  if (a === null || !a.type) return { type: 'none' };
  const raw = a[a.type];
  const p: Record<string, string> = Array.isArray(raw) ? Object.fromEntries(raw.map((x: any) => [x.key, x.value == null ? '' : String(x.value)])) : raw ?? {};
  switch (a.type) {
    case 'noauth': return { type: 'none' };
    case 'bearer': return { type: 'bearer', token: p.token ?? '' };
    case 'basic': return { type: 'basic', user: p.username ?? '', pass: p.password ?? '' };
    case 'apikey': return { type: 'apikey', key: p.key ?? '', value: p.value ?? '', in: p.in === 'query' ? 'query' : 'header' };
    case 'awsv4': return { type: 'sigv4', accessKey: p.accessKey ?? '', secretKey: p.secretKey ?? '', sessionToken: p.sessionToken ?? '', region: p.region ?? '', service: p.service ?? '' };
    case 'oauth2': w.push('OAuth 2: imported as a Bearer token (the flow itself is not supported)'); return { type: 'bearer', token: p.accessToken ?? '{{access_token}}' };
    default: w.push(`auth "${a.type}" not supported: set to none`); return { type: 'none' };
  }
}
function authToPostman(a: Auth | undefined, secrets: boolean): any {
  if (!a || a.type === 'inherit') return undefined;
  const s = (v: string | undefined) => (secrets || !v || VAR_RE.test((VAR_RE.lastIndex = 0, v)) ? v ?? '' : '');
  const arr = (o: Record<string, string | undefined>) => Object.entries(o).map(([key, value]) => ({ key, value: value ?? '', type: 'string' }));
  switch (a.type) {
    case 'none': return { type: 'noauth' };
    case 'bearer': return { type: 'bearer', bearer: arr({ token: s(a.token) }) };
    case 'basic': return { type: 'basic', basic: arr({ username: a.user, password: s(a.pass) }) };
    case 'apikey': return { type: 'apikey', apikey: arr({ key: a.key, value: s(a.value), in: a.in ?? 'header' }) };
    case 'sigv4': return { type: 'awsv4', awsv4: arr({ accessKey: s(a.accessKey), secretKey: s(a.secretKey), sessionToken: s(a.sessionToken), region: a.region, service: a.service }) };
  }
}

function urlFromPostman(u: any): string {
  if (typeof u === 'string') return u;
  if (!u) return '';
  let raw: string = u.raw ?? '';
  if (!raw) {
    const host = Array.isArray(u.host) ? u.host.join('.') : u.host ?? '';
    const path = Array.isArray(u.path) ? u.path.join('/') : u.path ?? '';
    const qs = (u.query ?? []).filter((x: any) => !x.disabled).map((x: any) => x.key + (x.value != null ? '=' + x.value : '')).join('&');
    raw = (u.protocol ? u.protocol + '://' : '') + host + (u.port ? ':' + u.port : '') + (path ? '/' + path : '') + (qs ? '?' + qs : '');
  }
  // path variables (:id) take their value when the collection gives one, else become {{id}}
  const vars = new Map<string, string>((u.variable ?? []).map((x: any) => [x.key, x.value ?? '']));
  return raw.replace(/(\/):([A-Za-z_][\w-]*)(?=\/|\?|#|$)/g, (_m: string, s: string, k: string) => s + (vars.get(k) ? vars.get(k) : `{{${k}}}`));
}
function bodyFromPostman(b: any, headers: KV[], w: string[]): Body {
  const body = newBody();
  if (!b || b.disabled) return body;
  const ct = headers.find((h) => h.k.toLowerCase() === 'content-type')?.v.toLowerCase() ?? '';
  switch (b.mode) {
    case 'raw': {
      const lang = b.options?.raw?.language ?? '';
      body.raw = b.raw ?? '';
      body.mode = lang === 'json' || ct.includes('json') ? 'json' : lang === 'xml' || ct.includes('xml') ? 'xml' : body.raw ? 'text' : 'none';
      break;
    }
    case 'urlencoded': body.mode = 'form'; body.form = kvs(b.urlencoded); break;
    case 'formdata':
      body.mode = 'multipart';
      body.parts = (b.formdata ?? []).map((x: any): Part => x.type === 'file'
        ? { k: x.key ?? '', v: '', on: !x.disabled, file: true, fname: String(Array.isArray(x.src) ? x.src[0] ?? '' : x.src ?? '').split(/[\\/]/).pop(), ...(x.contentType ? { ctype: x.contentType } : {}) }
        : { k: x.key ?? '', v: x.value ?? '', on: !x.disabled, ...(x.contentType ? { ctype: x.contentType } : {}) });
      if (body.parts.some((p) => p.file)) w.push('multipart files: choose them again (file contents are not part of a collection)');
      break;
    case 'graphql': body.mode = 'graphql'; body.raw = b.graphql?.query ?? ''; body.gqlVars = b.graphql?.variables ?? ''; break;
    case 'file': w.push('binary file bodies are not supported'); break;
  }
  return body;
}
function itemFromPostman(it: any, w: string[]): Item {
  if (Array.isArray(it.item)) {
    const f: Folder = { kind: 'folder', id: uid(), name: it.name ?? 'folder', items: it.item.map((x: any) => itemFromPostman(x, w)), open: false };
    const a = authFromPostman(it.auth, w); if (a) f.auth = a;
    const d = desc(it.description); if (d) f.doc = d;
    return f;
  }
  const r = typeof it.request === 'string' ? { url: it.request, method: 'GET' } : it.request ?? {};
  const url = urlFromPostman(r.url);
  const headers = typeof r.header === 'string'
    ? r.header.split(/\r?\n/).filter(Boolean).map((l: string) => { const c = l.indexOf(':'); return { k: l.slice(0, c).trim(), v: l.slice(c + 1).trim(), on: true }; })
    : kvs(r.header);
  const req = newReq({
    name: it.name ?? url, method: String(r.method ?? 'GET').toUpperCase(), url, headers,
    body: bodyFromPostman(r.body, headers, w), auth: authFromPostman(r.auth, w) ?? { type: 'inherit' },
  });
  req.params = paramsFromUrl(url, typeof r.url === 'object' ? kvs(r.url?.query).filter((q) => !q.on) : []);
  const d = desc(r.description) ?? desc(it.description); if (d) req.doc = d;
  return req;
}
export function fromPostman(pc: any, w: string[] = []): Collection {
  if (pc.event?.length || JSON.stringify(pc.item ?? []).includes('"event"')) w.push('pre-request and test scripts are not run here: ignored');
  return newCollection(pc.info?.name ?? 'Postman collection', {
    items: (pc.item ?? []).map((x: any) => itemFromPostman(x, w)),
    vars: kvs(pc.variable), auth: authFromPostman(pc.auth, w) ?? { type: 'none' }, open: true, ...(desc(pc.info?.description) ? { doc: desc(pc.info.description) } : {}),
  });
}

function itemToPostman(it: Item, secrets: boolean): any {
  if (it.kind === 'folder') return { name: it.name, item: it.items.map((x) => itemToPostman(x, secrets)), ...(it.auth ? { auth: authToPostman(it.auth, secrets) } : {}), ...(it.doc ? { description: it.doc } : {}) };
  const b = it.body;
  let body: any;
  if (b.mode === 'json' || b.mode === 'text' || b.mode === 'xml') body = { mode: 'raw', raw: b.raw, options: { raw: { language: b.mode } } };
  else if (b.mode === 'form') body = { mode: 'urlencoded', urlencoded: b.form.map((x) => ({ key: x.k, value: x.v, ...(x.on ? {} : { disabled: true }) })) };
  else if (b.mode === 'multipart') body = { mode: 'formdata', formdata: b.parts.map((x) => (x.file ? { key: x.k, type: 'file', src: x.fname ?? '' } : { key: x.k, value: x.v, type: 'text' })) };
  else if (b.mode === 'graphql') body = { mode: 'graphql', graphql: { query: b.raw, variables: b.gqlVars ?? '' } };
  const qIdx = it.url.indexOf('?');
  return {
    name: it.name || it.url,
    request: {
      method: it.method, header: it.headers.map((h) => ({ key: h.k, value: h.v, ...(h.on ? {} : { disabled: true }) })),
      url: { raw: it.url, ...(qIdx >= 0 || it.params.length ? { query: it.params.map((p) => ({ key: p.k, value: p.v, ...(p.on ? {} : { disabled: true }) })) } : {}) },
      ...(body ? { body } : {}), ...(it.auth.type !== 'inherit' ? { auth: authToPostman(it.auth, secrets) } : {}), ...(it.doc ? { description: it.doc } : {}),
    },
  };
}
export function toPostman(c: Collection, secrets = false): any {
  return {
    info: { _postman_id: crypto.randomUUID(), name: c.name, schema: PM_SCHEMA, ...(c.doc ? { description: c.doc } : {}) },
    item: c.items.map((x) => itemToPostman(x, secrets)),
    ...(c.auth.type !== 'none' ? { auth: authToPostman(c.auth, secrets) } : {}),
    variable: c.vars.map((v) => ({ key: v.k, value: v.secret && !secrets ? '' : v.v, ...(v.on ? {} : { disabled: true }) })),
  };
}
export function envFromPostman(e: any): Env {
  return { id: uid(), name: e.name || 'environment', vars: (e.values ?? []).map((x: any) => ({ k: x.key ?? '', v: x.value == null ? '' : String(x.value), on: x.enabled !== false, ...(x.type === 'secret' ? { secret: true } : {}) })) };
}
export function envToPostman(e: Env, secrets = false): any {
  return {
    id: crypto.randomUUID(), name: e.name, _postman_variable_scope: 'environment',
    values: e.vars.map((v) => ({ key: v.k, value: v.secret && !secrets ? '' : v.v, type: v.secret ? 'secret' : 'default', enabled: v.on })),
  };
}
export function workspaceExport(w: Workspace): any {
  const ws = clone(w);
  delete ws.draft; delete ws.draftFrom;
  return { apiExplorer: 1, exported: new Date().toISOString(), workspace: ws };
}

// ── OpenAPI 3 / Swagger 2 ──
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];
function deref(doc: any, x: any, seen = new Set<string>()): any {
  if (!x || typeof x !== 'object' || typeof x.$ref !== 'string') return x;
  const ref: string = x.$ref;
  if (!ref.startsWith('#/') || seen.has(ref)) return {};
  let cur = doc;
  for (const p of ref.slice(2).split('/')) cur = cur?.[p.replace(/~1/g, '/').replace(/~0/g, '~')];
  return deref(doc, cur, new Set([...seen, ref]));
}
/** an example value from a JSON schema */
function sample(doc: any, s: any, depth = 0, seen = new Set<string>()): any {
  if (s?.$ref) { if (seen.has(s.$ref) || depth > 6) return {}; const r = s.$ref; s = deref(doc, s); seen = new Set([...seen, r]); }
  if (!s || typeof s !== 'object') return null;
  if (s.example !== undefined) return s.example;
  if (Array.isArray(s.examples) && s.examples.length) return s.examples[0];
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  if (s.const !== undefined) return s.const;
  if (s.allOf) return Object.assign({}, ...s.allOf.map((x: any) => sample(doc, x, depth + 1, seen)).filter((x: any) => x && typeof x === 'object'));
  if (s.oneOf || s.anyOf) return sample(doc, (s.oneOf ?? s.anyOf)[0], depth + 1, seen);
  const type = Array.isArray(s.type) ? s.type.find((t: string) => t !== 'null') : s.type ?? (s.properties ? 'object' : s.items ? 'array' : undefined);
  switch (type) {
    case 'object': {
      if (depth > 5) return {};
      const o: any = {};
      for (const [k, v] of Object.entries(s.properties ?? {})) o[k] = sample(doc, v, depth + 1, seen);
      return o;
    }
    case 'array': return depth > 5 ? [] : [sample(doc, s.items, depth + 1, seen)];
    case 'integer': case 'number': return s.minimum ?? 0;
    case 'boolean': return true;
    case 'string':
      return ({ 'date-time': new Date().toISOString(), date: new Date().toISOString().slice(0, 10), email: 'user@example.com', uuid: crypto.randomUUID(), uri: 'https://example.com', binary: '' } as Record<string, string>)[s.format] ?? 'string';
    default: return null;
  }
}
const str = (v: any) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v));

function secAuth(doc: any, reqs: any[] | undefined, schemes: any): Auth | undefined {
  if (!reqs) return undefined;
  if (!reqs.length || reqs.every((r) => !Object.keys(r).length)) return { type: 'none' };
  const name = Object.keys(reqs[0])[0];
  const s = deref(doc, schemes?.[name]);
  if (!s) return undefined;
  if ((s.type === 'http' && /^bearer$/i.test(s.scheme)) || s.type === 'oauth2' || s.type === 'openIdConnect') return { type: 'bearer', token: '{{token}}' };
  if ((s.type === 'http' && /^basic$/i.test(s.scheme)) || s.type === 'basic') return { type: 'basic', user: '{{username}}', pass: '{{password}}' };
  if (s.type === 'apiKey' && (s.in === 'header' || s.in === 'query')) return { type: 'apikey', key: s.name, value: '{{api_key}}', in: s.in };
  return undefined;
}

export function fromOpenApi(doc: any, w: string[] = []): Collection {
  const v3 = !!doc.openapi;
  let base = '';
  if (v3) {
    const srv = doc.servers?.[0];
    base = srv?.url ?? '';
    for (const [k, v] of Object.entries<any>(srv?.variables ?? {})) base = base.split(`{${k}}`).join(v.default ?? '');
    if (base.startsWith('/') || !base) w.push(`relative server URL "${base || '/'}": set base_url to the API's host`);
  } else {
    const scheme = doc.schemes?.includes('https') ? 'https' : doc.schemes?.[0] ?? 'https';
    base = doc.host ? `${scheme}://${doc.host}${doc.basePath ?? ''}` : doc.basePath ?? '';
    if (!doc.host) w.push('no host in the Swagger document: set base_url');
  }
  base = base.replace(/\/$/, '');
  const schemes = v3 ? doc.components?.securitySchemes : doc.securityDefinitions;
  const colAuth = secAuth(doc, doc.security, schemes) ?? { type: 'none' as const };
  const vars: KV[] = [{ k: 'base_url', v: base, on: true }];
  const addVar = (k: string, v = '', secret = false) => { if (!vars.some((x) => x.k === k)) vars.push({ k, v, on: true, ...(secret ? { secret } : {}) }); };
  const folders = new Map<string, Folder>();
  const root: Item[] = [];
  let n = 0;
  for (const [path, pi0] of Object.entries<any>(doc.paths ?? {})) {
    const pi = deref(doc, pi0);
    for (const m of METHODS) {
      const op = pi?.[m];
      if (!op) continue;
      n++;
      const params = [...(pi.parameters ?? []), ...(op.parameters ?? [])].map((p) => deref(doc, p));
      const qp: KV[] = [], headers: KV[] = [];
      let url = '{{base_url}}' + path.replace(/\{([^}]+)\}/g, (_x, k) => `{{${k}}}`);
      const body = newBody();
      for (const p of params) {
        const ex = str(p.example ?? (p.examples ? Object.values<any>(p.examples)[0]?.value : undefined) ?? (v3 ? sample(doc, p.schema) : p.default ?? p.enum?.[0] ?? sample(doc, p)));
        if (p.in === 'path') addVar(p.name, ex && ex !== 'string' ? ex : '');
        else if (p.in === 'query') qp.push({ k: p.name, v: ex === 'string' ? '' : ex, on: !!p.required, ...(p.description ? { desc: p.description } : {}) });
        else if (p.in === 'header') headers.push({ k: p.name, v: ex === 'string' ? '' : ex, on: !!p.required });
        else if (p.in === 'body') { body.mode = 'json'; body.raw = JSON.stringify(sample(doc, p.schema), null, 2); }
        else if (p.in === 'formData') {
          const multi = (op.consumes ?? doc.consumes ?? []).includes('multipart/form-data') || p.type === 'file';
          if (multi) { body.mode = 'multipart'; body.parts.push({ k: p.name, v: p.type === 'file' ? '' : ex, on: true, ...(p.type === 'file' ? { file: true } : {}) }); }
          else { if (body.mode !== 'multipart') body.mode = 'form'; body.form.push({ k: p.name, v: ex, on: !!p.required }); }
        }
      }
      if (v3 && op.requestBody) {
        const rb = deref(doc, op.requestBody);
        const content = rb?.content ?? {};
        const ct = Object.keys(content).find((c) => c.includes('json')) ?? Object.keys(content)[0];
        const mt = content[ct] ?? {};
        const ex = mt.example ?? (mt.examples ? deref(doc, Object.values<any>(mt.examples)[0])?.value : undefined) ?? sample(doc, mt.schema);
        if (ct?.includes('json')) { body.mode = 'json'; body.raw = JSON.stringify(ex, null, 2); }
        else if (ct === 'application/x-www-form-urlencoded' || ct === 'multipart/form-data') {
          const props = deref(doc, mt.schema)?.properties ?? {};
          for (const [k, s] of Object.entries<any>(props)) {
            const ds = deref(doc, s);
            if (ct === 'multipart/form-data') body.parts.push({ k, v: ds.format === 'binary' ? '' : str(sample(doc, ds)), on: true, ...(ds.format === 'binary' ? { file: true } : {}) });
            else body.form.push({ k, v: str(sample(doc, ds)), on: true });
          }
          body.mode = ct === 'multipart/form-data' ? 'multipart' : 'form';
        } else if (ct) {
          body.mode = ct.includes('xml') ? 'xml' : 'text'; body.raw = typeof ex === 'string' ? ex : '';
          headers.push({ k: 'Content-Type', v: ct, on: true });
        }
      }
      const enabled = qp.filter((q) => q.on);
      if (enabled.length) url += '?' + enabled.map((q) => `${q.k}=${q.v}`).join('&');
      const auth = secAuth(doc, op.security, schemes);
      const req = newReq({
        name: op.summary || op.operationId || `${m.toUpperCase()} ${path}`, method: m.toUpperCase(), url, headers, body,
        auth: auth ?? { type: 'inherit' }, params: [...enabled, ...qp.filter((q) => !q.on)],
        ...(op.description ? { doc: op.description } : {}),
      });
      if (auth?.type === 'bearer') addVar('token', '', true);
      const tag = op.tags?.[0];
      if (tag) {
        let f = folders.get(tag);
        if (!f) { f = { kind: 'folder', id: uid(), name: tag, items: [], open: false }; folders.set(tag, f); root.push(f); }
        f.items.push(req);
      } else root.push(req);
    }
  }
  if (colAuth.type === 'bearer') addVar('token', '', true);
  if (colAuth.type === 'basic') { addVar('username'); addVar('password', '', true); }
  if (colAuth.type === 'apikey') addVar('api_key', '', true);
  if (!n) w.push('no operation found in "paths"');
  return newCollection(doc.info?.title ? `${doc.info.title}${doc.info.version ? ' ' + doc.info.version : ''}` : 'OpenAPI', { items: root, vars, auth: colAuth, ...(doc.info?.description ? { doc: doc.info.description } : {}) });
}

// ── YAML: the subset OpenAPI documents use (block maps and lists, flow [] {}, quoted and block scalars, comments) ──
interface Line { ind: number; text: string; no: number }
export function parseYaml(src: string): any {
  const raw = src.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  const stripComment = (s: string) => {
    let q = '';
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (q) { if (c === q && (q === "'" || s[j - 1] !== '\\')) q = ''; continue; }
      if (c === '"' || c === "'") { if (j === 0 || /[\s:[{,-]/.test(s[j - 1])) q = c; continue; }
      if (c === '#' && (j === 0 || /\s/.test(s[j - 1]))) return s.slice(0, j).trimEnd();
    }
    return s.trimEnd();
  };
  const peek = (): Line | null => {
    while (i < raw.length) {
      const l = raw[i];
      const t = stripComment(l);
      if (!t.trim() || /^(---|\.\.\.)\s*$/.test(t) || /^%/.test(t)) { i++; continue; }
      return { ind: l.length - l.trimStart().length, text: t.trim(), no: i };
    }
    return null;
  };
  // the current line may be re-entered at a virtual indent ("- key: v" opens a map inside the list item)
  let virt: Line | null = null;
  const cur = () => virt ?? peek();
  const next = () => { if (virt) virt = null; else i++; };

  function scalar(s: string): any {
    s = s.trim();
    if (s === '' || s === '~' || s === 'null' || s === 'Null' || s === 'NULL') return null;
    if (/^(true|True|TRUE)$/.test(s)) return true;
    if (/^(false|False|FALSE)$/.test(s)) return false;
    if (/^[-+]?\d+$/.test(s)) return parseInt(s, 10);
    if (/^[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?$/.test(s)) return parseFloat(s);
    if (s[0] === '"') return JSON.parse(s.replace(/\\\//g, '/').replace(/\t/g, '\\t'));
    if (s[0] === "'") return s.slice(1, -1).replace(/''/g, "'");
    if (s[0] === '[' || s[0] === '{') return flow(s);
    if (s[0] === '&' || s[0] === '*') throw new Error(`line ${(cur()?.no ?? 0) + 1}: anchors and aliases are not supported`);
    return s;
  }
  function flow(s: string): any {
    let p = 0;
    const ws = () => { while (p < s.length && /\s/.test(s[p])) p++; };
    const val = (): any => {
      ws();
      if (s[p] === '[') { p++; const a: any[] = []; ws(); if (s[p] === ']') { p++; return a; } for (;;) { a.push(val()); ws(); if (s[p] === ',') { p++; continue; } if (s[p] === ']') { p++; return a; } throw new Error('bad flow list'); } }
      if (s[p] === '{') {
        p++; const o: any = {}; ws(); if (s[p] === '}') { p++; return o; }
        for (;;) { const k = val(); ws(); let v = null; if (s[p] === ':') { p++; v = val(); } o[String(k)] = v; ws(); if (s[p] === ',') { p++; continue; } if (s[p] === '}') { p++; return o; } throw new Error('bad flow map'); }
      }
      if (s[p] === '"' || s[p] === "'") {
        const q = s[p]; let j = p + 1;
        while (j < s.length && !(s[j] === q && (q === "'" ? s[j + 1] !== "'" : s[j - 1] !== '\\'))) j += q === "'" && s[j] === "'" ? 2 : 1;
        const t = s.slice(p, j + 1); p = j + 1; return scalar(t);
      }
      let j = p;
      while (j < s.length && !/[,\]}]/.test(s[j]) && !(s[j] === ':' && /[\s,\]}]/.test(s[j + 1] ?? ' '))) j++;
      const t = s.slice(p, j); p = j; return scalar(t);
    };
    return val();
  }
  function keySplit(t: string): [string, string] | null {
    if (t[0] === '"' || t[0] === "'") {
      const q = t[0]; let j = 1;
      while (j < t.length && !(t[j] === q && (q === "'" ? t[j + 1] !== "'" : t[j - 1] !== '\\'))) j += q === "'" && t[j] === "'" ? 2 : 1;
      const rest = t.slice(j + 1).trimStart();
      return rest.startsWith(':') ? [scalar(t.slice(0, j + 1)), rest.slice(1)] : null;
    }
    if (t[0] === '[' || t[0] === '{') return null;
    for (let j = 0; j < t.length; j++) if (t[j] === ':' && (j + 1 === t.length || t[j + 1] === ' ' || t[j + 1] === '\t')) return [t.slice(0, j).trim(), t.slice(j + 1)];
    return null;
  }
  function blockScalar(head: string, parentInd: number): string {
    const fold = head[0] === '>';
    const keep = head.includes('+'), strip = head.includes('-');
    const lines: string[] = [];
    let ind = -1;
    while (i < raw.length) {
      const l = raw[i];
      if (l.trim() === '') { lines.push(''); i++; continue; }
      const li = l.length - l.trimStart().length;
      if (li <= parentInd) break;
      if (ind < 0) ind = li;
      lines.push(l.slice(Math.min(ind, li)));
      i++;
    }
    while (!keep && lines.length && lines[lines.length - 1] === '') lines.pop();
    let out = fold ? lines.reduce((a, l, k) => (k === 0 ? l : l === '' ? a + '\n' : a.endsWith('\n') || /^\s/.test(l) ? a + l : a + ' ' + l), '') : lines.join('\n');
    if (!strip) out += '\n';
    return out;
  }
  function value(rest: string, ind: number): any {
    rest = rest.trim();
    if (rest[0] === '|' || rest[0] === '>') { next(); return blockScalar(rest, ind); }
    if (rest !== '') {
      next();
      // a quoted or plain scalar continued on more-indented lines
      if ((rest[0] === '[' || rest[0] === '{') && !balanced(rest)) {
        let acc = rest;
        for (let l = peek(); l && !balanced(acc); l = peek()) { acc += ' ' + l.text; i++; }
        return flow(acc);
      }
      let acc = rest;
      for (let l = peek(); l && l.ind > ind && !/^(- |-$)/.test(l.text) && !keySplit(l.text) && rest[0] !== '"' && rest[0] !== "'"; l = peek()) { acc += ' ' + l.text; i++; }
      return scalar(acc);
    }
    next();
    const n = cur();
    if (!n) return null;
    if (n.ind > ind) return block(n.ind);
    if (n.ind === ind && /^(- |-$)/.test(n.text)) return list(ind);
    return null;
  }
  const balanced = (s: string) => { let d = 0, q = ''; for (const c of s) { if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if (c === '[' || c === '{') d++; else if (c === ']' || c === '}') d--; } return d <= 0; };
  function list(ind: number): any[] {
    const a: any[] = [];
    for (let l = cur(); l && l.ind === ind && /^(- |-$)/.test(l.text); l = cur()) {
      const rest = l.text.slice(1);
      const off = rest.length - rest.trimStart().length + 1;
      const t = rest.trim();
      if (/^(- |-$)/.test(t)) { next(); virt = { ind: ind + off, text: t, no: l.no }; a.push(list(ind + off)); }
      else if (t && keySplit(t)) { next(); virt = { ind: ind + off, text: t, no: l.no }; a.push(map(ind + off)); }
      else a.push(value(t, ind));
    }
    return a;
  }
  function map(ind: number): any {
    const o: any = {};
    for (let l = cur(); l && l.ind === ind && !/^(- |-$)/.test(l.text); l = cur()) {
      const kv = keySplit(l.text);
      if (!kv) throw new Error(`line ${l.no + 1}: "key: value" expected`);
      if (kv[0] === '<<') throw new Error(`line ${l.no + 1}: merge keys are not supported`);
      o[kv[0]] = value(kv[1], ind);
    }
    return o;
  }
  function block(ind: number): any {
    const l = cur();
    if (!l) return null;
    if (/^(- |-$)/.test(l.text)) return list(ind);
    if (!keySplit(l.text)) { next(); return scalar(l.text); }
    return map(ind);
  }
  const first = cur();
  if (!first) return null;
  const out = block(first.ind);
  if (cur()) throw new Error(`line ${cur()!.no + 1}: unexpected indentation`);
  return out;
}
