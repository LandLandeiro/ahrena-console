// #754: the two modes speak the same words: Essencial hides information and renames no term. The shared modules (the open action,
// the Mural summary, the notice of a machine, the registry of screens) write the same text in `dev` and in `project`.
// Synthetic data only.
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
// @ts-expect-error: idem
const message = await import('../../ui/screens/session-message.js');

const essential = () => labels.setStateLabelMode('project');
afterEach(() => labels.setStateLabelMode('dev'));

/** Runs `read` in Completo, then in Essencial, and returns both (#754). */
function inBoth<T>(read: () => T): [T, T] {
  labels.setStateLabelMode('dev');
  const full = read();
  essential();
  return [full, read()];
}

describe('#754 the same words in both modes', () => {
  test('where a permission is answered is named the same: Claude Desktop, the terminal, or the session', () => {
    for (const [entrypoint, text] of [['claude-desktop', 'no Claude Desktop'], ['cli', 'no terminal'], [undefined, 'na sessão']] as const) {
      const [full, short] = inBoth(() => message.whereToAnswer(entrypoint));
      assert.equal(full, text);
      assert.equal(short, text);
    }
  });

  test('the open action names its destination the same', () => {
    for (const target of ['desktop', 'terminal', 'terminal-live']) {
      const [full, short] = inBoth(() => open.describeOpenAction({ target }));
      assert.deepEqual(short, full, target);
    }
    assert.equal(open.describeOpenAction({ target: 'desktop' }).label, 'Abrir no Claude Desktop');
    const [a, b] = inBoth(() => open.describeOpenAction({ target: 'remote' }, { machine: 'Workstation' }));
    assert.deepEqual(b, a);
    assert.equal(b.smallLabel, 'Roda em Workstation');
    const [x, y] = inBoth(() => [open.openedText('desktop'), open.openedText('terminal'), open.stateOfAnswer(null, { message: '' }).text]);
    assert.deepEqual(y, x);
    assert.deepEqual(y.slice(0, 2), ['Aberta no Claude Desktop', 'Aberta no terminal']);
  });

  test('the Mural summary says sessões in both', () => {
    const [full, short] = inBoth(() => sections.summaryOf({ blocked: 2, active: 0, idle: 0, completed: 0 }).lead);
    assert.equal(full, '2 sessões precisam de você.');
    assert.equal(short, full);
  });

  test('the notice of a machine down says sessões in both', () => {
    const m = { id: 'ws', label: 'Workstation', state: 'unreachable', lastReadAt: null, held: null };
    const [full, short] = inBoth(() => [filter.downText(m).text, filter.downText({ ...m, held: 'stopped' }).text]);
    assert.deepEqual(short, full);
    assert.equal(short[0], 'As sessões de lá voltam quando ela responder.');
  });

  test('the title of a screen and the labels of the bar and of the tabs are the same', () => {
    const byId = (id: string) => screens.SCREENS.find((s: { id: string }) => s.id === id);
    const titles = (ids: string[]) => ids.map((id) => screens.screenTitle(byId(id)));
    const [full, short] = inBoth(() => titles(['sessions', 'analytics', 'adrs', 'session-detail', 'wall']));
    assert.deepEqual(short, full);
    assert.equal(short[1], 'Analytics');

    const bar = (mode: string) => screens.sidebarSections(screens.SCREENS, screens.SECTIONS, mode).flatMap((s: { items: { label: string; id: string }[] }) => s.items.map((i) => [i.id, i.label]));
    const completo = new Map(bar('dev'));
    for (const [id, label] of bar('project')) assert.equal(label, completo.get(id), id);

    for (const id of ['analytics', 'project', 'decisions', 'sessions']) {
      assert.deepEqual(screens.tabsFor(id, 'project').tabs.map((t: { label: string }) => t.label).filter((l: string) => screens.tabsFor(id, 'dev').tabs.some((t: { label: string }) => t.label === l)), screens.tabsFor(id, 'dev').tabs.map((t: { label: string }) => t.label).filter((l: string) => screens.tabsFor(id, 'project').tabs.some((t: { label: string }) => t.label === l)), id);
    }
    assert.equal(screens.tabsFor('project', 'project').tabs.at(-1).label, 'Por status do Project');
    assert.deepEqual(screens.tabsFor('analytics', 'project').tabs.map((t: { label: string }) => t.label), ['Uso', 'Resumo']);
  });

  test('the state labels are one set in both modes', () => {
    const ids = ['permission', 'question', 'error', 'failed', 'abandoned', 'turn_ended'];
    const [full, short] = inBoth(() => ids.map((id) => [labels.stateLabel(id), labels.stateLabel(id, { plural: true })]));
    assert.deepEqual(short, full);
    assert.equal(labels.stateLabel('permission'), 'Pede permissão');
  });
});
