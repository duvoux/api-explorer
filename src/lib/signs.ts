// The signs of the buttons over every page (theme, header, full screen), drawn: as letters, a telephone lacks some
// of them and turns others into coloured pictures. Paths on a 20 x 20 grid, in the colour of the words beside them.
export const SIGNS = {
  up: 'm5 12 5-5 5 5',
  down: 'm5 8 5 5 5-5',
  full: 'M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4',
  cross: 'm5 5 10 10M15 5 5 15',
  moon: 'M15.500 12A6.500 6.500 0 0 1 8 4.500a6 6 0 1 0 7.500 7.500Z',
  sun: 'M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10 2.500v2M10 15.500v2M2.500 10h2M15.500 10h2M4.700 4.700l1.400 1.400M13.900 13.900l1.400 1.400M15.300 4.700l-1.400 1.400M6.100 13.900l-1.400 1.400',
  half: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM10 3v14M13 5v10',
};
export type Sign = keyof typeof SIGNS;
const NS = 'http://www.w3.org/2000/svg';

export function sign(name: Sign): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  for (const [k, v] of Object.entries({ class: 'ex-sign', viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  path.setAttribute('d', SIGNS[name]);
  svg.append(path);
  return svg;
}

/** A sign, then its words */
export function label(button: HTMLElement, name: Sign, words: string) {
  const span = document.createElement('span');
  span.textContent = words;
  button.replaceChildren(sign(name), span);
}
