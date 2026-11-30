// #754: Decisões in Essencial: ADR and PDR keep their names, with no file path, no repository and no branch; the lists have no repository filter
// and no group header with a mono repository. Completo keeps everything. Synthetic data only.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { ElementoFalso, instalarDomFalso, texto } from './fake-dom.ts';

instalarDomFalso();
const local = { pathname: '/ui/adrs', search: '' };
Object.assign(globalThis, { location: local, history: { state: null, replaceState: () => {}, pushState: () => {} }, getSelection: () => ({ toString: () => '' }) });

// @ts-expect-error: browser module, plain JavaScript
const adrs = await import('../../ui/screens/adrs.js');
// @ts-expect-error: idem
const adrRecord = await import('../../ui/screens/adr-record.js');
// @ts-expect-error: idem
const decisions = await import('../../ui/screens/decisions.js');
// @ts-expect-error: idem
const { setAppMode } = await import('../../ui/mode.js');

const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage: { getItem: () => null, setItem: () => {} }, persist: false });
const NOW = new Date().toISOString();
const REPO = 'exemplo-labs/motor-de-regras';
const row = (n: number, title: string, extra: Record<string, unknown> = {}) => ({ repo: REPO, id: `000${n}-x`, path: `docs/adr/000${n}-x.md`, number: n, title, kind: 'adr', kindReason: 'folder', format: 'madr4', status: 'accepted', date: '2026-09-30', missing: [], links: [], ...extra });
const list = (kind: 'adr' | 'pdr') => ({
  state: 'ready', error: null, kind, readAt: NOW, retryAt: null, account: 'dev-sintetico',
  totals: { records: 2, reposWith: 1, reposRead: 3, accepted: 2, proposed: 0, replaced: 0, incomplete: 0 },
  counts: { all: 2, accepted: 2, proposed: 0, superseded: 0, deprecated: 0, rejected: 0, unknown: 0 },
  groups: [{ repo: REPO, folders: ['docs/adr'], format: 'madr4', total: 2, byTypeField: false, records: [row(1, 'Cobrança vira serviço', { kind }), row(2, 'Fila entre pedidos', { kind })] }],
  without: ['dev-sintetico/blog'], owners: ['exemplo-labs'], repos: [REPO],
});

const opened: Array<() => void> = [];
afterEach(() => { for (const f of opened.splice(0)) f(); });
const settle = async () => { for (let k = 0; k < 6; k++) await new Promise((r) => setImmediate(r)); };

async function open(mount: (a: ElementoFalso, c: unknown) => Promise<(() => void) | undefined>, path: string, answer: unknown, params: Record<string, string> = {}) {
  Object.assign(local, { pathname: path, search: '' });
  const area = new ElementoFalso('main');
  const signal = new AbortController();
  const titles: string[] = [];
  const cleanup = await mount(area, { params, signal: signal.signal, read: async () => structuredClone(answer), onChange: () => {}, onRestart: () => {}, liveState: () => 'live', counter: () => {}, title: (t: string) => titles.push(t), navigate: () => {} });
  await settle();
  opened.push(() => (signal.abort(), cleanup?.()));
  return { area, titles };
}

describe('#754 Decisões in Essencial', () => {
  beforeEach(() => mode('dev'));

  test('Completo keeps ADR, the repository filter, the mono repository and the folders', async () => {
    const { area } = await open(adrs.mount, '/ui/adrs', list('adr'));
    const body = texto(area);
    assert.match(body, /ADR/);
    assert.match(body, new RegExp(REPO));
    assert.match(body, /docs\/adr/);
    assert.equal(area.querySelectorAll('.adr-select').length > 1, true);
  });

  test('the technical list says "ADR", with no repository, folder or filter by repository', async () => {
    mode('project');
    const { area, titles } = await open(adrs.mount, '/ui/adrs', list('adr'));
    const body = texto(area);
    assert.deepEqual(titles, ['ADR']);
    assert.match(body, /ADR/);
    assert.doesNotMatch(body, /docs\/adr|exemplo-labs|motor-de-regras|MADR|repositório/i);
    assert.match(body, /Cobrança vira serviço/);
    assert.match(body, /Fila entre pedidos/);
    const hidden = (area.querySelectorAll('.adr-select') as ElementoFalso[]).filter((s) => !s.hidden);
    assert.equal(hidden.filter((s) => /Repositório|Organização/.test(s.getAttribute('aria-label') ?? '')).length, 0);
  });

  test('the product list says "PDR" and also names no repository', async () => {
    mode('project');
    Object.assign(local, { pathname: '/ui/pdrs' });
    const { area, titles } = await open(adrs.mount, '/ui/pdrs', list('pdr'));
    assert.deepEqual(titles, ['PDR']);
    assert.doesNotMatch(texto(area), /exemplo-labs|motor-de-regras|repositório/i);
  });

  test('the Decisões page groups by Sessão and has no branch', async () => {
    mode('project');
    const answer = {
      counts: { current: 3, toConfirm: 1, superseded30d: 0, promoted: 0, branches: 2 },
      groups: [{ type: 'branch', key: 'feat/58-pedidos', title: 'feat/58-pedidos', decisions: [] }],
    };
    const { area } = await open(decisions.mount, '/ui/decisions', answer);
    const body = texto(area);
    assert.doesNotMatch(body, /branch|feat\/58/i);
    assert.match(body, /Sessão/);
    assert.doesNotMatch(body, /[Cc]onversas?/);
  });
});
