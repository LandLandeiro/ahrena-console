// #754: the Detalhe in Essencial is the conversation of a person, not the record of a process: no line of meta (id, model, cost, branch, folder), no
// "Configuração em vigor", no tabs Linha do tempo and Workflow, no tokens, no model, no tool names; the header, the notice with its action, the
// conversation, the reply box, the plan and Decisões stay. A permission asks "Ver o comando", one click away, before anything is approved.
// Completo keeps every piece it has, and both modes say the same words. Synthetic data only.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { ElementoFalso, documentoFalso, instalarDomFalso, texto } from './fake-dom.ts';

instalarDomFalso();
const page = { pathname: '/ui/sessions/c3f09b52-4e10', search: '', hash: '#conversation' };
const setUrl = (url: string) => {
  const u = new URL(url, 'http://127.0.0.1');
  Object.assign(page, { pathname: u.pathname, search: u.search, hash: u.hash });
};
Object.assign(globalThis, {
  location: page,
  history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => setUrl(url), pushState: (_s: unknown, _t: string, url: string) => setUrl(url) },
});

// @ts-expect-error: browser modules, plain JavaScript
const detail = await import('../../ui/screens/session-detail.js');
// @ts-expect-error: idem
const { setAppMode } = await import('../../ui/mode.js');

const SID = 'c3f09b52-4e10';
const BASE = `/api/sessions/${SID}`;
const iso = (secondsAgo = 0) => new Date(Date.now() - secondsAgo * 1000).toISOString();
const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage: { getItem: () => null, setItem: () => {} }, persist: false });
const all = (n: ElementoFalso, sel: string) => n.querySelectorAll(sel) as ElementoFalso[];
const one = (n: ElementoFalso, sel: string) => n.querySelector(sel) as ElementoFalso | null;
const until = async (cond: () => boolean, what: string, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) assert.fail(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
};

const head = () => ({
  session: {
    id: `${SID}-0000-0000`,
    title: 'Migração do esquema de pedidos',
    status: 'waiting',
    attention: { level: 'blocked', reason: 'permission' },
    model: 'claude-opus-4-8',
    startedAt: iso(3600),
    since: iso(60),
    cwd: '/simulacao/motor-de-regras',
    banner: { type: 'permission', text: 'Pede permissão para rodar npm run migrate', since: iso(60) },
    identity: null,
  },
  endedAt: null,
  cost: { usd: 1.8 },
  branch: 'feat/58-pedidos',
  command: 'npm run migrate',
  machine: null,
  open: null,
  counts: { agents: 2, events: 30 },
});
const tool = (id: string, name: string, state = 'ok', input = 'x') => ({ id, name, summary: input, state, input, result: state === 'ok' ? 'ok' : null });
const messages = [
  { id: 'm1', role: 'you', at: iso(300), text: 'rode a migração', model: null, tokens: null, tools: [] },
  { id: 'm2', role: 'assistant', at: iso(200), text: null, model: 'claude-opus-4-8', tokens: { input: 2000, output: 260 }, tools: [tool('t1', 'Read'), tool('t2', 'Grep'), tool('t3', 'Bash')] },
  { id: 'm3', role: 'assistant', at: iso(100), text: 'Preciso rodar a migração.', model: 'claude-opus-4-8', tokens: { input: 2100, output: 300 }, tools: [tool('t9', 'Bash', 'permission', 'npm run migrate')] },
];
const agentsBody = {
  numbers: { events: 30, perMinute: 2, tools: 5, uniqueTools: 3, subagents: 1, compactions: 0, errors: 0, durationMin: 12, running: true },
  tools: [{ name: 'Bash', n: 3 }],
  tasks: { total: 2, done: 1, current: 'Rodar a migração', steps: [{ state: 'completed', text: 'Ler o esquema' }, { state: 'in_progress', text: 'Rodar a migração', activeText: 'Rodando a migração' }] },
  tokens: { total: 6000, input: 1000, output: 500, cacheRead: 4000, cacheWrite: 500 },
  agents: [{ id: 'main', type: 'main', name: 'principal', model: 'claude-opus-4-8', turns: 4, costUsd: 1.8, status: 'active', start: iso(3600), end: null }],
};

