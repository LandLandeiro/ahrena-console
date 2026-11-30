// #754: the Mural in Essencial shows what asks for you (the cards with their action), what is working (the row and its step), the repository, and the machine only
// when it is a remote one; the model, cost, tokens, branch and the conversation use are not drawn, and neither is the Exibir panel that would bring them back.
// Completo keeps what it had. A machine that is down shows its band, with role="status". Synthetic data only.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { ElementoFalso, documentoFalso, instalarDomFalso, useNodeListQueries } from './fake-dom.ts';

instalarDomFalso();
Object.assign(globalThis, {
  reportError: (e: unknown) => {
    throw e;
  },
  location: { pathname: '/ui/wall', search: '', hash: '' },
  history: { state: null, replaceState: () => {}, pushState: () => {} },
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
});

// @ts-expect-error: browser modules, plain JavaScript
const wall = await import('../../ui/screens/wall.js');
// @ts-expect-error: idem
const { setAppMode } = await import('../../ui/mode.js');
// @ts-expect-error: idem
const display = await import('../../ui/display.js');
// @ts-expect-error: idem
const { resetOpenStates } = await import('../../ui/open-action.js');
// @ts-expect-error: idem
const { resetMachineChoice } = await import('../../ui/machine-filter.js');

const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage, persist: false });
const until = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('did not happen in time');
    await new Promise((r) => setTimeout(r, 5));
  }
};

beforeEach(() => {
  useNodeListQueries(true);
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  display.resetDisplayMemory();
  mode('dev');
});
afterEach(() => {
  useNodeListQueries(false);
  delete (globalThis as Record<string, unknown>).localStorage;
  mode('dev');
});

type Card = Record<string, unknown>;
const session = (id: string, extra: Card = {}): Card => ({
  id,
  title: `Sessão ${id}`,
  project: 'projeto-exemplo',
  branch: 'feat/1-exemplo',
  status: 'active',
  state: 'active',
  since: '2026-10-20T12:00:00Z',
  activity: { type: 'tool', text: 'Rodar a bateria' },
  model: 'claude-opus-5-5',
  cost: { usd: 1.84, estimate: true },
  plan: { done: 1, total: 4, current: 'x' },
  context: { pct: 31 },
  open: { target: 'desktop', command: null },
  ...extra,
});
const blocked = (id: string, extra: Card = {}) => session(id, { status: 'waiting', state: 'waiting', attention: { level: 'blocked', reason: 'question' }, activity: { type: 'question', text: 'Confere a v0.0.36?' }, ...extra });
const LOCAL = { id: 'local', label: 'Esta máquina', state: 'connected' };
const WS = { id: 'ws', label: 'Workstation', state: 'connected' };
const WS_DOWN = { id: 'ws', label: 'Workstation', state: 'unreachable', lastReadAt: '2026-10-20T11:00:00Z' };

async function start(cards: Card[], extra: Card = {}) {
  resetOpenStates();
  resetMachineChoice();
  const area = new ElementoFalso('main');
  const leave = new AbortController();
  const followers: (() => void)[] = [];
  const ctx = {
    params: {},
    signal: leave.signal,
    read: async (route: string) => (route.startsWith('/api/new-session/folders') ? { folders: [], targets: {} } : structuredClone({ version: 1, count: { all: cards.length }, cards, ...extra })),
    write: async () => ({ ok: true }),
    onChange: () => {},
    onRestart: () => {},
    onModeChange: (f: () => void) => void followers.push(f),
    counter: () => {},
    title: () => {},
    navigate: () => {},
    liveState: () => 'live',
  };
  const stop = (await wall.mount(area, ctx)) as () => void;
  await until(() => area.querySelector('[data-session]') !== null);
  return { area, stop, followers };
}
const text = (area: ElementoFalso, id: string, selector: string) => area.querySelector(`[data-session="${id}"]`)?.querySelector(selector)?.textContent ?? null;
const buttons = (area: ElementoFalso) => (Array.from(area.querySelector('.wall-top-act')!.querySelectorAll('button')) as ElementoFalso[]).map((b) => b.textContent);
const cards = () => [blocked('card-1', { context: { pct: 85 } }), session('row-1')];

