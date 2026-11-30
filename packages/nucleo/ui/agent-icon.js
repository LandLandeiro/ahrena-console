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

// The drawing of each agent, in a 32 frame: the stroke is currentColor (set by the sheet), the triangle is the brand rose (class cc-agent-tri).
const S = 'stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const TRI = (d) => `<path class="cc-agent-tri" d="${d}"/>`;
const ICONS = {
  athena: { label: 'Athena', body: `<path d="M8 9.5L16 12.5L24 9.5" ${S}/><circle class="cc-agent-blink" cx="11.6" cy="16.2" r="3.6" ${S}/><circle class="cc-agent-blink" cx="20.4" cy="16.2" r="3.6" ${S}/>${TRI('M14.6 21 L17.4 21 L16 23.6 Z')}` },
  iris: { label: 'Iris', body: `<path class="cc-agent-draw" d="M6.5 21A9.5 9.5 0 0 1 25.5 21" ${S}/><path d="M11 21A5 5 0 0 1 21 21" ${S}/>${TRI('M14.4 23.6 L17.6 23.6 L16 26.4 Z')}` },
  apollo: { label: 'Apollo', body: `<circle cx="16" cy="16" r="5" ${S}/><g class="cc-agent-rays"><path d="M16 5v3M16 24v3M5 16h3M24 16h3M8.2 8.2l2.1 2.1M21.7 21.7l2.1 2.1M8.2 23.8l2.1-2.1M21.7 10.3l2.1-2.1" ${S}/></g>${TRI('M14.4 14.6 L17.6 14.6 L16 17.4 Z')}` },
  clio: { label: 'Clio', body: [`<path d="M9 7h11a3 3 0 0 1 3 3v15H12a3 3 0 0 1-3-3Z" ${S}/>`, `<path class="cc-agent-write" d="M13 12h6" ${S}/>`, `<path class="cc-agent-write cc-agent-w2" d="M13 16h6" ${S}/>`, TRI('M14.4 19.6 L17.6 19.6 L16 22.4 Z')].join('') },
  argos: { label: 'Argos', body: `<path d="M5.5 16Q16 6 26.5 16Q16 26 5.5 16 Z" ${S}/><g class="cc-agent-look">${TRI('M13.2 14.2 L18.8 14.2 L16 18.9 Z')}</g>` },
  hefesto: { label: 'Hefesto', body: `<g class="cc-agent-ham"><path d="M9 9h9l3 3-3 3H9Z" ${S}/><path d="M13.5 15v11" ${S}/></g>${TRI('M19.4 21.6 L23.6 21.6 L21.5 25.2 Z')}` },
  aglaia: { label: 'Aglaia', body: `<g class="cc-agent-spark"><path d="M16 6L18.4 13.6L26 16L18.4 18.4L16 26L13.6 18.4L6 16L13.6 13.6 Z" ${S}/></g>${TRI('M14.6 14.8 L17.4 14.8 L16 17.4 Z')}` },
  // Erodos: the shield is provisional, until someone confirms where the name comes from (#754).
  erodos: { label: 'Erodos', body: `<g class="cc-agent-pulse"><path d="M16 5.5L24.5 8.8V15.5C24.5 20.8 20.8 24.6 16 26.5C11.2 24.6 7.5 20.8 7.5 15.5V8.8 Z" ${S}/></g>${TRI('M13.4 13.6 L18.6 13.6 L16 18 Z')}` },
};
const ALIAS = { hephaestus: 'hefesto' };
const PERSON = '<circle cx="16" cy="11.5" r="5"/><path d="M6.5 26.5c1.4-5 5-7.5 9.5-7.5s8.1 2.5 9.5 7.5"/>';

const nameKey = (name) => (typeof name === 'string' ? name.trim().toLowerCase() : '');

/** The key of the named agent's icon (`athena`, `iris`, ... `erodos`), the name read case-insensitively ("Hephaestus" is `hefesto`); `null` for any other. */
export function agentIconOf(name) {
  const key = ALIAS[nameKey(name)] ?? nameKey(name);
  return Object.hasOwn(ICONS, key) ? key : null;
}

/** Hidden from assistive tech where the name is written beside the icon; an image named for it where it is not. */
function describe(node, label, named) {
  if (named) node.setAttribute('aria-hidden', 'true');
  else {
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', label);
  }
}

function svgOf(className, size, inner) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.innerHTML = inner;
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