let leave: AbortController | null = null;
async function open(hash = '#conversation', ready = '.sd-messages, .sd-numbers, .sd-tree') {
  setUrl(`${BASE.replace('/api', '/ui')}${hash}`);
  leave = new AbortController();
  const ctx = {
    params: { id: SID },
    signal: leave.signal,
    read: async (route: string) => {
      if (route === BASE) return structuredClone(head());
      if (route.startsWith(`${BASE}/conversation`)) return { agents: [{ id: 'main', name: 'principal' }], agent: 'main', total: 3, messages: structuredClone(messages), cursor: 'k0' };
      if (route.endsWith('/agents')) return structuredClone(agentsBody);
      if (route.endsWith('/messaging')) return { available: true, processes: 1, remoteControl: true, entrypoint: 'cli', account: null, configDir: null, blockedOnPerson: true };
      if (route.includes('/transcription')) return {};
      return [];
    },
    write: async () => ({}),
    onChange: () => {},
    onRestart: () => {},
    liveState: () => 'live',
    counter: () => {},
    title: () => {},
    navigate: () => {},
  };
  const area = new ElementoFalso('main');
  await detail.mount(area, ctx);
  await until(() => one(area, ready) !== null, 'the tab');
  return area;
}

beforeEach(() => mode('dev'));
afterEach(() => {
  leave?.abort();
  leave = null;
  mode('dev');
  documentoFalso.activeElement = null;
});

describe('#754 Detalhe in Dev keeps every piece', () => {
  test('the line of meta, "Configuração em vigor", the five tabs, the model, the tokens and the tool names', async () => {
    const area = await open();
    const top = texto(one(area, '.sd-top')!);
    assert.match(top, /c3f09b52-4e1/);
    assert.match(top, /Configuração em vigor/);
    // #759: the model and the branch are in the card of use beside the conversation, no longer in the header.
    const usage = texto(one(area, '.sd-usage')!);
    assert.match(usage, /Opus 4\.8/);
    assert.match(usage, /feat\/58-pedidos/);
    assert.deepEqual(all(area, '.sd-tab').map((t) => t.getAttribute('data-tab')), ['conversation', 'agents', 'timeline', 'workflow', 'decisions']);
    const list = texto(one(area, '.sd-messages')!);
    assert.match(list, /Opus 4\.8/);
    assert.match(list, /↓ 2,1 k · ↑ 300/);
    assert.match(texto(one(area, '.sd-activity-head')!), /3 ações Read, Grep, Bash/);
  });
});

