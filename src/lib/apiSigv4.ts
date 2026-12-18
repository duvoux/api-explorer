// /api: AWS Signature Version 4, computed in the browser (WebCrypto): the keys never leave the page or the bridge.
// Signs host, x-amz-date, x-amz-content-sha256, x-amz-security-token and any x-amz-* header already set.

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function sha256(data: Uint8Array | string) {
  return hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
}
async function hmac(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, enc.encode(data));
}
/** RFC 3986 encoding, as SigV4 wants it */
const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const decodeSafe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

export interface SigV4Input {
  method: string; url: string; headers: [string, string][]; body: Uint8Array;
  accessKey: string; secretKey: string; sessionToken?: string; region: string; service: string; date?: Date;
  /** sign X-Amz-Content-Sha256 too (default; S3 requires it) */
  contentSha?: boolean;
}

/** guesses the service and region from an AWS endpoint (s3.eu-west-3.amazonaws.com, execute-api, lambda URLs…) */
export function guessAws(url: string): { service: string; region: string } | null {
  let h: string;
  try { h = new URL(url).hostname; } catch { return null; }
  const m = h.match(/^(?:[^.]+\.)?([a-z0-9-]+)\.([a-z]{2}(?:-gov)?-[a-z]+-\d)\.amazonaws\.com(?:\.cn)?$/);
  if (m) {
    const svc = m[1] === 'execute-api' ? 'execute-api' : m[1] === 'lambda-url' ? 'lambda' : m[1].replace(/^s3-.*/, 's3');
    return { service: svc, region: m[2] };
  }
  const g = h.match(/^([a-z0-9-]+)\.amazonaws\.com$/);
  if (g) return { service: g[1], region: 'us-east-1' };
  return null;
}

/** the headers to add to the request (Authorization, X-Amz-Date, X-Amz-Content-Sha256, X-Amz-Security-Token) */
export async function sigv4(i: SigV4Input): Promise<[string, string][]> {
  const u = new URL(i.url);
  const d = i.date ?? new Date();
  const amzDate = d.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = await sha256(i.body);
  const add: [string, string][] = [['X-Amz-Date', amzDate]];
  if (i.contentSha !== false) add.push(['X-Amz-Content-Sha256', payloadHash]);
  if (i.sessionToken) add.push(['X-Amz-Security-Token', i.sessionToken]);
  const all = new Map<string, string>();
  all.set('host', u.host);
  const norm = (v: string) => v.trim().replace(/\s+/g, ' ');
  for (const [k, v] of i.headers) {
    const n = k.toLowerCase();
    if (n.startsWith('x-amz-')) all.set(n, all.has(n) ? `${all.get(n)},${norm(v)}` : norm(v));
  }
  for (const [k, v] of add) all.set(k.toLowerCase(), v);
  const names = [...all.keys()].sort();
  const canonHeaders = names.map((n) => `${n}:${all.get(n)}\n`).join('');
  const signed = names.join(';');
  // S3 paths are encoded once, every other service twice
  const s3 = i.service === 's3';
  const path = u.pathname.split('/').map((seg) => (s3 ? rfc3986(decodeSafe(seg)) : rfc3986(rfc3986(decodeSafe(seg))))).join('/') || '/';
  const query = [...u.searchParams.entries()].map(([k, v]) => [rfc3986(k), rfc3986(v)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&');
  const canon = [i.method.toUpperCase(), path, query, canonHeaders, signed, payloadHash].join('\n');
  const scope = `${day}/${i.region}/${i.service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256(canon)].join('\n');
  let k = await hmac(enc.encode('AWS4' + i.secretKey), day);
  k = await hmac(k, i.region);
  k = await hmac(k, i.service);
  k = await hmac(k, 'aws4_request');
  const sig = hex(await hmac(k, toSign));
  return [...add, ['Authorization', `AWS4-HMAC-SHA256 Credential=${i.accessKey}/${scope}, SignedHeaders=${signed}, Signature=${sig}`]];
}
