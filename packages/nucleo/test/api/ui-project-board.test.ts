// #754: the Quadro do trabalho in Projeto: Item, Etapa, Investigação and Etiqueta for Issue, Épico/Milestone, Spike and Label; no "Plano de execução" level,
// no Label or Repositório filter, no mono command in the pop-up; the plan action says "Começar" and the criteria say no PR or CI. "Reconectar" still opens
// Conexões. Dev keeps every word. Synthetic data only.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { ElementoFalso, instalarDomFalso, texto } from './fake-dom.ts';

instalarDomFalso();
Object.assign(globalThis, { location: { origin: 'http://127.0.0.1:4317', pathname: '/ui/work', search: '' }, history: { state: null, replaceState: () => {}, pushState: () => {} } });

// @ts-expect-error: browser module, plain JavaScript
const queueState = await import('../../ui/screens/work-board-queue-state.js');
// @ts-expect-error: idem
const boardState = await import('../../ui/screens/work-board-state.js');
// @ts-expect-error: idem
const panel = await import('../../ui/screens/work-board-issue-panel.js');
// @ts-expect-error: idem
const parts = await import('../../ui/screens/work-board-parts.js');
// @ts-expect-error: idem
const plan = await import('../../ui/screens/work-board-plan.js');
// @ts-expect-error: idem
const run = await import('../../ui/screens/work-board-run.js');
// @ts-expect-error: idem
const { setAppMode } = await import('../../ui/mode.js');

const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage: { getItem: () => null, setItem: () => {} }, persist: false });
const boardColumnsText = (n: ElementoFalso) => texto(n);
const all = (n: ElementoFalso, sel: string) => n.querySelectorAll(sel) as ElementoFalso[];

