// The agent avatar (ADR-0028, #754): the named agents draw their icon in the 28px circle, Claude with no role its logo, the person
// ("Você") the person icon; any other agent keeps the neutral monogram. One module for every screen that draws an avatar.

import { el } from './dom.js';
import { CLAUDE_LOGO } from './claude-logo.js';

const SVG = 'http://www.w3.org/2000/svg';
const COLOR_OF = { Athena: 'violet', Iris: 'blue', Argos: 'teal', Revisor: 'indigo' };

/** The colour of an agent's name (`violet`, `blue`, `teal`, `indigo`), or `null` for any other. */
export const agentColorOf = (name) => (typeof name === 'string' && Object.hasOwn(COLOR_OF, name) ? COLOR_OF[name] : null);

/** The circle with the first letter of `name`, in capitals; `?` when the name is empty. */
export function agentMonogram(name) {
  const initial = typeof name === 'string' ? (Array.from(name.trim())[0] ?? '') : '';
  const color = agentColorOf(name);
  return el('span', { class: `agent-monogram${color ? ` agent-monogram-${color}` : ''}`, 'aria-hidden': 'true' }, (initial || '?').toUpperCase());
}

// The drawing of each agent (#754), in a 32 frame, kept as data: `[tag, attributes, children?]`. The stroke is currentColor (set by the sheet), the triangle is the brand rose (class cc-agent-tri).
const STROKE = { stroke: 'currentColor', 'stroke-width': '2.4', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
const line = (d, cls) => ['path', { ...(cls ? { class: cls } : {}), d, ...STROKE }];
const ring = (cx, cy, r, cls) => ['circle', { ...(cls ? { class: cls } : {}), cx, cy, r, ...STROKE }];
const group = (cls, ...children) => ['g', { class: cls }, children];
const TRI = (d) => ['path', { class: 'cc-agent-tri', d }];
const ICONS = {
  athena: { label: 'Athena', body: [line('M8 9.5L16 12.5L24 9.5'), ring('11.6', '16.2', '3.6', 'cc-agent-blink'), ring('20.4', '16.2', '3.6', 'cc-agent-blink'), TRI('M14.6 21 L17.4 21 L16 23.6 Z')] },
  iris: { label: 'Iris', body: [line('M6.5 21A9.5 9.5 0 0 1 25.5 21', 'cc-agent-draw'), line('M11 21A5 5 0 0 1 21 21'), TRI('M14.4 23.6 L17.6 23.6 L16 26.4 Z')] },
  apollo: { label: 'Apollo', body: [ring('16', '16', '5'), group('cc-agent-rays', line('M16 5v3M16 24v3M5 16h3M24 16h3M8.2 8.2l2.1 2.1M21.7 21.7l2.1 2.1M8.2 23.8l2.1-2.1M21.7 10.3l2.1-2.1')), TRI('M14.4 14.6 L17.6 14.6 L16 17.4 Z')] },
  clio: { label: 'Clio', body: [line('M9 7h11a3 3 0 0 1 3 3v15H12a3 3 0 0 1-3-3Z'), line('M13 12h6', 'cc-agent-write'), line('M13 16h6', 'cc-agent-write cc-agent-w2'), TRI('M14.4 19.6 L17.6 19.6 L16 22.4 Z')] },
  argos: { label: 'Argos', body: [line('M5.5 16Q16 6 26.5 16Q16 26 5.5 16 Z'), group('cc-agent-look', TRI('M13.2 14.2 L18.8 14.2 L16 18.9 Z'))] },
  hefesto: { label: 'Hefesto', body: [group('cc-agent-ham', line('M9 9h9l3 3-3 3H9Z'), line('M13.5 15v11')), TRI('M19.4 21.6 L23.6 21.6 L21.5 25.2 Z')] },
  aglaia: { label: 'Aglaia', body: [group('cc-agent-spark', line('M16 6L18.4 13.6L26 16L18.4 18.4L16 26L13.6 18.4L6 16L13.6 13.6 Z')), TRI('M14.6 14.8 L17.4 14.8 L16 17.4 Z')] },
  // Erodos: the shield is provisional, until someone confirms where the name comes from (#754).
  erodos: { label: 'Erodos', body: [group('cc-agent-pulse', line('M16 5.5L24.5 8.8V15.5C24.5 20.8 20.8 24.6 16 26.5C11.2 24.6 7.5 20.8 7.5 15.5V8.8 Z')), TRI('M13.4 13.6 L18.6 13.6 L16 18 Z')] },
};
const ALIAS = { hephaestus: 'hefesto' };
const PERSON = [['circle', { cx: '16', cy: '11.5', r: '5' }], ['path', { d: 'M6.5 26.5c1.4-5 5-7.5 9.5-7.5s8.1 2.5 9.5 7.5' }]];

const nameKey = (name) => (typeof name === 'string' ? name.trim().toLowerCase() : '');

/** The key of the named agent's icon (`athena`, `iris`, ... `erodos`), the name read case-insensitively ("Hephaestus" is `hefesto`); `null` for any other. */
export function agentIconOf(name) {
  const key = ALIAS[nameKey(name)] ?? nameKey(name);
  return Object.hasOwn(ICONS, key) ? key : null;
}

/** (#754) Hidden from assistive tech where the name is written beside the icon; an image named for it where it is not. */
function describe(node, label, named) {
  if (named) node.setAttribute('aria-hidden', 'true');
  else {
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', label);
  }
}

function drawn([tag, attributes, children = []]) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  for (const child of children) node.append(drawn(child));
  return node;
}

function svgOf(className, size, drawing) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  for (const shape of drawing) svg.append(drawn(shape));
  return svg;
}

/** The person ("Você"): a bare 18px icon in the secondary text colour, for where a human is drawn with an avatar. `named`: "Você" is written beside it. */
export function personAvatar({ named = false } = {}) {
  const svg = svgOf('cc-agent-person', 18, PERSON);
  describe(svg, 'Você', named);
  return svg;
}

/**
 * The avatar of `name` in the 28px circle: the icon of a named agent, the logo of Claude, the person for "Você", the neutral monogram for
 * any other. `named` is true where the name is written next to it (the icon is then decoration).
 */
export function agentAvatar(name, { named = false } = {}) {
  const key = agentIconOf(name);
  if (key) {
    const svg = svgOf('cc-agent-icon', 20, ICONS[key].body);
    describe(svg, ICONS[key].label, named);
    return el('span', { class: 'cc-agent' }, svg);
  }
  if (nameKey(name) === 'claude') return el('span', { class: 'cc-agent' }, el('img', { class: 'cc-agent-claude', src: CLAUDE_LOGO, width: 18, height: 18, alt: named ? '' : 'Claude' }));
  if (nameKey(name) === 'você') return el('span', { class: 'cc-agent' }, personAvatar({ named }));
  return agentMonogram(name);
}
