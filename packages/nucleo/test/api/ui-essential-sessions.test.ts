// #754: Sessões in Essencial keeps its name and its words: the columns Sessão, Estado and Atualizada, with search, the state filter and "Precisa de você"; no mono
// id, no duration, agents, cost, folder or message, no folder filter or order, and the machine filter only when a remote is down. Dev keeps its table.
// Synthetic data only.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { ElementoFalso, documentoFalso, instalarDomFalso, texto } from './fake-dom.ts';

instalarDomFalso();
const page = { pathname: '/ui/sessions', search: '', hash: '' };
Object.assign(globalThis, {
  location: page,
  history: { state: null, replaceState: () => {}, pushState: () => {} },
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  getComputedStyle: () => ({ getPropertyValue: () => '', paddingBottom: '0' }),
});

// @ts-expect-error: browser modules, plain JavaScript
const sessions = await import('../../ui/screens/sessions.js');
// @ts-expect-error: idem
const { setAppMode } = await import('../../ui/mode.js');
// @ts-expect-error: idem
const { tabsFor } = await import('../../ui/screens.js');
// @ts-expect-error: idem
const { resetMachineChoice } = await import('../../ui/machine-filter.js');

const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage: { getItem: () => null, setItem: () => {} }, persist: false });
const all = (n: ElementoFalso, sel: string) => n.querySelectorAll(sel) as ElementoFalso[];
const NOW = Date.now();
const iso = (secondsAgo: number) => new Date(NOW - secondsAgo * 1000).toISOString();

const item = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: 'Corrigir o retry do pagamento',
  status: 'active',
  attention: null,
  lastActivity: iso(120),
  startedAt: iso(3600),
  durationMs: 35 * 60_000,
  agents: 3,
  costUsd: 1.8,
  cwd: '/simulacao/projeto-exemplo',
  running: true,
  open: null,
  machine: { id: 'local', label: 'Esta máquina' },
  account: null,
  ...extra,
});
const local = { id: 'local', label: 'Esta máquina', state: 'connected', reason: null, lastReadAt: null };
const remote = (extra = {}) => ({ id: 'ws', label: 'Workstation', state: 'connected', reason: null, lastReadAt: iso(5), ...extra });
const list = (items: unknown[], machines: unknown[] = [local]) => ({ registered: items.length, total: items.length, page: 1, pages: 1, perPage: 10, items, directories: ['/simulacao/projeto-exemplo'], counts: { active: items.length }, machines, byMachine: [] });

async function open(body: unknown) {
  const link = new ElementoFalso('link');
  link.setAttribute('data-screen', 'sessions');
  // The fake DOM link has no `loaded`, and the screen awaits it (#754).
  (link as unknown as { loaded: Promise<void> }).loaded = Promise.resolve();
  documentoFalso.head.append(link);
  const leave = new AbortController();
  const area = new ElementoFalso('main');
  await sessions.mount(area, {
    params: {},
    signal: leave.signal,
    read: async (route: string) => (route.startsWith('/api/sessions') ? structuredClone(body) : []),
    write: async () => ({}),
    onChange: () => {},
    onRestart: () => {},
    liveState: () => 'live',
    counter: () => {},
    title: () => {},
    navigate: () => {},
  });
  return { area, leave };
}

let scope: AbortController | null = null;
beforeEach(() => {
  mode('dev');
  resetMachineChoice();
  documentoFalso.head.replaceChildren();
});
afterEach(() => {
  scope?.abort();
  scope = null;
  mode('dev');
});

describe('#754 Sessões in Completo stays as it is', () => {
  test('seven columns, the id, the folder and "rodando ·", "Sessão" and "Nova sessão"', async () => {
    const o = await open(list([item('11111111-aaaa-bbbb')]));
    scope = o.leave;
    assert.deepEqual(all(o.area, 'th').map((t) => texto(t)), ['Sessão', 'Estado', 'Máquina', 'Duração', 'Atualizada', 'Mensagem', 'Abrir']);
    assert.match(texto(o.area), /Nova sessão/);
    assert.match(texto(o.area), /11111111/);
    assert.match(texto(o.area), /rodando ·/);
  });
});