describe('#754 Quadro in Projeto', () => {
  beforeEach(() => mode('dev'));

  test('Dev keeps the four levels, the eight filters and the words of the developer', () => {
    const levels = texto(parts.levelSwitch({}));
    assert.match(levels, /Épico\/Milestone/);
    assert.match(levels, /Plano de execução/);
    const bar = texto(parts.filterBar({}));
    assert.match(bar, /Label/);
    assert.match(bar, /Repositório/);
    assert.equal(parts.typeLabel({ type: 'spike' }), 'Spike');
    assert.equal(parts.COLUMNS.find((c: { id: string }) => c.id === 'done').criterion, 'PR mergeado ou issue fechada');
  });

  test('the levels are Iniciativa, Etapa and Item; "Plano de execução" is gone', () => {
    mode('project');
    const levels = parts.levelSwitch({});
    assert.deepEqual(all(levels, '[data-level]').map((b) => texto(b)), ['Iniciativa', 'Etapa', 'Item']);
  });

  test('the filters have no Label and no Repositório, and say Etapa and Status', () => {
    mode('project');
    const bar = parts.filterBar({});
    const text = texto(bar);
    assert.doesNotMatch(text, /Label|Etiqueta|Repositório|Épico|Milestone/);
    assert.match(text, /Etapa/);
    assert.match(text, /Status/);
    assert.doesNotMatch(text, /Status do Project/);
  });

  test('the types and the criteria of the columns', () => {
    mode('project');
    assert.equal(parts.typeLabel({ type: 'spike' }), 'Investigação');
    assert.equal(parts.typeLabel({ type: 'epic' }), 'Etapa');
    assert.equal(parts.typeLabel({}), 'Item');
    const criteria = parts.COLUMNS.map((c: { criterion: string }) => c.criterion).join(' | ');
    assert.doesNotMatch(criteria, /\bPR\b|\bCI\b|[Ss]essão|issue/);
    assert.equal(parts.BLOCKED_LABELS['ci-failed'], 'A verificação automática falhou');
  });

  test('the pop-up of a missing folder shows no command and no copy action', () => {
    mode('project');
    const pop = plan.missingFolder({ repo: 'acme/pagamentos', command: 'git clone git@github.com:acme/pagamentos.git' });
    const text = texto(pop);
    assert.doesNotMatch(text, /git clone|Copiar comando/);
    assert.equal(all(pop, '.pop-code').length, 0);
    mode('dev');
    assert.match(texto(plan.missingFolder({ repo: 'acme/pagamentos', command: 'git clone x' })), /git clone x/);
  });

  test('the plan action says "Começar", and "Reconectar" still opens Conexões', () => {
    mode('project');
    const card = { number: 7, type: 'story', column: 'queued', plan: { steps: 3 } };
    const lead = run.cardRunParts(card, { onRun: () => {} }).actions as ElementoFalso;
    const start = all(lead, 'button')[0]!;
    assert.equal(texto(start), 'Começar');
    assert.match(start.getAttribute('aria-label')!, /^Começar o plano/);
    mode('dev');
    assert.equal(texto(all(run.cardRunParts(card, { onRun: () => {} }).actions as ElementoFalso, 'button')[0]!), 'Executar plano');
    mode('project');
    let reconnected = 0;
    const band = parts.staleBand({ reason: 'credential-refused', fetchedAt: Date.now(), onReconnect: () => reconnected++ });
    const button = all(band, 'button').find((b) => /Reconectar/.test(texto(b)));
    assert.ok(button, 'Reconectar stays in the stale band');
    button!.click();
    assert.equal(reconnected, 1);
  });

  test('the level switch drops "Plano de execução" even when the read offers it, and a plan level in the link falls back to Item', () => {
    mode('project');
    const offered = ['initiative', 'epic', 'item', 'plan'];
    assert.deepEqual(all(parts.levelSwitch({ levels: offered }), '[data-level]').map((b) => texto(b)), ['Iniciativa', 'Etapa', 'Item']);
    const fresh = boardState.initialState('?level=plan');
    assert.equal(fresh.filters.level, 'item');
    assert.equal(fresh.navigation, 'replace');
    mode('dev');
    assert.equal(all(parts.levelSwitch({ levels: offered }), '[data-level]').length, 4);
    assert.equal(boardState.initialState('?level=plan').filters.level, 'plan');
  });

  test('"sessão" reads "conversa" in the notice, the open action, the failure, the plan hint and the refusals', () => {
    const live = { number: 7, type: 'story', column: 'running', plan: { steps: 3 }, sessions: { count: 1, state: 'working', ids: ['s1'] } };
    const readAll = () => [
      texto(run.runNotice({ number: 7, opened: 'desktop' })),
      texto(run.runNotice({ number: 7, opened: 'terminal' })),
      texto(run.cardRunParts(live, { onOpenSession: () => {} }).actions as ElementoFalso),
      all(run.cardRunParts(live, { onOpenSession: () => {} }).actions as ElementoFalso, 'button')[0]!.getAttribute('aria-label'),
      texto(run.cardRunParts({ number: 7, type: 'story', column: 'queued', plan: { steps: 3 }, runFailure: {} }, { onRun: () => {} }).note as ElementoFalso),
      texto(plan.planConfirm({ repo: 'acme/pagamentos', number: 7, replan: true })),
      queueState.factRefusal('running'),
      queueState.factRefusal('blocked'),
      texto(panel.issuePanel({ card: { number: 7, type: 'story', title: 'x' }, issue: { number: 7, title: 'x', plan: { steps: [] }, pullRequest: null } })),
    ].join(' | ');
    mode('dev');
    assert.match(readAll(), /Sessão da Athena abrindo/);
    assert.match(readAll(), /sessão/);
    mode('project');
    const text = readAll();
    assert.match(text, /Conversa da Athena abrindo/);
    assert.doesNotMatch(text, /[Ss]essão|[Ss]essões/);
  });

  test('a payload with the core\'s Dev criteria reads in Projeto words, and the CI chip says the check failed', () => {
    const dev = {
      planning: 'Aberta, sem sessão de execução e fora da fila',
      queued: 'Planejada e posta na fila; espera vaga',
      running: 'Sessão da Athena trabalhando',
      review: 'PR aberto esperando o Argos',
      blocked: 'Precisa de você, 3 rodadas ou CI falhou',
      done: 'PR mergeado ou issue fechada',
    } as Record<string, string>;
    const blockedCard = { key: 'acme/pagamentos#9', number: 9, type: 'story', title: 'x', column: 'blocked', blocked: { reason: 'ci-failed', label: 'CI falhou' } };
    const columns = Object.keys(dev).map((id) => ({ id, label: id, criterion: dev[id], count: id === 'blocked' ? 1 : 0, cards: id === 'blocked' ? [blockedCard] : [] }));
    const draw = () => boardColumnsText(parts.boardColumns({ columns, level: 'item', now: Date.now(), queueAvailable: true, doneWindowDays: 14 }));
    mode('dev');
    for (const c of Object.values(dev)) assert.ok(draw().includes(c), c);
    assert.match(draw(), /CI falhou/);
    mode('project');
    const text = draw();
    assert.doesNotMatch(text, /\bPR\b|\bCI\b|[Ss]essão|issue/);
    assert.match(text, /Conversa da Athena trabalhando/);
    assert.match(text, /A verificação automática falhou/);
  });
});
