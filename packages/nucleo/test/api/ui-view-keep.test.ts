// #754: a switch of the mode keeps the scroll and the focus of the open screen (item 7 of "O que pede ação nunca some"). Synthetic data only.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { documentoFalso, ElementoFalso, instalarDomFalso } from './fake-dom.ts';

instalarDomFalso();
// @ts-expect-error: browser module, plain JavaScript
import { captureView, restoreView } from '../../ui/view-keep.js';

const button = (label: string, key?: string) => {
  const b = new ElementoFalso('button');
  b.textContent = label;
  if (key) b.setAttribute('data-key', key);
  return b;
};
const redraw = (area: ElementoFalso, ...next: ElementoFalso[]) => area.replaceChildren(...next);

describe('#754 the view a mode switch keeps', () => {
  test('the scroll and the focused control come back after the screen is drawn again, with other words', () => {
    const area = new ElementoFalso('main');
    area.append(button('Abrir', 'open-1'), button('Responder', 'answer-1'));
    area.scrollTop = 420;
    (area.querySelectorAll('button')[1] as ElementoFalso).focus();
    const kept = captureView(area, documentoFalso);
    redraw(area, button('Abrir no Claude', 'open-1'), button('Responder no Claude', 'answer-1'));
    area.scrollTop = 0;
    restoreView(kept, area);
    assert.equal(area.scrollTop, 420);
    assert.equal(documentoFalso.activeElement, area.querySelectorAll('button')[1]);
  });

  test('a control with no key is found again by its tag and text', () => {
    const area = new ElementoFalso('main');
    area.append(button('Atualizar'));
    (area.querySelectorAll('button')[0] as ElementoFalso).focus();
    const kept = captureView(area, documentoFalso);
    redraw(area, button('Atualizar'));
    restoreView(kept, area);
    assert.equal(documentoFalso.activeElement, area.querySelectorAll('button')[0]);
  });

  test('a focus outside the content (the mode button) is left alone', () => {
    const area = new ElementoFalso('main');
    area.append(button('Atualizar'));
    const outside = button('Modo');
    outside.focus();
    const kept = captureView(area, documentoFalso);
    assert.equal(kept.focus, null);
    redraw(area, button('Atualizar'));
    restoreView(kept, area);
    assert.equal(documentoFalso.activeElement, outside);
  });

  test('the shell keeps the view across the redraw of a switch', async () => {
    const { readFileSync } = await import('node:fs');
    const app = readFileSync(new URL('../../ui/app.js', import.meta.url), 'utf8');
    assert.match(app, /captureView\(area\)/);
    assert.match(app, /restoreView\(/);
  });
});