describe('#754 the tab row of Sessões', () => {
  const labels = (m: 'dev' | 'project') => tabsFor('sessions', m).tabs.map((t: { label: string }) => t.label);

  test('Eventos is a tab of Completo only, through the `mode` of the tab set', () => {
    assert.ok(labels('dev').includes('Eventos'));
    assert.equal(labels('project').includes('Eventos'), false);
    assert.deepEqual(labels('project'), ['Sessões', 'Encerradas', 'Por estado']);
  });

  test('a person who is on Eventos keeps the tab under their feet', () => {
    assert.ok(tabsFor('feed', 'project').tabs.some((t: { label: string; current: boolean }) => t.label === 'Eventos' && t.current));
  });
});

describe('#754 Sessões in Essencial', () => {
  test('the header and the search say sessão, as in Completo', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb'), item('22222222-aaaa-bbbb')]));
    scope = o.leave;
    const t = texto(o.area);
    assert.match(t, /Sessões/);
    assert.match(t, /Nova sessão/);
    assert.doesNotMatch(t, /[Cc]onversa/);
    const search = o.area.querySelector('input[type="search"]') as ElementoFalso;
    assert.equal(search.getAttribute('placeholder'), 'Buscar sessões…');
    assert.equal(search.getAttribute('aria-label'), 'Buscar sessões');
  });

  test('only the columns Sessão, Estado, Repositório and Atualizada, the repository being the folder name', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb')]));
    scope = o.leave;
    assert.deepEqual(all(o.area, 'th').map((t) => texto(t)), ['Sessão', 'Estado', 'Repositório', 'Atualizada']);
    const cells = all(all(o.area, 'tbody tr')[0], 'td');
    assert.equal(cells.length, 4);
    assert.equal(texto(cells[2]), 'projeto-exemplo');
    assert.equal(cells[2].getAttribute('title'), 'projeto-exemplo');
  });

  test('the columns are read from the mode at every draw, and Completo has no repository column', () => {
    mode('project');
    assert.deepEqual(sessions.columnsNow().map(([c]: string[]) => c), ['c-session', 'c-status', 'c-repo', 'c-activity']);
    mode('dev');
    assert.equal(sessions.columnsNow().length, 7);
    assert.equal(sessions.columnsNow().some(([c]: string[]) => c === 'c-repo'), false);
  });

  test('no id, cost, agents, folder, duration or message on the row', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb')]));
    scope = o.leave;
    const row = texto(all(o.area, 'tbody tr')[0]);
    assert.match(row, /Corrigir o retry/);
    assert.doesNotMatch(row, /11111111|US\$|simulacao|rodando|35 min/);
    assert.equal(all(o.area, '.mono').length, 0);
  });

  test('the folder filter, the order and the invert button are not drawn; the search and the state filter stay', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb')]));
    scope = o.leave;
    assert.equal(all(o.area, 'select').length, 0);
    assert.equal(all(o.area, 'button[aria-label="Inverter a ordem"]').length, 0);
    assert.ok(o.area.querySelector('input[type="search"]'));
    assert.ok(all(o.area, '.seg button').length >= 4);
    assert.equal((o.area.querySelector('.seg') as ElementoFalso).getAttribute('aria-label'), 'Status');
  });

  test('the empty state says sessão, as in Completo', async () => {
    mode('project');
    const o = await open(list([]));
    scope = o.leave;
    assert.match(texto(o.area), /Nenhuma sessão ainda/);
    assert.doesNotMatch(texto(o.area), /[Cc]onversa/);
  });

  test('a "Precisa de você" row keeps its state beside the title', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb', { status: 'waiting', attention: { level: 'blocked', reason: 'permission' } })]));
    scope = o.leave;
    assert.match(texto(all(o.area, 'tbody tr')[0]), /Pede permissão/);
  });

  test('the machine filter is drawn only when a remote is down', async () => {
    mode('project');
    const up = await open(list([item('11111111-aaaa-bbbb')], [local, remote()]));
    assert.equal(all(up.area, '.mf-filter, [data-machine]').length, 0);
    up.leave.abort();
    documentoFalso.head.replaceChildren();
    const down = await open(list([item('11111111-aaaa-bbbb')], [local, remote({ state: 'unreachable', reason: 'port-closed' })]));
    scope = down.leave;
    assert.ok(all(down.area, '[data-machine]').length >= 2);
  });
});
