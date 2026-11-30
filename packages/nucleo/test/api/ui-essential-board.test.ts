// #754: the Quadro do trabalho in Essencial says the same words as in Completo (Issue, Épico/Milestone, Spike, Label, Executar plano, the core's criteria)
// and only hides: no "Plano de execução" level, no Label filter (the Repositório one stays), no mono command in the pop-up. "Reconectar" still opens Conexões.
// Synthetic data only.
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

describe('#754 Quadro in Essencial', () => {
  beforeEach(() => mode('dev'));

  test('the levels keep the words of Completo, and "Plano de execução" is the only one gone', () => {
    mode('dev');
    const dev = all(parts.levelSwitch({}), '[data-level]').map((b) => texto(b));
    assert.deepEqual(dev, ['Iniciativa', 'Épico/Milestone', 'Item', 'Plano de execução']);
    mode('project');
    assert.deepEqual(all(parts.levelSwitch({}), '[data-level]').map((b) => texto(b)), ['Iniciativa', 'Épico/Milestone', 'Item']);
  });

  test('the filters have no Label but keep Repositório, and keep the words of Completo', () => {
    mode('dev');
    const full = texto(parts.filterBar({}));
    assert.match(full, /Label/);
    assert.match(full, /Repositório/);
    mode('project');
    const text = texto(parts.filterBar({}));
    assert.doesNotMatch(text, /Label|Etiqueta|Etapa/);
    assert.match(text, /Repositório/);
    assert.match(text, /Épico\/Milestone/);
    assert.match(text, /Status do Project/);
  });

  test('the types and the criteria of the columns are the same words', () => {
    const read = () => [parts.typeLabel({ type: 'spike' }), parts.typeLabel({ type: 'epic' }), parts.typeLabel({}), parts.COLUMNS.map((c: { criterion: string }) => c.criterion).join(' | '), parts.BLOCKED_LABELS['ci-failed']];
    mode('dev');
    const full = read();
    mode('project');
    assert.deepEqual(read(), full);
    assert.equal(full[0], 'Spike');
    assert.equal(full[2], 'Issue');
    assert.equal(full[4], 'CI falhou');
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

  test('the plan action says "Executar plano" in both modes, and "Reconectar" still opens Conexões', () => {
    mode('project');
    const card = { number: 7, type: 'story', column: 'queued', plan: { steps: 3 } };
    const lead = run.cardRunParts(card, { onRun: () => {} }).actions as ElementoFalso;
    const start = all(lead, 'button')[0]!;
    assert.equal(texto(start), 'Executar plano');
    assert.match(start.getAttribute('aria-label')!, /^Executar o plano/);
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
    assert.deepEqual(all(parts.levelSwitch({ levels: offered }), '[data-level]').map((b) => texto(b)), ['Iniciativa', 'Épico/Milestone', 'Item']);
    const fresh = boardState.initialState('?level=plan');
    assert.equal(fresh.filters.level, 'item');
    assert.equal(fresh.navigation, 'replace');
    mode('dev');
    assert.equal(all(parts.levelSwitch({ levels: offered }), '[data-level]').length, 4);
    assert.equal(boardState.initialState('?level=plan').filters.level, 'plan');
  });

  test('"sessão" stays "sessão" in the notice, the open action, the failure, the plan hint and the refusals', () => {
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
    const full = readAll();
    assert.match(full, /Sessão da Athena abrindo/);
    assert.match(full, /sessão/);
    mode('project');
    const text = readAll();
    assert.doesNotMatch(text, /[Cc]onversa/);
    assert.match(text, /Sessão da Athena abrindo/);
  });

  test('a payload with the core\'s criteria shows them as they came, and the CI chip keeps the core\'s label', () => {
    const core = {
      planning: 'Aberta, sem sessão de execução e fora da fila',
      queued: 'Planejada e posta na fila; espera vaga',
      running: 'Sessão da Athena trabalhando',
      review: 'PR aberto esperando o Argos',
      blocked: 'Precisa de você, 3 rodadas ou CI falhou',
      done: 'PR mergeado ou issue fechada',
    } as Record<string, string>;
    const blockedCard = { key: 'acme/pagamentos#9', number: 9, type: 'story', title: 'x', column: 'blocked', blocked: { reason: 'ci-failed', label: 'CI falhou' } };
    const columns = Object.keys(core).map((id) => ({ id, label: id, criterion: core[id], count: id === 'blocked' ? 1 : 0, cards: id === 'blocked' ? [blockedCard] : [] }));
    const draw = () => boardColumnsText(parts.boardColumns({ columns, level: 'item', now: Date.now(), queueAvailable: true, doneWindowDays: 14 }));
    for (const m of ['dev', 'project'] as const) {
      mode(m);
      const text = draw();
      for (const c of Object.values(core)) assert.ok(text.includes(c), `${m}: ${c}`);
      assert.match(text, /CI falhou/);
      assert.doesNotMatch(text, /verificação automática|Em revisão, esperando/);
    }
  });

  test('a payload with other criteria shows the core\'s text in both modes, never a local one by column id', () => {
    const columns = [{ id: 'review', label: 'review', criterion: 'texto do núcleo sem termo traduzido', count: 0, cards: [] }];
    for (const m of ['dev', 'project'] as const) {
      mode(m);
      assert.ok(boardColumnsText(parts.boardColumns({ columns, level: 'item', now: Date.now(), queueAvailable: true, doneWindowDays: 14 })).includes('texto do núcleo sem termo traduzido'), m);
    }
  });
});
