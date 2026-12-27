// Per-topic look for the open-data tools. A topic page uses its own palette when the visitor
// lands on it from outside (data.gouv.fr, a search engine, a shared link); a visitor who arrives
// from another duvoux.net page keeps the terminal theme. The choice is made before paint by
// src/scripts/theme-init.js (class "topic-theme" on <html>) and can be flipped with the topic toggle.
// Palettes only redefine the --t-* variables, like MedicalHeader does for /rdv_medical.

export type Topic = 'tools' | 'profile' | 'chess' | 'fuel' | 'elections' | 'immo' | 'address' | 'health' | 'cve' | 'normes' | 'vivre' | 'noms' | 'prenoms' | 'parente' | 'meteo' | 'rappels' | 'parcoursup' | 'trains' | 'defibrillateur' | 'eau' | 'accidents' | 'rqth' | 'radio' | 'extinction' | 'lycees' | 'restaurants' | 'ondes' | 'strates';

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
  // Where to live: an atlas, the sea around a country of dots
  vivre: {
    dark: { bg: '#0c2832', green: '#eef6f4', dim: '#a9c3c6', blue: '#ffcf6b', yellow: '#ffcf6b', red: '#ff9f8a', cyan: '#8fe0cf', white: '#eef6f4', gray: '#90adb1' },
    light: { bg: '#dcebed', green: '#0f2f36', dim: '#41606a', blue: '#8a1f1a', yellow: '#8a1f1a', red: '#a3261c', cyan: '#0b5f56', white: '#0f2f36', gray: '#4b6a72' },
    band: 'none',
  },
  // Surnames: a station sign, indigo on lavender, and the vermilion of the journeys
  noms: {
    dark: { bg: '#15132b', green: '#f0eefb', dim: '#bbb6dc', blue: '#ff9d75', yellow: '#ff9d75', red: '#ff9d75', cyan: '#b9b4ff', white: '#f0eefb', gray: '#a19cc6' },
    light: { bg: '#e6e4f2', green: '#1d1a3a', dim: '#4e4a72', blue: '#a52c0a', yellow: '#a52c0a', red: '#a52c0a', cyan: '#3f338f', white: '#1d1a3a', gray: '#5a567e' },
    band: 'none',
  },
  // First names: red thread on a white name tape, sewn on pale blue cotton
  prenoms: {
    dark: { bg: '#10263a', green: '#eff6fb', dim: '#aec6d6', blue: '#ff8b8f', yellow: '#ff8b8f', red: '#ff8b8f', cyan: '#9fd0f0', white: '#eff6fb', gray: '#95afc0' },
    light: { bg: '#d9e7ef', green: '#12293a', dim: '#3c5667', blue: '#a30f19', yellow: '#a30f19', red: '#a30f19', cyan: '#174c91', white: '#12293a', gray: '#4a6475' },
    band: 'none',
  },
  // Family links: a slice of a trunk, ink on pale lichen, or dots of colour on dark bark
  parente: {
    dark: { bg: '#0d1814', green: '#eff6f0', dim: '#b3c4ba', blue: '#eff6f0', yellow: '#ffd83d', red: '#ff9d8f', cyan: '#8fe0d0', white: '#eff6f0', gray: '#9bb0a5' },
    light: { bg: '#dde8e0', green: '#10201a', dim: '#3e5449', blue: '#10201a', yellow: '#5c4a00', red: '#a3200f', cyan: '#0a5a4c', white: '#10201a', gray: '#4a5f54' },
    band: 'none',
  },
  // The weather of a day: the page takes its temperature (look-meteo.css sets the hue), these are the colours of 12 August 2003
  meteo: {
    dark: { bg: '#2b1b14', green: '#faf3f0', dim: '#dcc9c0', blue: '#faf3f0', yellow: '#faf3f0', red: '#faf3f0', cyan: '#faf3f0', white: '#faf3f0', gray: '#c3b0a7' },
    light: { bg: '#fcdfd0', green: '#2a1c15', dim: '#5e4436', blue: '#2a1c15', yellow: '#2a1c15', red: '#2a1c15', cyan: '#2a1c15', white: '#2a1c15', gray: '#694e40' },
    band: 'none',
  },
  // Product recalls: a supermarket, its pale speckled floor, black tills and fluorescent paper; or the same after closing time
  rappels: {
    dark: { bg: '#14181a', green: '#f4f6f1', dim: '#bac2bd', blue: '#e6ff2e', yellow: '#e6ff2e', red: '#ff8a70', cyan: '#7cf0da', white: '#f4f6f1', gray: '#a0a9a4' },
    light: { bg: '#e6e9e6', green: '#121618', dim: '#434c48', blue: '#121618', yellow: '#121618', red: '#b80f00', cyan: '#00594d', white: '#121618', gray: '#505955' },
    band: 'none',
  },
  // Parcoursup: the yellow corridor of a university, the doors along it and the indigo lecture hall behind them; at night the corridor is dark and light comes from the doors
  parcoursup: {
    dark: { bg: '#0f1130', green: '#fdf7e3', dim: '#c6c8e8', blue: '#ffdc5e', yellow: '#ffdc5e', red: '#ff9d86', cyan: '#8ee6e0', white: '#fdf7e3', gray: '#a9acd4' },
    light: { bg: '#ffdc5e', green: '#17194a', dim: '#44476b', blue: '#17194a', yellow: '#17194a', red: '#8f0f2c', cyan: '#17194a', white: '#17194a', gray: '#4c4f73' },
    band: 'none',
  },
  // Trains: the hall of a French station, where departures are written on blue and arrivals on green (look-trains.css turns the page), by day or at night
  trains: {
    dark: { bg: '#0a1a3c', green: '#ffffff', dim: '#bccaf0', blue: '#ffd21f', yellow: '#ffd21f', red: '#ffa08f', cyan: '#a8d4ff', white: '#ffffff', gray: '#a0b1de' },
    light: { bg: '#164aa8', green: '#ffffff', dim: '#dbe6ff', blue: '#ffe04d', yellow: '#ffe04d', red: '#ffc9bf', cyan: '#d4eaff', white: '#ffffff', gray: '#c6d6fa' },
    band: 'none',
  },
  // Defibrillators: the wall of a stairwell and the green of the way-out signs; with the light off, their phosphorescent paint (look-defibrillateur.css)
  defibrillateur: {
    dark: { bg: '#050b08', green: '#e9f7df', dim: '#a9c2a2', blue: '#cbff9c', yellow: '#f1c04f', red: '#ff8d84', cyan: '#8df08a', white: '#e9f7df', gray: '#93ab8e' },
    light: { bg: '#f3f7f2', green: '#0b2016', dim: '#4a6255', blue: '#00784a', yellow: '#805400', red: '#b3121a', cyan: '#00784a', white: '#0b2016', gray: '#5a6f63' },
    band: 'none',
  },
  // Tap water: the colour of the water, and the one ink of a bottle's label, ultramarine; deep water at night (look-eau.css)
  eau: {
    dark: { bg: '#003b41', green: '#e9fffb', dim: '#a9d8d2', blue: '#7df0e2', yellow: '#ffd56a', red: '#ffb0a1', cyan: '#7df0e2', white: '#e9fffb', gray: '#9ccbc5' },
    light: { bg: '#9fe3da', green: '#05303a', dim: '#1d4c56', blue: '#1a2fb5', yellow: '#1a2fb5', red: '#9c0d24', cyan: '#1a2fb5', white: '#05303a', gray: '#1d4c56' },
    band: 'none',
  },
  // Road accidents: the surface of the road, worn by day, wet at night, with its white paint and its signs (look-accidents.css)
  accidents: {
    dark: { bg: '#17191b', green: '#f1f1ec', dim: '#b9bdba', blue: '#8fc1ff', yellow: '#ffcd00', red: '#ff9a8f', cyan: '#8fc1ff', white: '#f1f1ec', gray: '#a4a9a6' },
    light: { bg: '#8e9291', green: '#0a0c0d', dim: '#1b2021', blue: '#0a0c0d', yellow: '#0a0c0d', red: '#5c0412', cyan: '#0a0c0d', white: '#0a0c0d', gray: '#1f2526' },
    band: 'none',
  },
  // Disabled worker status: a drawer of cardboard folders on a grey desk, by day or under a lamp (look-rqth.css)
  rqth: {
    dark: { bg: '#10141f', green: '#f2f4fa', dim: '#b7c0d4', blue: '#9cc4ff', yellow: '#ffd76a', red: '#ff9d92', cyan: '#9cc4ff', white: '#f2f4fa', gray: '#a2adc4' },
    light: { bg: '#eceef1', green: '#16203a', dim: '#4a5570', blue: '#0b4fb3', yellow: '#16203a', red: '#a8201a', cyan: '#0b4fb3', white: '#16203a', gray: '#5a6480' },
    band: 'none',
  },
  // Radio: a wall painted almond green and a shelf; at night, bottle green and the amber light of a dial (look-radio.css)
  radio: {
    dark: { bg: '#0e1a16', green: '#f3ead2', dim: '#b9c0aa', blue: '#ffb24a', yellow: '#ffb24a', red: '#ff8d6b', cyan: '#8fe3b0', white: '#f3ead2', gray: '#9da791' },
    light: { bg: '#b9c8a9', green: '#14201a', dim: '#34463b', blue: '#14201a', yellow: '#14201a', red: '#8a1a08', cyan: '#0c4a36', white: '#14201a', gray: '#3d4e43' },
    band: 'none',
  },
  // The end of the copper network and of 2G: a building cut open at night, its lamps and its copper wire; or on cream paper (look-extinction.css)
  extinction: {
    dark: { bg: '#0a0e26', green: '#f7efe0', dim: '#bfbad8', blue: '#ffb07a', yellow: '#ffd98a', red: '#ff9d8a', cyan: '#ffb07a', white: '#f7efe0', gray: '#a9a4c6' },
    light: { bg: '#f6ecdf', green: '#231d3f', dim: '#57506f', blue: '#9a3a05', yellow: '#231d3f', red: '#a11b12', cyan: '#9a3a05', white: '#231d3f', gray: '#655e7d' },
    band: 'none',
  },
  // Lycées: a page of an exercise book, French ruling and red margin, with a blackboard on it; at night the page goes navy blue (look-lycees.css)
  lycees: {
    dark: { bg: '#131a33', green: '#eceeff', dim: '#b4bde6', blue: '#b9c4ff', yellow: '#ffe45c', red: '#ff9aa9', cyan: '#b9c4ff', white: '#eceeff', gray: '#a3add8' },
    light: { bg: '#fdfcf6', green: '#1b2768', dim: '#47528c', blue: '#1b2768', yellow: '#1b2768', red: '#b3132f', cyan: '#1b2768', white: '#1b2768', gray: '#535d93' },
    band: 'none',
  },
  // The airwaves: international orange, the colour of what must be found at sea, and a receiver of brushed aluminium; at night, anthracite and embers (look-ondes.css)
  ondes: {
    dark: { bg: '#120d0b', green: '#ffe9dc', dim: '#d2b3a2', blue: '#ff9a5c', yellow: '#ffb27f', red: '#ff9d8a', cyan: '#ff9a5c', white: '#ffe9dc', gray: '#b99a89' },
    light: { bg: '#edefef', green: '#1a0c04', dim: '#5a4b43', blue: '#a33600', yellow: '#1a0c04', red: '#a5200c', cyan: '#a33600', white: '#1a0c04', gray: '#665750' },
    band: 'none',
  },
  // A place and what lies under it: pale limestone or basalt, the magenta of the grid of the old maps, coral for the houses (look-strates.css)
  strates: {
    dark: { bg: '#101413', green: '#edf0ec', dim: '#aab3ae', blue: '#f08fdc', yellow: '#edf0ec', red: '#ff7d78', cyan: '#f08fdc', white: '#edf0ec', gray: '#8f9994' },
    light: { bg: '#e4e6e3', green: '#1d2321', dim: '#505a55', blue: '#8d1f7a', yellow: '#1d2321', red: '#b8262c', cyan: '#8d1f7a', white: '#1d2321', gray: '#5c6661' },
    band: 'none',
  },
  // Restaurants: the burgundy awning of a café, its gold letters, and the street one sees from under it (look-restaurants.css)
  restaurants: {
    dark: { bg: '#16090e', green: '#fbeff1', dim: '#d3b4bc', blue: '#f3c766', yellow: '#f3c766', red: '#ff9d92', cyan: '#f3c766', white: '#fbeff1', gray: '#b5959e' },
    light: { bg: '#f7f4f5', green: '#2a0f18', dim: '#66444f', blue: '#7d1230', yellow: '#7d1230', red: '#a51d1d', cyan: '#7d1230', white: '#2a0f18', gray: '#70505a' },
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
  noms: 'family=Besley:wght@800&family=Hanken+Grotesk:wght@400;500;600;700',
  prenoms: 'family=Andika:wght@400;700&family=Playwrite+FR+Trad:wght@400',
  parente: 'family=Alegreya:wght@400;700&family=Alegreya+Sans:wght@400;700',
  meteo: 'family=Jost:wght@400;500;600',
  rappels: 'family=Archivo:wdth,wght@62..100,400..900&family=Chivo+Mono:wght@400;700&family=Doto:wght@800',
  parcoursup: 'family=Gabarito:wght@400..900',
  trains: 'family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600',
  defibrillateur: 'family=Atkinson+Hyperlegible+Next:wght@400;500;600;700;800',
  eau: 'family=Anybody:wdth,wght@50..150,800&family=Sofia+Sans:wght@400..800&family=Sofia+Sans+Semi+Condensed:wght@400..700',
  accidents: 'family=Encode+Sans:wdth,wght@75..125,100..900',
  rqth: 'family=Atkinson+Hyperlegible+Next:wght@400;500;600;700;800&family=Atkinson+Hyperlegible+Mono:wght@500;600',
  radio: 'family=Federo&family=Cabin:wght@400..700&family=Cabin+Condensed:wght@500;600;700&family=Yellowtail',
  extinction: 'family=Signika:wght@300..700',
  lycees: 'family=Playwrite+FR+Moderne:wght@400&family=Lexend:wght@400;500;600',
  restaurants: 'family=Limelight&family=Oleo+Script&family=Bungee&family=Afacad:wght@400..700',
  strates: 'family=Fira+Sans+Extra+Condensed:ital,wght@1,800&family=Fira+Sans:ital,wght@0,400;0,500;0,600;1,400;1,600',
  ondes: 'family=Radio+Canada+Big:wght@400..700&family=Radio+Canada:wdth,wght@75..100,300..700',
  vivre: 'family=Bricolage+Grotesque:wght@400;500;600;700;800',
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
