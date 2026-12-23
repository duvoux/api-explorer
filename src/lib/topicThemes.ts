// Per-topic look for the open-data tools. A topic page uses its own palette when the visitor
// lands on it from outside (data.gouv.fr, a search engine, a shared link); a visitor who arrives
// from another duvoux.net page keeps the terminal theme. The choice is made before paint by
// src/scripts/theme-init.js (class "topic-theme" on <html>) and can be flipped with the topic toggle.
// Palettes only redefine the --t-* variables, like MedicalHeader does for /rdv_medical.

export type Topic = 'tools' | 'profile' | 'chess' | 'fuel' | 'elections' | 'immo' | 'address' | 'health' | 'cve' | 'normes';

type Palette = Record<'bg' | 'green' | 'dim' | 'blue' | 'yellow' | 'red' | 'cyan' | 'white' | 'gray', string>;

interface TopicTheme {
  dark: Palette;
  light: Palette;
  /** Thin band across the top of the page */
  band: string;
}

export const TOPIC_THEMES: Record<Topic, TopicTheme> = {
  // Technical tools (AWS, Kubernetes, Terraform, databases, API, DNS…): a control room, graphite and lime
  tools: {
    dark: { bg: '#161a18', green: '#f1f4f2', dim: '#a9b3af', blue: '#c8f560', yellow: '#ffcf5c', red: '#ff8a5c', cyan: '#8fd8e8', white: '#f1f4f2', gray: '#8f9995' },
    light: { bg: '#f3f5f2', green: '#161a18', dim: '#53605a', blue: '#3f6212', yellow: '#805400', red: '#b83a0c', cyan: '#0e6377', white: '#161a18', gray: '#626e69' },
    band: 'none',
  },
  // Personal pages: the night and the daylight around the glass cube of the home page
  profile: {
    dark: { bg: '#10151f', green: '#f3f5f8', dim: '#c3cddb', blue: '#ffb07f', yellow: '#ffcf7a', red: '#ff8f86', cyan: '#a9c6ff', white: '#f3f5f8', gray: '#9aa7bb' },
    light: { bg: '#eef1f6', green: '#10151f', dim: '#47536a', blue: '#a8430c', yellow: '#7d5200', red: '#b3261e', cyan: '#234fa8', white: '#10151f', gray: '#5b677e' },
    band: 'none',
  },
  // Chess: an evening at the club, green baize, ivory and a paper score sheet
  chess: {
    dark: { bg: '#12251d', green: '#f4ecd8', dim: '#c2c6ae', blue: '#f0c375', yellow: '#f0c375', red: '#ff9a84', cyan: '#a8d5c0', white: '#f4ecd8', gray: '#9fa892' },
    light: { bg: '#efe8d6', green: '#1d2a22', dim: '#55594a', blue: '#7a4310', yellow: '#7a4f00', red: '#a32a18', cyan: '#1f5c48', white: '#1d2a22', gray: '#66685a' },
    band: 'none',
  },
  // Road map: paper, ink and motorway yellow; at night, the same map in the dark
  fuel: {
    dark: { bg: '#14181d', green: '#f3efe2', dim: '#b9b3a2', blue: '#9db0ff', yellow: '#ffcf33', red: '#ff8a7f', cyan: '#9db0ff', white: '#f3efe2', gray: '#9a9484' },
    light: { bg: '#f4f1e4', green: '#1b1b1b', dim: '#5a5546', blue: '#1536c9', yellow: '#855300', red: '#b81510', cyan: '#1536c9', white: '#1b1b1b', gray: '#6a6454' },
    band: 'none',
  },
  // Printed election notice: deep blue on white paper; at night, the same blue on ink
  elections: {
    dark: { bg: '#0d1026', green: '#eceefb', dim: '#b3b8da', blue: '#a9b0ff', yellow: '#f0c36a', red: '#ff948c', cyan: '#a9b0ff', white: '#eceefb', gray: '#959bc0' },
    light: { bg: '#ffffff', green: '#161a3a', dim: '#474c6e', blue: '#000091', yellow: '#7a4b00', red: '#c1000d', cyan: '#000091', white: '#161a3a', gray: '#5c6180' },
    band: 'none',
  },
  // Housing: a façade in daylight, limestone and zinc; the same at dusk
  immo: {
    dark: { bg: '#101d2b', green: '#f3ecdf', dim: '#aebdcb', blue: '#93c5ec', yellow: '#ffc978', red: '#ff9d85', cyan: '#a3d3c6', white: '#f3ecdf', gray: '#94a5b4' },
    light: { bg: '#f4f6f8', green: '#17324d', dim: '#4a5d6e', blue: '#1b5583', yellow: '#7d4e08', red: '#a83218', cyan: '#2c5d53', white: '#17293b', gray: '#5a6a78' },
    band: 'none',
  },
  // The street sign: limestone wall, enamel blue and its green border; at night, the same wall under a street lamp
  address: {
    dark: { bg: '#17171c', green: '#7fd6a8', dim: '#b6b9c6', blue: '#a9c4ff', yellow: '#f3c667', red: '#ff9d92', cyan: '#a9c4ff', white: '#eef1f6', gray: '#a4a7b5' },
    light: { bg: '#d8cbb2', green: '#0b5a39', dim: '#4c4a44', blue: '#0c3d94', yellow: '#7a4b00', red: '#a51d1d', cyan: '#0c3d94', white: '#14233d', gray: '#565044' },
    band: 'none',
  },
  // Health: a pink page, aubergine ink, orange-red answers, the green of the pharmacy cross
  health: {
    dark: { bg: '#2a1322', green: '#ffe7ec', dim: '#e2b9c8', blue: '#ff9d80', yellow: '#ffc46b', red: '#ff9d80', cyan: '#ffb7a1', white: '#ffe7ec', gray: '#c79fb0' },
    light: { bg: '#ffd7e0', green: '#2a1220', dim: '#6a3a53', blue: '#a82a0c', yellow: '#7a4300', red: '#b02a0a', cyan: '#8f2408', white: '#2a1220', gray: '#6f4059' },
    band: 'none',
  },
  // Security: a radar, on polar chart paper by day, in an aubergine night
  cve: {
    dark: { bg: '#1d0c20', green: '#ffffff', dim: '#dcc3d0', blue: '#ffb27f', yellow: '#ffc56b', red: '#ff7a6b', cyan: '#ffc2a3', white: '#fff6f4', gray: '#b79bac' },
    light: { bg: '#fdf5f6', green: '#2b0f2e', dim: '#6a4a62', blue: '#8a1c55', yellow: '#8a4a00', red: '#b8152b', cyan: '#8a1c55', white: '#2b0f2e', gray: '#7a5c72' },
    band: 'none',
  },
  // Standards: a white library with coloured spines; in the evening, a reading room in walnut
  normes: {
    dark: { bg: '#171412', green: '#f5eee4', dim: '#beb2a3', blue: '#9dbcff', yellow: '#ffc72e', red: '#ff8f80', cyan: '#9dbcff', white: '#f5eee4', gray: '#a39788' },
    light: { bg: '#ffffff', green: '#14161c', dim: '#4d5362', blue: '#1a4fb8', yellow: '#7a5200', red: '#b3261a', cyan: '#1a4fb8', white: '#14161c', gray: '#5f6575' },
    band: 'none',
  },
};

