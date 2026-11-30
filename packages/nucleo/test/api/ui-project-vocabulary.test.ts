// #754: the words of Projeto reach the texts the shared modules write (the open action, the Mural summary, the notice of a machine, the registry
// of screens), and Dev keeps its own. Synthetic data only.
import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

// @ts-expect-error: browser modules, plain JavaScript
const labels = await import('../../ui/state-labels.js');
// @ts-expect-error: idem
const open = await import('../../ui/open-action.js');
// @ts-expect-error: idem
const sections = await import('../../ui/wall-sections.js');
// @ts-expect-error: idem
const filter = await import('../../ui/machine-filter.js');
// @ts-expect-error: idem
const screens = await import('../../ui/screens.js');

const project = () => labels.setStateLabelMode('project');
afterEach(() => labels.setStateLabelMode('dev'));

describe('#754 the open action', () => {
  test('Dev: the destination is named', () => {
    assert.equal(open.describeOpenAction({ target: 'desktop' }).label, 'Abrir no Claude Desktop');
    assert.equal(open.describeOpenAction({ target: 'terminal' }).label, 'Abrir no terminal');
    assert.equal(open.describeOpenAction({ target: 'terminal-live' }).label, 'Ir para o terminal');
    assert.equal(open.openedText('desktop'), 'Aberta no Claude Desktop');
  });

  test('Projeto: "Abrir no Claude", with where it goes in the title, and nothing technical', () => {
    project();
    const d = open.describeOpenAction({ target: 'desktop' });
    assert.equal(d.label, 'Abrir no Claude');
    assert.match(d.title, /Claude Desktop/);
    const t = open.describeOpenAction({ target: 'terminal' });
    assert.equal(t.label, 'Abrir no Claude');
    assert.match(t.title, /terminal/);
    assert.doesNotMatch(t.title, /--resume|sessão/);
    assert.equal(open.describeOpenAction({ target: 'terminal-live' }).label, 'Abrir no Claude');
    assert.equal(open.openedText('desktop'), 'Aberta no Claude');
    assert.equal(open.openedText('terminal'), 'Aberta no Claude');
  });

  test('Projeto: a conversation that runs in another machine says so with the words of the table', () => {
    project();
    const r = open.describeOpenAction({ target: 'remote' }, { machine: 'Workstation' });
    assert.equal(r.title, 'A conversa roda em Workstation');
    assert.equal(r.smallLabel, 'No computador Workstation');
    assert.equal(r.label, 'Abrir no Claude');
  });

  test('Projeto: the failure to open says conversa', () => {
    project();
    assert.equal(open.stateOfAnswer(null, { message: '' }).text, 'Não deu para abrir a conversa.');
  });
});

describe('#754 the Mural summary, the machine notice and the registry', () => {
  test('the summary says conversas', () => {
    assert.equal(sections.summaryOf({ blocked: 2, active: 0, idle: 0, completed: 0 }).lead, '2 sessões precisam de você.');
    project();
    assert.equal(sections.summaryOf({ blocked: 2, active: 0, idle: 0, completed: 0 }).lead, '2 conversas precisam de você.');
    assert.equal(sections.summaryOf({ blocked: 1, active: 0, idle: 0, completed: 0 }).lead, '1 conversa precisa de você.');
  });

  test('the notice of a machine down says conversas', () => {
    const m = { id: 'ws', label: 'Workstation', state: 'unreachable', lastReadAt: null, held: null };
    assert.equal(filter.downText(m).text, 'As sessões de lá voltam quando ela responder.');
    project();
    assert.equal(filter.downText(m).text, 'As conversas de lá voltam quando ela responder.');
    assert.equal(filter.downText({ ...m, held: 'stopped' }).text, 'As conversas de lá voltam quando você subir a conexão.');
  });

  test('the title and the sub of a screen follow the mode', () => {
    const sessions = screens.SCREENS.find((s: { id: string }) => s.id === 'sessions');
    assert.equal(screens.screenTitle(sessions), 'Sessões');
    // #766: the registry no longer carries a sub (the screens say their own, from what they read), so a null one stays null.
    assert.equal(screens.screenSub(sessions), null);
    assert.equal(screens.screenSub({ sub: 'As sessões registradas nesta máquina' }), 'As sessões registradas nesta máquina');
    project();
    assert.equal(screens.screenTitle(sessions), 'Conversas');
    assert.equal(screens.screenSub(sessions), null);
    assert.equal(screens.screenSub({ sub: 'As sessões registradas nesta máquina' }), 'As conversas registradas nesta máquina');
    assert.equal(screens.screenTitle(screens.SCREENS.find((s: { id: string }) => s.id === 'analytics')), 'Custo');
    assert.equal(screens.screenTitle(screens.SCREENS.find((s: { id: string }) => s.id === 'adrs')), 'Decisão técnica');
    assert.equal(screens.screenTitle(screens.SCREENS.find((s: { id: string }) => s.id === 'session-detail')), 'Conversa');
  });

  test('the tabs of the merged screens: Custo for Uso, Status for the Project', () => {
    project();
    assert.deepEqual(screens.tabsFor('analytics', 'project').tabs.map((t: { label: string }) => t.label), ['Custo', 'Resumo']);
    assert.equal(screens.tabsFor('project', 'project').tabs.at(-1).label, 'Status');
  });
});
