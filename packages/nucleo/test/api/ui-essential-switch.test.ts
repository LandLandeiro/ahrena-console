// #754: a switch of the mode keeps the screen that is open; only a switch to Essencial on a screen Essencial does not offer goes back to
// the Mural. "Offered" is derived from the registry (`item.project`, `highlights`) and the tab sets, not from a second list. Synthetic data only.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

// @ts-expect-error: browser module, plain JavaScript
const registry = await import('../../ui/screens.js');
const { SCREENS, TAB_SETS, findScreen, offeredInEssential, routeAfterModeSwitch } = registry;

type Entry = { id: string; route: string; item?: { project?: unknown }; highlights?: unknown };
const screen = (path: string): Entry => findScreen(path).screen;
const offered = (path: string) => offeredInEssential(screen(path));

describe('#754 which screens Essencial offers', () => {
  test('the screens of the Essencial bar are offered', () => {
    for (const path of ['/ui/wall', '/ui/sessions', '/ui/work', '/ui/repos', '/ui/decisions', '/ui/analytics']) assert.equal(offered(path), true, path);
  });

  test('the details and the merged screens of an offered screen are offered', () => {
    for (const path of ['/ui/sessions/abc-123', '/ui/sessions/abc-123/agents/main', '/ui/repos/acme/app', '/ui/repos/acme/app/instructions', '/ui/history', '/ui/kanban', '/ui/project', '/ui/analytics/cost', '/ui/adrs', '/ui/pdrs', '/ui/adrs/acme/app/0001-x', '/ui/pdrs/acme/app/0002-y', '/ui']) {
      assert.equal(offered(path), true, path);
    }
  });

  test('the screens out of the bar and out of its families are not offered', () => {
    for (const path of ['/ui/machines/local', '/ui/machines/ws', '/ui/connections', '/ui/connections/github', '/ui/agent-config']) assert.equal(offered(path), false, path);
  });

  test('the screens that only a Completo tab reaches are not offered: Orquestração and Eventos', () => {
    assert.equal(offered('/ui/workflows'), false);
    assert.equal(offered('/ui/feed'), false);
    const devOnly = TAB_SETS.flatMap((set: { tabs: { mode?: string; screens: string[] }[] }) => set.tabs.filter((t) => t.mode === 'dev').flatMap((t) => t.screens));
    for (const id of devOnly) assert.equal(offeredInEssential(SCREENS.find((s: Entry) => s.id === id)), false, id);
  });

  test('it follows the table: a screen that gets an Essencial item, and its details, become offered; one that loses it, not', () => {
    const without = SCREENS.map((s: Entry) => (s.id === 'repos' ? { ...s, item: { label: 'Repositórios', icon: 'repos', section: 'delivery' } } : s));
    const byId = (id: string) => without.find((s: Entry) => s.id === id);
    assert.equal(offeredInEssential(byId('repos'), without), false);
    assert.equal(offeredInEssential(byId('repo'), without), false, 'the repo detail lights Repositórios');
    assert.equal(offeredInEssential(byId('repo-tab'), without), false);
    for (const id of ['repos', 'repo', 'repo-tab']) assert.equal(offeredInEssential(SCREENS.find((s: Entry) => s.id === id)), true, `${id} with the real table`);
  });

  test('a missing screen is not offered', () => {
    assert.equal(offeredInEssential(null), false);
    assert.equal(offeredInEssential(undefined), false);
  });
});

describe('#754 where a switch of the mode takes the person', () => {
  const MURAL = '/ui/wall';

  test('a switch to Essencial on an offered screen keeps the route', () => {
    for (const path of ['/ui/wall', '/ui/sessions', '/ui/sessions/abc-123', '/ui/work', '/ui/repos', '/ui/repos/acme/app', '/ui/decisions', '/ui/adrs', '/ui/analytics', '/ui/history']) {
      assert.equal(routeAfterModeSwitch('project', path), null, path);
    }
  });

  test('a switch to Essencial on a screen it does not offer lands on the Mural', () => {
    for (const path of ['/ui/machines/local', '/ui/machines/ws', '/ui/connections', '/ui/connections/aws', '/ui/workflows', '/ui/feed', '/ui/agent-config']) {
      assert.equal(routeAfterModeSwitch('project', path), MURAL, path);
    }
    assert.equal(MURAL, SCREENS.find((s: Entry) => s.id === 'wall').route, 'the Mural is the wall screen of the registry');
  });

  test('a switch back to Completo never navigates', () => {
    for (const path of ['/ui/wall', '/ui/machines/local', '/ui/connections', '/ui/workflows', '/ui/feed', '/ui/sessions/abc-123', '/ui/nowhere']) {
      assert.equal(routeAfterModeSwitch('dev', path), null, path);
    }
  });

  test('a path that is no screen stays where it is, for the shell to say so', () => {
    assert.equal(routeAfterModeSwitch('project', '/ui/nowhere'), null);
  });

  test('the shell asks this function on a switch, and the redraw in place keeps the view', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { UI_FOLDER } = await import('../../src/api/ui.ts');
    const app = readFileSync(join(UI_FOLDER, 'app.js'), 'utf8');
    assert.match(app, /routeAfterModeSwitch\(mode, location\.pathname\)/);
    assert.match(app, /captureView\(area\)/);
    assert.match(app, /restoreView\(kept, area\)/);
  });
});
