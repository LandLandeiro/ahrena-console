// #754: the agent avatar: the named agents draw their icon, Claude its logo, the person the person icon, any other agent the neutral monogram.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { UI_FOLDER } from '../../src/api/ui.ts';
import { instalarDomFalso } from './fake-dom.ts';

instalarDomFalso();
// @ts-expect-error: browser module, plain JavaScript
const { agentAvatar, agentIconOf, personAvatar } = await import('../../ui/agent-icon.js');
// @ts-expect-error: browser module, plain JavaScript
const { CLAUDE_LOGO } = await import('../../ui/claude-logo.js');
const css = readFileSync(`${UI_FOLDER}agent-icon.css`, 'utf8');
const index = readFileSync(`${UI_FOLDER}index.html`, 'utf8');

const MOVING: Record<string, string> = {
  Athena: 'cc-agent-blink',
  Iris: 'cc-agent-draw',
  Apollo: 'cc-agent-rays',
  Clio: 'cc-agent-write',
  Argos: 'cc-agent-look',
  Hefesto: 'cc-agent-ham',
  Aglaia: 'cc-agent-spark',
  Erodos: 'cc-agent-pulse',
};
const svgOf = (avatar: any) => avatar.childNodes[0];
const hasClass = (svg: any, cls: string) => svg.querySelector(`.${cls}`) !== null;
const attributesOf = (node: any): string[] => [...node.atributos.values(), ...node.children.flatMap(attributesOf)];

