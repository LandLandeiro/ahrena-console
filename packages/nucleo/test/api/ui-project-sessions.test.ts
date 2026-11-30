// #754: Sessões in Projeto is "Conversas": the columns Conversa, Estado and Atualizada, with search, the state filter and "Precisa de você"; no mono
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

describe('#754 Sessões in Dev stays as it is', () => {
  test('nine columns, the id, the cost and the folder, "Sessão" and "Nova sessão"', async () => {
    const o = await open(list([item('11111111-aaaa-bbbb')]));
    scope = o.leave;
    assert.deepEqual(all(o.area, 'th').map((t) => texto(t)), ['Sessão', 'Status', 'Última atividade', 'Duração', 'Agentes', 'Custo', 'Diretório', 'Mensagem', '']);
    assert.match(texto(o.area), /Nova sessão/);
    assert.match(texto(o.area), /11111111/);
    assert.match(texto(o.area), /~US\$ 1,80/);
    assert.match(texto(o.area), /rodando ·/);
  });
});

describe('#754 Conversas in Projeto', () => {
  test('the header, the search and the sub say conversa', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb'), item('22222222-aaaa-bbbb')]));
    scope = o.leave;
    const t = texto(o.area);
    assert.match(t, /Conversas/);
    assert.match(t, /2 conversas registradas/);
    assert.match(t, /Nova conversa/);
    assert.doesNotMatch(t, /[Ss]ess(ão|ões)/);
    const search = o.area.querySelector('input[type="search"]') as ElementoFalso;
    assert.equal(search.getAttribute('placeholder'), 'Buscar conversas…');
    assert.equal(search.getAttribute('aria-label'), 'Buscar conversas');
  });

  test('only the columns Conversa, Estado and Atualizada', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb')]));
    scope = o.leave;
    assert.deepEqual(all(o.area, 'th').map((t) => texto(t)), ['Conversa', 'Estado', 'Atualizada']);
    assert.equal(all(o.area, 'tbody tr')[0].querySelectorAll('td').length, 3);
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
    assert.equal((o.area.querySelector('.seg') as ElementoFalso).getAttribute('aria-label'), 'Estado');
  });

  test('the empty state and the empty filter say conversa', async () => {
    mode('project');
    const o = await open(list([]));
    scope = o.leave;
    assert.match(texto(o.area), /Nenhuma conversa ainda/);
    assert.doesNotMatch(texto(o.area), /[Ss]ess(ão|ões)/);
  });

  test('a "Precisa de você" row keeps its state beside the title', async () => {
    mode('project');
    const o = await open(list([item('11111111-aaaa-bbbb', { status: 'waiting', attention: { level: 'blocked', reason: 'permission' } })]));
    scope = o.leave;
    assert.match(texto(all(o.area, 'tbody tr')[0]), /Precisa de você/);
    assert.match(texto(all(o.area, 'tbody tr')[0]), /Pede sua aprovação/);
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