describe('#754 the Mural in Essencial shows what the person follows', () => {
  test('the card keeps its ask and its action, the row keeps its step, and both name the repository', async () => {
    mode('project');
    const { area, stop } = await start(cards());
    assert.equal(text(area, 'card-1', '.wall-ask'), 'Confere a v0.0.36?');
    assert.ok(area.querySelector('[data-session="card-1"] .wall-act'), 'the action of the card');
    assert.equal(text(area, 'card-1', '[data-foot="step"]'), 'Passo 2 de 4');
    assert.equal(text(area, 'row-1', '.wall-ratio'), 'passo 2 de 4');
    assert.equal(text(area, 'card-1', '.wall-repo'), 'projeto-exemplo');
    assert.equal(text(area, 'row-1', '.wall-repo'), 'projeto-exemplo');
    stop();
  });

  test('no model, cost, tokens, branch or usage line, even when the stored choice of Essencial ticks them', async () => {
    store.set(display.DISPLAY_KEY_PROJECT, JSON.stringify({ v: 1, density: 'compact', show: { model: true, usage: true, branch: true } }));
    mode('project');
    const { area, stop } = await start(cards());
    assert.equal(area.querySelector('.wall-tech'), null);
    assert.equal(area.textContent.includes('claude-opus'), false);
    assert.equal(area.textContent.includes('feat/1-exemplo'), false);
    assert.equal(area.textContent.includes('US$'), false);
    stop();
  });

  test('a stored choice that hides the step and the machine does not hide them in Essencial, which has no panel to bring them back', async () => {
    store.set(display.DISPLAY_KEY_PROJECT, JSON.stringify({ v: 1, show: { plan: false, machine: false } }));
    mode('project');
    const { area, stop } = await start([blocked('remote-card', { machine: WS }), session('row-1')], { machines: [LOCAL, WS] });
    assert.equal(text(area, 'row-1', '.wall-ratio'), 'passo 2 de 4');
    assert.equal(text(area, 'remote-card', '[data-foot="step"]'), 'Passo 2 de 4');
    assert.equal(text(area, 'remote-card', '.mf-mach'), 'Workstation');
    stop();
  });

  test('the conversation use is no number and no bar: at 85% only the warning sentence stays', async () => {
    mode('project');
    const { area, stop } = await start([blocked('card-1', { context: { pct: 85 }, plan: null })]);
    assert.equal(text(area, 'card-1', '[data-foot="usage"]'), 'Conversa quase cheia');
    assert.equal(area.querySelector('[data-bar="context"]'), null);
    assert.equal(area.textContent.includes('Uso da conversa'), false);
    assert.equal(area.textContent.includes('85%'), false);
    stop();
  });

  test('the Exibir panel is not drawn', async () => {
    mode('project');
    const { area, stop } = await start(cards());
    assert.equal(buttons(area).includes('Exibir'), false);
    assert.ok(buttons(area).includes('Nova sessão'));
    stop();
  });

  test('the machine: a remote one is named, this one is not, even with a remote known', async () => {
    mode('project');
    const { area, stop } = await start([blocked('local-card', { machine: LOCAL }), blocked('remote-card', { machine: WS })], { machines: [LOCAL, WS] });
    assert.equal(text(area, 'local-card', '.mf-mach'), null);
    assert.equal(text(area, 'remote-card', '.mf-mach'), 'Workstation');
    stop();
  });

  test('a machine that is down puts a band with role="status" on the Mural', async () => {
    mode('project');
    const { area, stop } = await start([session('row-1')], { machines: [LOCAL, WS_DOWN] });
    const band = area.querySelector('.mf-notice');
    assert.ok(band, 'the band');
    assert.equal(band.getAttribute('role'), 'status');
    assert.ok(band.textContent.includes('Workstation'));
    stop();
  });
});

describe('#754 Completo keeps what it had on the Mural', () => {
  test('the Exibir panel, the compact line, the usage bar from 90% and the repository are there', async () => {
    display.chooseDensity('compact');
    const { area, stop } = await start([blocked('card-1', { context: { pct: 93 }, plan: null }), session('row-1')]);
    assert.ok(buttons(area).includes('Exibir'));
    assert.equal(text(area, 'row-1', '.wall-tech'), 'claude-opus-5-5 · ~US$ 1,84 · uso 31% · feat/1-exemplo');
    assert.equal(text(area, 'card-1', '[data-foot="usage"]'), 'Uso da conversa 93%');
    assert.ok(area.querySelector('[data-bar="context"]'));
    assert.equal(text(area, 'card-1', '.wall-repo'), 'projeto-exemplo');
    stop();
  });
});

describe('#754 a switch of the mode redraws the Mural in place', () => {
  test('Completo to Essencial takes the Exibir panel and the technical line out; the way back brings them', async () => {
    display.chooseDensity('compact');
    const { area, stop, followers } = await start(cards());
    assert.ok(buttons(area).includes('Exibir'));
    assert.ok(area.querySelector('.wall-tech'));
    mode('project');
    followers.forEach((f) => f());
    await until(() => !buttons(area).includes('Exibir'));
    assert.equal(area.querySelector('.wall-tech'), null);
    mode('dev');
    followers.forEach((f) => f());
    await until(() => buttons(area).includes('Exibir'));
    assert.ok(area.querySelector('.wall-tech'));
    stop();
  });
});
