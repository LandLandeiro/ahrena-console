// #754: "what asks for action never goes away": the "N esperam" tag of the Mural is the same number in Dev and in Projeto, and a conversation at 80%
// says "Conversa quase cheia" in Projeto while a failed one offers "Abrir para retomar". Synthetic data only.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ElementoFalso, instalarDomFalso } from './fake-dom.ts';

instalarDomFalso();
// @ts-expect-error: browser module, plain JavaScript
import { createCounts } from '../../ui/counts.js';
// @ts-expect-error: idem
import { setAppMode } from '../../ui/mode.js';
// @ts-expect-error: idem
import { cardContent } from '../../ui/screens/wall.js';

const mode = (value: 'dev' | 'project') => setAppMode(value, { root: new ElementoFalso('html'), storage: { getItem: () => null, setItem: () => {} }, persist: false });

describe('#754 the waiting tag does not depend on the mode', () => {
  for (const m of ['dev', 'project'] as const) {
    test(`${m}: three waiting say "3 esperam"`, async () => {
      mode(m);
      const shown: unknown[] = [];
      const read = async (route: string) => (route.startsWith('/api/attention') ? { blocked: 3, items: [] } : { total: 0, columns: [] });
      const counts = createCounts({ read, nav: { tag: (id: string, tag: unknown) => id === 'wall' && shown.push(tag) } });
      await counts.refresh();
      assert.deepEqual(shown.at(-1), { tone: 'waiting', text: '3 esperam' });
    });
  }
});

describe('#754 the context warning in Projeto', () => {
  const card = (pct: number, extra: Record<string, unknown> = {}) => ({ id: 's1', title: 'Pedidos', status: 'running', attention: null, context: { pct }, ...extra });
  test('Projeto: nothing at 79%, "Conversa quase cheia" at 80%', () => {
    mode('project');
    assert.equal(cardContent(card(79)).usage, null);
    assert.equal(cardContent(card(80)).usage?.label, 'Conversa quase cheia');
  });
  test('Dev keeps the number from 90%', () => {
    mode('dev');
    assert.equal(cardContent(card(85)).usage, null);
    assert.match(cardContent(card(92)).usage?.label ?? '', /92%/);
  });
});