/** Lettering of the redesigned topics: their Google Fonts query */
const FONTS: Record<Topic, string> = {
  tools: 'family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500',
  profile: 'family=Instrument+Sans:wght@400;500;600;700',
  chess: 'family=Libre+Caslon+Display&family=Libre+Franklin:wght@400;500;600;700',
  fuel: 'family=Overpass:wght@400;600;800;900',
  immo: 'family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Figtree:wght@400;500;600;700',
  elections: 'family=Public+Sans:wght@400;500;700;800&family=Newsreader:opsz,wght@6..72,500',
  health: 'family=Onest:wght@400;500;600;700',
  cve: 'family=Familjen+Grotesk:wght@400;500;600;700',
  normes: 'family=Rethink+Sans:wght@400;500;600;700;800',
  address: 'family=Oswald:wght@500;600&family=Work+Sans:wght@400;500;600;700',
};
/** A topic is redesigned as soon as it has its own stylesheet, src/styles/look-<topic>.css */
const looks = import.meta.glob('../styles/look-*.css', { query: '?url' });
/** Not shown yet: these pages keep the terminal look */
export const LATER: Topic[] = [];
export const REDONE = Object.fromEntries(Object.entries(FONTS).filter(([topic]) => !LATER.includes(topic as Topic) && `../styles/look-${topic}.css` in looks)) as Partial<Record<Topic, string>>;

const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--t-${k}:${v};`).join('');

/** CSS for one topic: dark by default, light when chosen explicitly or by the system */
export function topicCss(topic: Topic): string {
  const t = TOPIC_THEMES[topic];
  const sel = `html.topic-theme[data-topic="${topic}"]`;
  const toggle = `html:not(.topic-theme) #topic-toggle .on-topic, html.topic-theme #topic-toggle .on-site{display:none}`;
  const colours = [
    `${sel}{${vars(t.dark)}}`,
    `${sel}[data-theme="light"]{${vars(t.light)}}`,
    `@media (prefers-color-scheme: light){${sel}:not([data-theme="dark"]){${vars(t.light)}}}`,
    toggle,
  ];
  if (REDONE[topic]) return colours.join('\n');
  return [
    ...colours,
    `${sel} body{background-image:radial-gradient(ellipse at top, color-mix(in srgb, var(--t-green) 9%, transparent), transparent 55%);background-attachment:fixed}`,
    `${sel} body::before{content:"";position:fixed;inset:0 0 auto 0;height:4px;z-index:50;background:${t.band}}`,
  ].join('\n');
}
