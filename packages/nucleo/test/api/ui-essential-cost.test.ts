// #754: "Uso e custo" in Essencial says the same words as in Completo (the title, the headings and the tabs); tokens, models, tools and events are hidden, and the
// cost by period and by project stays. Completo keeps its numbers. Synthetic data only.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { ElementoFalso, instalarDomFalso, texto } from './fake-dom.ts';

instalarDomFalso();
Object.assign(globalThis, { location: { pathname: '/ui/analytics', search: '', hash: '' }, history: { state: null, replaceState: () => {}, pushState: () => {} } });

// @ts-expect-error: browser module, plain JavaScript
const analytics = await import('../../ui/screens/analytics.js');
// @ts-expect-error: idem
const { setAppMode } = await import('../../ui/mode.js');

const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage: { getItem: () => null, setItem: () => {} }, persist: false });
const all = (n: ElementoFalso, sel: string) => n.querySelectorAll(sel) as ElementoFalso[];
const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 9, 18 - (n - 1 - i))).toISOString().slice(0, 10));

const overview = () => ({
  generatedAt: '2026-10-18T23:12:40.000Z', timeZone: 'UTC', today: '2026-10-18', since: days(364)[0], until: '2026-10-18', accounts: [],
  numbers: { sessions: { total: 12, active: 2 }, agents: { total: 30, active: 1 }, tokens: { total: 1_900_000_000, cachePct: 71 }, cost: { usd: 341.2, days: 30, unpriced: [], byAccount: [] }, events: { total: 48_100, perSession: 116.7 } },
  activity: { weeks: 52, days: days(364).map((day) => ({ day, events: 3 })) },
  last30: { days: days(30).map((day, i) => ({ day, sessions: i % 4 })), peak: { day: days(30)[2], sessions: 3 }, total: 40 },
  tokensByModel: [{ model: 'claude-opus-5-5', tokens: 1_180_000_000 }],
  tools: [{ name: 'Bash', uses: 4100 }],
  weekday: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((day) => ({ day, sessions: 4 })),
});
const cost = () => ({
  generatedAt: '2026-10-18T23:12:40.000Z', timeZone: 'UTC', days: 30, since: days(30)[0], until: '2026-10-18', estimate: true, currency: 'USD', accounts: [], today: '2026-10-18',
  todaySummary: { usd: 12.4, sessions: 9, byAccount: [] }, period: { usd: 341.2, dailyAverage: 11.4 }, cache: { pct: 71 }, unpriced: { models: ['modelo-novo'], totalTokens: 1000 },
  byDay: days(30).map((day, i) => ({ day, usd: 5 + (i % 7) })), peak: { day: days(30)[3], usd: 18.4 },
  byModel: [{ model: 'claude-opus-5-5', usd: 211.5, pct: 62, totalTokens: 1 }], byProject: [{ project: 'motor-de-regras', usd: 128.4 }], byAccount: [],
});

async function open(tab?: string) {
  const area = new ElementoFalso('main');
  const leave = new AbortController();
  const titles: string[] = [];
  const stop = await analytics.mount(area, {
    params: tab ? { tab } : {}, signal: leave.signal, title: (t: string) => titles.push(t), navigate: () => {}, onChange: () => {}, onRestart: () => {},
    read: async (route: string) => (route.includes('/cost') ? cost() : overview()),
  });
  return { area, titles, close: () => (stop?.(), leave.abort()) };
}

describe('#754 Uso e custo in Essencial', () => {
  beforeEach(() => mode('dev'));

  test('Completo keeps the title Analytics, the tokens, the tools and the models', async () => {
    const o = await open();
    const body = texto(o.area);
    assert.match(body, /Analytics/);
    assert.match(body, /Tokens por modelo/);
    assert.match(body, /Ferramentas/);
    assert.deepEqual(o.titles, ['Analytics']);
    o.close();
    const c = await open('cost');
    assert.match(texto(c.area), /Por modelo/);
    assert.match(texto(c.area), /Cache/);
    c.close();
  });

  test('the overview keeps the title of Completo, with no tokens, tools, events, models or cache, and keeps the cost and the sessions', async () => {
    mode('project');
    const o = await open();
    const body = texto(o.area);
    assert.deepEqual(o.titles, ['Analytics']);
    assert.match(texto(all(o.area, 'h1')[0]!), /^Analytics/);
    assert.doesNotMatch(body, /Tokens|Ferramentas|Eventos|modelo|Opus|cache|Bash/i);
    assert.doesNotMatch(body, /[Cc]onversas/);
    assert.match(body, /US\$/);
    assert.match(body, /Sessões/);
  });

  test('the cost tab keeps the cost by day and by project, and has no model, cache or price table', async () => {
    mode('project');
    const c = await open('cost');
    const body = texto(c.area);
    assert.deepEqual(c.titles, ['Analytics · Custo']);
    assert.match(body, /Custo por dia/);
    assert.match(body, /Por projeto/);
    assert.match(body, /motor-de-regras/);
    assert.doesNotMatch(body, /Por modelo|Opus|Cache|modelos? sem tabela|Sem preço/);
    assert.match(body, /Parte do custo não tem preço/, 'a partial total says so, with no model name');
    assert.doesNotMatch(body, /modelo-novo/);
  });

  test('the tabs of the screen: Visão geral, Custo and Entregas, named as in Completo in the aria-label', async () => {
    mode('project');
    const o = await open();
    const nav = all(o.area, '.an-tabs')[0]!;
    assert.equal(nav.getAttribute('aria-label'), 'Abas do Analytics');
  });
});