describe('#754 Detalhe in Essencial', () => {
  test('no line of meta, no folder and no "Configuração em vigor"; the title, the state and the reason stay', async () => {
    mode('project');
    const area = await open();
    const top = one(area, '.sd-top')!;
    assert.equal(all(top, '.sd-pills').length, 0);
    assert.equal(all(top, '.sd-folder').length, 0);
    assert.doesNotMatch(texto(top), /c3f09b52|Opus|feat\/58|motor-de-regras|Configuração em vigor|US\$/);
    assert.match(texto(top), /Migração do esquema de pedidos/);
    assert.match(texto(top), /Precisa de você/);
    assert.match(texto(top), /Pede permissão/);
    // #754: the card of use beside the conversation is not drawn: the cost is for Uso e custo, and the model and the branch are the process.
    assert.equal(one(area, '.sd-usage'), null);
    assert.doesNotMatch(texto(area), /Gasto até agora|US\$/);
  });

  test('the tabs are Agentes, Conversa and Decisões; the tab of an old link falls to the default one', async () => {
    mode('project');
    const area = await open('#timeline', '.sd-tab');
    assert.deepEqual(all(area, '.sd-tab').map((t) => t.getAttribute('data-tab')), ['conversation', 'agents', 'decisions']);
    assert.equal(all(area, '.sd-tab').filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.getAttribute('data-tab')).join(), 'conversation');
  });

  test('the words: "Voltar para Sessões" and the tab list of the sessão, as in Completo', async () => {
    mode('project');
    const area = await open();
    assert.equal(one(area, '.sd-back')!.getAttribute('aria-label'), 'Voltar para Sessões');
    assert.equal(one(area, '.sd-tabs')!.getAttribute('aria-label'), 'Abas da sessão');
  });

  test('the notice keeps its action: the command is one click away, as "Ver o comando", and not in the text', async () => {
    mode('project');
    const area = await open();
    const notice = one(area, '.sd-band')!;
    assert.doesNotMatch(texto(notice), /npm run migrate/);
    const see = all(notice, 'button').find((b) => /Ver o comando/.test(texto(b)))!;
    assert.ok(see, 'Ver o comando');
    assert.equal(see.getAttribute('aria-expanded'), 'false');
    see.click();
    assert.equal(see.getAttribute('aria-expanded'), 'true');
    assert.match(texto(notice), /npm run migrate/);
  });

  test('a message has no model and no tokens; the group of actions is closed, "3 ações" and no tool names', async () => {
    mode('project');
    const area = await open();
    const list = texto(one(area, '.sd-messages')!);
    assert.doesNotMatch(list, /Opus|↓|↑/);
    const group = one(area, '.sd-activity-head')!;
    assert.match(texto(group), /^3 ações$/);
    assert.equal(group.getAttribute('aria-expanded'), 'false');
  });

  test('Completo reads the same label for a tool call waiting for permission (#754)', async () => {
    mode('dev');
    const area = await open();
    assert.match(texto(one(area, '.sd-asks')!), /Pede permissão/);
    assert.doesNotMatch(texto(area), /Aguardando permissão/);
  });

  test('a permission in the conversation shows "Pede permissão" and "Ver o comando", closed, before the command', async () => {
    mode('project');
    const area = await open();
    const ask = one(area, '.sd-asks')!;
    assert.match(texto(ask), /Pede permissão/);
    const see = one(ask, '.sd-tool-head')!;
    assert.match(texto(see), /Ver o comando/);
    assert.doesNotMatch(texto(see), /Bash/);
    assert.equal(one(ask, '.sd-tool-body')!.hidden, true);
    see.click();
    assert.equal(one(ask, '.sd-tool-body')!.hidden, false);
    assert.match(texto(one(ask, '.sd-tool-body')!), /npm run migrate/);
  });

  test('the reply box: no /compact, /clear or Remote control, one destination, and the words of Completo', async () => {
    mode('project');
    const area = await open();
    const box = one(area, '.sm-compose')!;
    await until(() => texto(one(box, '.sm-dest')!) !== '', 'the destination');
    assert.equal(all(box, '.sm-cmd').length, 0);
    assert.equal(texto(one(box, '.sm-dest')!), 'Para Migração do esquema de pedidos');
    assert.match(one(box, 'textarea')!.getAttribute('placeholder')!, /^Escreva para a sessão…/);
    assert.doesNotMatch(texto(box), /Remote|\/compact/);
    assert.ok(all(box, '.sm-send').length === 1);
  });

  test('the Agentes tab keeps the plan and the agents, with no numbers, tools, tokens or model', async () => {
    mode('project');
    const area = await open('#agents');
    const body = texto(one(area, '.sd-body')!);
    assert.match(body, /Rodar a migração/);
    assert.match(body, /principal/);
    assert.doesNotMatch(body, /Ferramentas|Fluxo de tokens|Cache|Opus|Eventos|Compactações|US\$/);
  });
});