describe('#754: agentAvatar', () => {
  test('each named agent draws an svg with its moving part, in the 28px circle', () => {
    for (const [name, moving] of Object.entries(MOVING)) {
      const a = agentAvatar(name);
      assert.match(a.getAttribute('class'), /^cc-agent\b/, name);
      const svg = svgOf(a);
      assert.equal(svg.tagName.toLowerCase(), 'svg', name);
      assert.equal(svg.getAttribute('viewBox'), '0 0 32 32', name);
      assert.ok(hasClass(svg, moving), `${name}: ${moving}`);
      assert.ok(hasClass(svg, 'cc-agent-tri'), `${name}: the pink triangle`);
      assert.doesNotMatch(attributesOf(svg).join(' '), /#[0-9a-f]{3,8}\b/i, `${name}: no hand-written colour`);
    }
  });

  test('the name is read case-insensitively, and Hephaestus is Hefesto', () => {
    assert.equal(agentIconOf('ATHENA'), 'athena');
    assert.equal(agentIconOf(' iris '), 'iris');
    assert.equal(agentIconOf('Hephaestus'), 'hefesto');
    assert.equal(agentIconOf('hephaestus'), 'hefesto');
    assert.equal(agentIconOf('Revisor'), null);
    assert.equal(agentIconOf(undefined), null);
    assert.ok(hasClass(svgOf(agentAvatar('apollo')), 'cc-agent-rays'));
    assert.ok(hasClass(svgOf(agentAvatar('Hephaestus')), 'cc-agent-ham'));
  });

  test('Claude, with no role, draws the logo at 18px in its own colour', () => {
    for (const name of ['Claude', 'claude']) {
      const a = agentAvatar(name);
      const img = a.childNodes[0];
      assert.equal(img.tagName.toLowerCase(), 'img');
      assert.equal(img.getAttribute('class'), 'cc-agent-claude');
      assert.equal(img.getAttribute('src'), CLAUDE_LOGO);
      assert.match(CLAUDE_LOGO, /^data:image\/png;base64,/);
      assert.equal(img.getAttribute('width'), '18');
      assert.equal(img.getAttribute('height'), '18');
    }
  });

  test('"Você" draws the person svg in the secondary colour, and does not animate', () => {
    const p = personAvatar();
    const svg = p.tagName.toLowerCase() === 'svg' ? p : svgOf(p);
    assert.equal(svg.tagName.toLowerCase(), 'svg');
    assert.match(svg.getAttribute('class'), /cc-agent-person/);
    assert.ok(svg.querySelector('circle'));
    assert.match(css, /\.cc-agent-person \{[^}]*color:\s*var\(--muted\)/);
    assert.doesNotMatch(css, /cc-agent-person[^{]*\{[^}]*animation/);
    assert.ok(agentAvatar('Você').childNodes[0].getAttribute('class').includes('cc-agent-person'));
  });

  test('an unknown name keeps the neutral monogram', () => {
    const m = agentAvatar('Outro');
    assert.equal(m.getAttribute('class'), 'agent-monogram');
    assert.equal(m.textContent, 'O');
    assert.equal(m.getAttribute('aria-hidden'), 'true');
    assert.equal(agentAvatar('Codex').textContent, 'C');
    assert.equal(agentAvatar('').textContent, '?');
    assert.match(agentAvatar('Revisor').getAttribute('class'), /agent-monogram-indigo/);
  });

  test('aria: with the name beside it the icon is hidden, without it the icon is an image named for the agent', () => {
    for (const name of Object.keys(MOVING)) {
      const hidden = svgOf(agentAvatar(name, { named: true }));
      assert.equal(hidden.getAttribute('aria-hidden'), 'true', name);
      assert.equal(hidden.getAttribute('role'), null, name);
      assert.equal(hidden.getAttribute('aria-label'), null, name);
      const shown = svgOf(agentAvatar(name));
      assert.equal(shown.getAttribute('role'), 'img', name);
      assert.equal(shown.getAttribute('aria-label'), name, name);
      assert.equal(shown.getAttribute('aria-hidden'), null, name);
    }
    assert.equal(svgOf(agentAvatar('hephaestus')).getAttribute('aria-label'), 'Hefesto');
    assert.equal(agentAvatar('Claude').childNodes[0].getAttribute('alt'), 'Claude');
    assert.equal(agentAvatar('Claude', { named: true }).childNodes[0].getAttribute('alt'), '');
  });

  test('the person: hidden when "Você" is written beside it, an image named "Você" otherwise', () => {
    const find = (n: any) => (n.tagName.toLowerCase() === 'svg' ? n : svgOf(n));
    assert.equal(find(personAvatar({ named: true })).getAttribute('aria-hidden'), 'true');
    assert.equal(find(personAvatar()).getAttribute('role'), 'img');
    assert.equal(find(personAvatar()).getAttribute('aria-label'), 'Você');
  });
});

describe('#754: agent-icon.css', () => {
  test('no ai- class remains, in the sheet or in the module', () => {
    const js = readFileSync(`${UI_FOLDER}agent-icon.js`, 'utf8');
    assert.doesNotMatch(css, /(^|[^a-z-])ai-[a-z0-9]/);
    assert.doesNotMatch(js, /(^|[^a-z-])ai-[a-z0-9]/);
    assert.doesNotMatch(css, /@keyframes ai-/);
  });

  test('a reduced-motion block stops every avatar animation, the logo included', () => {
    const block = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/);
    assert.ok(block, 'the block');
    assert.match(block![1]!, /animation:\s*none/);
    assert.match(block![1]!, /\.cc-agent/);
    assert.match(block![1]!, /cc-agent-claude|\.cc-agent \*/);
  });

  test('animation only while working or on hover of the avatar', () => {
    const rules = [...css.matchAll(/([^{}]+)\{[^}]*animation:\s*cc-agent-[a-z]+[^}]*\}/g)];
    assert.ok(rules.length >= 9);
    for (const [, selector] of rules) {
      for (const s of selector!.split(',')) assert.match(s.trim(), /^(\.is-working \.cc-agent-[a-z0-9]+|\.cc-agent:hover \.cc-agent-[a-z0-9]+)$/, s);
    }
  });

  test('only transform, opacity and stroke-dashoffset animate, and no keyframe touches another property', () => {
    const frames = [...css.matchAll(/@keyframes (cc-agent-[a-z0-9]+)\s*\{((?:[^{}]*\{[^}]*\})+)\s*\}/g)];
    assert.ok(frames.length >= 8, 'the keyframes');
    const allowed = new Set(['transform', 'opacity', 'stroke-dashoffset']);
    for (const [, name, body] of frames) {
      const props = [...body!.matchAll(/\{([^}]*)\}/g)].flatMap((m) => m[1]!.split(';').map((d) => d.split(':')[0]!.trim()).filter(Boolean));
      assert.ok(props.length > 0, name);
      for (const p of props) assert.ok(allowed.has(p), `${name} animates ${p}`);
    }
    for (const [, prop] of css.matchAll(/transition(?:-property)?:\s*([a-z-]+)/g)) assert.ok(allowed.has(prop!), `transition ${prop}`);
  });

  test('no orange in the sheet, and the triangle takes the brand rose', () => {
    assert.doesNotMatch(css, /var\(--(?:orange|working|accent)[a-z0-9-]*\)/i);
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i);
    assert.match(css, /\.cc-agent-tri \{[^}]*var\(--rose\)/);
  });

  test('index.html links the renamed sheet, once', () => {
    assert.equal(index.split('/ui/agent-icon.css').length - 1, 1);
    assert.doesNotMatch(index, /agent-monogram\.css/);
  });

  test('the sidebar foot draws the person, hidden: "Você" is written beside it', () => {
    assert.doesNotMatch(index, />VC</);
    assert.match(index, /<span class="cc-avatar"[^>]*>\s*<svg[^>]*cc-agent-person[^>]*aria-hidden="true"/);
  });
});

describe('#754: the screens draw every avatar through agent-icon.js', () => {
  const read = (name: string) => readFileSync(`${UI_FOLDER}${name}`, 'utf8');
  test('no screen imports the old module, and the callers use agentAvatar', () => {
    for (const f of ['screens/wall.js', 'screens/sessions.js', 'screens/session-detail.js', 'screens/kanban.js']) {
      assert.doesNotMatch(read(f), /agent-monogram/, f);
      assert.match(read(f), /from '\.\.\/agent-icon\.js'/, f);
    }
  });

  test('is-working goes where the working state is drawn: the wall card and row, the sessions row, the running agent card', () => {
    assert.match(read('screens/wall.js'), /wall-row\$\{working \? ' is-working'/);
    assert.match(read('screens/wall.js'), /wall-card\$\{v\.state\.kind === 'working' \? ' is-working'/);
    assert.match(read('screens/sessions.js'), /session-row\$\{[^`]*=== 'working' \? ' is-working'/);
    assert.match(read('screens/kanban.js'), /a\.running \? ' is-working'/);
  });
});
