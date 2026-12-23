// Long reading pages (/<tool>/securite): anchors of the headings, and flags, paths and addresses of a sentence set as code.

/** "Qui parle à qui" → "qui-parle-a-qui" */
export const slug = (h: string) => h.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const CODE = /(^|[\s(«“"'’])(--[a-z][\w-]*|~\/[\w./-]*[\w/]|127\.0\.0\.1(?::\d+)?|[\w-]+-(?:bridge|key)\.(?:py|pem))(?![\w-])/g;
/** The sentence, unchanged, with its technical words in a span the control-room look sets as code */
export const withCode = (s: string) => esc(s).replace(CODE, '$1<span class="sc-code">$2</span>');
