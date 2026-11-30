// The shared "open the session where it runs" action of the /ui (#285, C70 and C71): what it shows
// per target, what the click sends and the states beside the button. The writer is a stub: nothing
// here reaches a core, a terminal or the Claude Desktop.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { UI_FOLDER } from '../../src/api/ui.ts';
import { documentoFalso, ElementoFalso, instalarDomFalso, texto } from './fake-dom.ts';

instalarDomFalso();
// @ts-expect-error: browser module, plain JavaScript
const { describeOpenAction, openAction, openedText, openRoute, openStateOf, resetOpenStates, stateOfAnswer, FAIL_MS, SUCCESS_MS } = await import('../../ui/open-action.js');
// @ts-expect-error: idem
const { ICON_NAMES } = await import('../../ui/dom.js');

const UUID = '4d2a9c35-1b7e-4c11-9d0a-2f6c8e1a7b30';
const COMMAND = `cd '/tmp/demo' && claude --resume ${UUID}`;

type Call = { route: string; body: unknown };
/** A writer stub: records the call and answers with `answer` (or throws it, when it is an Error). */
function stubWriter(answer: unknown) {
  const calls: Call[] = [];
  let release!: () => void;
  const gate = new Promise<void>((ok) => (release = ok));
  const write = async (route: string, body: unknown) => {
    calls.push({ route, body });
    await gate;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { write, calls, release };
}
function writeError(message: string, status: number, body: Record<string, unknown>) {
  return Object.assign(new Error(message), { name: 'WriteError', status, body });
}
const settle = () => new Promise((ok) => setTimeout(ok, 0));
const byClass = (root: ElementoFalso, c: string) => root.querySelectorAll(`.${c}`);
const clickEvent = () => ({ type: 'click' }) as { type: string; defaultPrevented?: boolean };

// The open state is kept by session id across redraws (module level): each test starts clean, and
// the clipboard stub of a test does not leak into the next.
const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
beforeEach(() => resetOpenStates());
afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
});
const stubClipboard = (writeText: (t: string) => Promise<void>) => Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText } }, configurable: true });

describe('open action: what it shows per target', () => {
  test('the five targets: label, icon, title and disabled', () => {
    assert.deepEqual(
      ['desktop', 'terminal', 'terminal-live'].map((target) => {
        const d = describeOpenAction({ target, command: null });
        return [d.label, d.icon, d.title, d.disabled, d.external];
      }),
      [
        ['Abrir no Claude Desktop', 'monitor', 'Abre a conversa no Claude Desktop', false, true],
        ['Abrir no terminal', 'terminal', 'Abre o terminal padrão e roda claude --resume na pasta da sessão', false, true],
        ['Ir para o terminal', 'square-terminal', 'Já roda num terminal; traz a janela à frente', false, false],
      ],
    );
    const remote = describeOpenAction({ target: 'remote', command: null }, { machine: 'ws-exemplo' });
    assert.deepEqual([remote.label, remote.disabled, remote.where, remote.smallLabel], ['Abrir no terminal', true, 'roda em ws-exemplo', 'Roda em ws-exemplo']);
    const unknown = describeOpenAction({ target: 'remote', command: null });
    assert.deepEqual([unknown.where, unknown.smallLabel, unknown.title], ['roda em outra máquina', 'Roda em outra máquina', 'A sessão roda em outra máquina']);
    assert.equal(describeOpenAction({ target: 'none', command: null }), null);
    assert.equal(describeOpenAction(undefined), null);
    for (const t of ['desktop', 'terminal', 'terminal-live']) assert.ok(ICON_NAMES.includes(describeOpenAction({ target: t }).icon));
    assert.ok(ICON_NAMES.includes('server') && ICON_NAMES.includes('external') && ICON_NAMES.includes('copy'));
  });

  test('the success text by `opened`, and the failure keeps the core text and its command', () => {
    assert.deepEqual(['desktop', 'terminal', 'focused'].map(openedText), ['Aberta no Claude Desktop', 'Aberta no terminal', 'Terminal à frente']);
    assert.deepEqual(stateOfAnswer({ ok: true, opened: 'focused' }), { kind: 'ok', text: 'Terminal à frente' });
    assert.deepEqual(stateOfAnswer(null, writeError('Nenhum terminal respondeu', 502, { error: 'x', command: COMMAND })), { kind: 'fail', text: 'Nenhum terminal respondeu', command: COMMAND });
    assert.deepEqual(stateOfAnswer(null, writeError('Sem pasta', 422, { error: 'Sem pasta' })), { kind: 'fail', text: 'Sem pasta', command: null });
    assert.equal(openRoute(UUID), `/api/sessions/${UUID}/open`);
  });

  test('the DOM per size: full has the label and the external mark, small the label, icon only the icon with aria-label', () => {
    const full = openAction({ id: UUID, open: { target: 'desktop', command: null } }, { size: 'full' }) as ElementoFalso;
    const fullButton = full.querySelector('button')!;
    assert.equal(texto(fullButton), 'Abrir no Claude Desktop');
    assert.equal(fullButton.querySelectorAll('svg').length, 2, 'monitor and the external mark');
    assert.equal(full.querySelector('.open-status')!.getAttribute('role'), 'status');
    assert.equal(full.querySelector('.open-status')!.getAttribute('aria-live'), 'polite');

    const small = openAction({ id: UUID, open: { target: 'terminal', command: COMMAND } }, { size: 'small' }) as ElementoFalso;
    assert.equal(texto(small.querySelector('button')), 'Abrir no terminal');
    assert.equal(small.querySelector('button')!.querySelectorAll('svg').length, 1, 'no external mark in the foot');

    const live = openAction({ id: UUID, open: { target: 'terminal-live', command: COMMAND } }, { size: 'icon' }) as ElementoFalso;
    const iconButton = live.querySelector('button')!;
    assert.equal(texto(iconButton), '');
    assert.equal(iconButton.getAttribute('aria-label'), 'Ir para o terminal');
    assert.equal(iconButton.getAttribute('title'), 'Já roda num terminal; traz a janela à frente');

    const remoteFull = openAction({ id: UUID, open: { target: 'remote', command: null } }, { size: 'full' }) as ElementoFalso;
    assert.equal(remoteFull.querySelector('button')!.getAttribute('aria-disabled'), 'true');
    assert.equal(texto(remoteFull), 'Abrir no terminal roda em outra máquina');
    const remoteSmall = openAction({ id: UUID, open: { target: 'remote', command: null } }, { size: 'small', machine: 'ws-exemplo' }) as ElementoFalso;
    assert.equal(texto(remoteSmall), 'Roda em ws-exemplo');
    const remoteIcon = openAction({ id: UUID, open: { target: 'remote', command: null } }, { size: 'icon', machine: 'ws-exemplo' }) as ElementoFalso;
    assert.equal(remoteIcon.querySelector('button')!.getAttribute('title'), 'A sessão roda em ws-exemplo');

    assert.equal(openAction({ id: 'demo-1', open: { target: 'none', command: null } }, { size: 'icon' }), null, 'none: no button at all');
  });
});

describe('open action: label and primary variant (#751)', () => {
  const session = { id: UUID, open: { target: 'desktop', command: null } };
  const classes = (root: ElementoFalso) => root.querySelector('button')!.getAttribute('class')!.split(' ');

  test('without options the button is the outline one, with its own label, as on the other screens', () => {
    const root = openAction(session, { size: 'small' }) as ElementoFalso;
    assert.ok(classes(root).includes('outline'));
    assert.ok(!classes(root).includes('primary'));
    assert.ok(classes(root).includes('sm') && !classes(root).includes('md'), 'the other screens keep the 28px button');
    assert.equal(texto(root.querySelector('button')), 'Abrir no Claude Desktop');
  });

  test('label changes the text and primary swaps outline for primary, keeping the size and the target', () => {
    const root = openAction(session, { size: 'small', label: 'Responder no Claude', primary: true }) as ElementoFalso;
    const button = root.querySelector('button')!;
    assert.equal(texto(button), 'Responder no Claude');
    assert.ok(classes(root).includes('primary'));
    assert.ok(!classes(root).includes('outline'));
    assert.ok(classes(root).includes('md') && !classes(root).includes('sm'), 'primary is the 32px button of the kit');
    assert.equal(button.getAttribute('data-open-target'), 'desktop');
    assert.equal(button.getAttribute('title'), 'Abre a conversa no Claude Desktop');
  });

  test('the label sits in its own .open-label, so a long one is cut with an ellipsis and the icon stays', () => {
    const root = openAction(session, { size: 'small', label: 'Responder no Claude', primary: true }) as ElementoFalso;
    const label = root.querySelector('button .open-label')!;
    assert.equal(texto(label), 'Responder no Claude');
    assert.equal(texto(root.querySelector('button')), 'Responder no Claude');
    assert.equal(label.querySelector('svg, .icon, i'), null, 'the icon is outside the label');
  });

  test('a remote session stays as it is: aria-disabled, "Roda em …", never primary', () => {
    const remote = { id: UUID, open: { target: 'desktop', command: null }, machine: { id: 'ws', label: 'ws-exemplo' } };
    const root = openAction(remote, { size: 'small', machine: 'ws-exemplo', label: 'Responder no Claude', primary: true }) as ElementoFalso;
    assert.equal(root.querySelector('button')!.getAttribute('aria-disabled'), 'true');
    assert.equal(texto(root), 'Roda em ws-exemplo');
    assert.ok(!classes(root).includes('primary'));
    assert.ok(classes(root).includes('outline'));
    assert.ok(classes(root).includes('md') && !classes(root).includes('sm'), 'the "Roda em …" of the card is 32px too, in outline');
    // #751: the full size has no smaller label to fall back on, so only the disabled check keeps the remote text.
    const full = openAction(remote, { size: 'full', machine: 'ws-exemplo', label: 'Responder no Claude' }) as ElementoFalso;
    assert.equal(texto(full), texto(openAction(remote, { size: 'full', machine: 'ws-exemplo' }) as ElementoFalso));
    assert.ok(!texto(full).includes('Responder no Claude'));
  });

  test('without primary the remote one and the icon keep their sizes', () => {
    const remote = { id: UUID, open: { target: 'desktop', command: null }, machine: { id: 'ws', label: 'ws-exemplo' } };
    assert.ok(classes(openAction(remote, { size: 'small', machine: 'ws-exemplo' }) as ElementoFalso).includes('sm'));
    assert.ok(classes(openAction(session, { size: 'full' }) as ElementoFalso).includes('md'));
    assert.ok(!classes(openAction(session, { size: 'icon' }) as ElementoFalso).includes('md'));
  });

  test('an action that does not exist is still null', () => {
    assert.equal(openAction({ id: UUID, open: { target: 'none', command: null } }, { size: 'small', label: 'x', primary: true }), null);
  });

  test('the primary click still opens the session', async () => {
    const w = stubWriter({ ok: true, opened: 'desktop' });
    const root = openAction(session, { size: 'small', label: 'Responder no Claude', primary: true, write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    assert.deepEqual(w.calls, [{ route: openRoute(UUID), body: {} }]);
    w.release();
    await settle();
  });
});

describe('open action: the click', () => {
  test('the clipboard refuses: "Não deu para copiar", data-copied false', async () => {
    stubClipboard(async () => {
      throw new Error('denied');
    });
    const w = stubWriter(writeError('Nenhum terminal respondeu', 502, { error: 'Nenhum terminal respondeu', command: COMMAND }));
    w.release();
    const root = openAction({ id: UUID, open: { target: 'terminal', command: COMMAND } }, { size: 'full', write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    await settle();
    const copy = root.querySelector('.open-copy')!;
    copy.click();
    await settle();
    assert.equal(texto(copy), 'Não deu para copiar');
    assert.equal(copy.getAttribute('data-copied'), 'false');
    assert.equal(copy.getAttribute('aria-label'), 'Não deu para copiar');
  });

  test('an AbortError (the screen left) goes back to idle, with nothing kept', async () => {
    const w = stubWriter(Object.assign(new Error('left'), { name: 'AbortError' }));
    w.release();
    const root = openAction({ id: UUID, open: { target: 'desktop', command: null } }, { size: 'full', write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    await settle();
    assert.equal(texto(root.querySelector('.open-status')), '');
    assert.equal(root.querySelector('.open-status')!.getAttribute('data-state'), 'idle');
    assert.equal(openStateOf(UUID), null);
  });

  test('small size: the failure with the icon-only "Copiar comando", labelled', async () => {
    const w = stubWriter(writeError('Nenhum terminal respondeu', 409, { error: 'Nenhum terminal respondeu', command: COMMAND }));
    w.release();
    const root = openAction({ id: UUID, open: { target: 'terminal-live', command: COMMAND } }, { size: 'small', write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    await settle();
    assert.equal(texto(root.querySelector('.open-fail')), 'Nenhum terminal respondeu');
    const copy = root.querySelector('.open-copy')!;
    assert.equal(texto(copy), '', 'icon only in the foot');
    assert.equal(copy.getAttribute('aria-label'), 'Copiar comando');
    assert.equal(byClass(root, 'open-close').length, 0, 'only the icon popover has Fechar');
  });

  test('with `reveal` a failure scrolls the notice into view once the action is on the page, and never without the option (#751)', async () => {
    const seen: unknown[] = [];
    const attach = (root: ElementoFalso, on = true) => {
      const status = root.querySelector('.open-status') as ElementoFalso & { isConnected?: boolean; scrollIntoView?: (o: unknown) => void };
      status.isConnected = on;
      status.scrollIntoView = (o) => seen.push(o);
    };
    const failing = () => stubWriter(writeError('Nenhum terminal respondeu', 502, { error: 'Nenhum terminal respondeu', command: COMMAND }));
    const session = { id: UUID, open: { target: 'terminal-live', command: COMMAND } };
    for (const size of ['small', 'icon']) {
      seen.length = 0;
      resetOpenStates();
      const w = failing();
      w.release();
      const root = openAction(session, { size, write: w.write, reveal: true }) as ElementoFalso;
      attach(root);
      root.querySelector('button')!.click();
      await settle();
      assert.ok(seen.length >= 1, `${size}: the notice scrolls into view`);
      assert.deepEqual(seen[0], { block: 'nearest' }, `${size}: the least scroll that shows it`);
    }
    seen.length = 0;
    resetOpenStates();
    const w = failing();
    w.release();
    const plain = openAction(session, { size: 'icon', write: w.write }) as ElementoFalso;
    attach(plain);
    plain.querySelector('button')!.click();
    await settle();
    assert.equal(seen.length, 0, 'the other screens never scroll');
  });

  describe('the notice scroll of `reveal` (#751)', () => {
    type Probe = ElementoFalso & { isConnected?: boolean; scrollIntoView: (o: unknown) => void; getBoundingClientRect?: () => unknown };
    const VIEW = { innerHeight: 800, innerWidth: 1200 };
    const saved = Object.fromEntries(Object.keys(VIEW).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
    beforeEach(() => Object.entries(VIEW).forEach(([k, value]) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })));
    afterEach(() => {
      for (const [k, d] of Object.entries(saved)) {
        if (d) Object.defineProperty(globalThis, k, d);
        else delete (globalThis as Record<string, unknown>)[k];
      }
    });
    const session = { id: UUID, open: { target: 'terminal-live', command: COMMAND } };
    const rect = (top: number) => ({ top, bottom: top + 32, left: 40, right: 240, width: 200, height: 32 });
    /** #751: puts the action on the page, connected, counting scrolls, the button at `top`. */
    const place = (root: ElementoFalso, seen: unknown[], top: number | null) => {
      const status = root.querySelector('.open-status') as Probe;
      status.isConnected = true;
      status.scrollIntoView = (o) => seen.push(o);
      if (top !== null) (root.querySelector('button') as Probe).getBoundingClientRect = () => rect(top);
    };
    const failing = () => stubWriter(writeError('Nenhum terminal respondeu', 502, { error: 'Nenhum terminal respondeu', command: COMMAND }));

    for (const size of ['small', 'icon']) {
      test(`${size}: no scroll while it is busy or after a success`, async () => {
        const seen: unknown[] = [];
        const w = stubWriter({ ok: true, opened: 'terminal' });
        const root = openAction(session, { size, write: w.write, reveal: true }) as ElementoFalso;
        place(root, seen, 100);
        root.querySelector('button')!.click();
        await settle();
        assert.equal(openStateOf(UUID).kind, 'busy');
        assert.equal(seen.length, 0, 'busy');
        w.release();
        await settle();
        assert.equal(openStateOf(UUID).kind, 'ok');
        assert.equal(seen.length, 0, 'ok');
      });

      test(`${size}: one scroll on a failure with the button on screen, none with it off screen`, async () => {
        for (const [top, expected] of [[100, 1], [-200, 0], [900, 0], [-20, 1], [790, 1]] as const) {
          resetOpenStates();
          const seen: unknown[] = [];
          const w = failing();
          w.release();
          const root = openAction(session, { size, write: w.write, reveal: true }) as ElementoFalso;
          place(root, seen, top);
          root.querySelector('button')!.click();
          await settle();
          assert.equal(openStateOf(UUID).kind, 'fail');
          assert.deepEqual(seen, expected ? [{ block: 'nearest' }] : [], `button at ${top}`);
        }
      });

      test(`${size}: a build with a failure already in the state does not scroll`, async () => {
        const w = failing();
        w.release();
        const first = openAction(session, { size, write: w.write, reveal: true }) as ElementoFalso;
        first.querySelector('button')!.click();
        await settle();
        assert.equal(openStateOf(UUID).kind, 'fail');
        const seen: unknown[] = [];
        const had = Object.getOwnPropertyDescriptor(ElementoFalso.prototype, 'scrollIntoView');
        Object.defineProperty(ElementoFalso.prototype, 'isConnected', { value: false, configurable: true, writable: true });
        Object.defineProperty(ElementoFalso.prototype, 'scrollIntoView', { value: (o: unknown) => seen.push(o), configurable: true, writable: true });
        try {
          const rebuilt = openAction(session, { size, write: w.write, reveal: true }) as ElementoFalso;
          assert.equal(texto(rebuilt.querySelector('.open-fail')), 'Nenhum terminal respondeu', 'the redraw shows the failure');
        } finally {
          Reflect.deleteProperty(ElementoFalso.prototype, 'isConnected');
          if (had) Object.defineProperty(ElementoFalso.prototype, 'scrollIntoView', had);
        }
        assert.deepEqual(seen, []);
      });
    }

    test('a button without getBoundingClientRect (a fake DOM) is taken as on screen', async () => {
      const seen: unknown[] = [];
      const w = failing();
      w.release();
      const root = openAction(session, { size: 'small', write: w.write, reveal: true }) as ElementoFalso;
      place(root, seen, null);
      root.querySelector('button')!.click();
      await settle();
      assert.equal(seen.length, 1);
    });
  });

  test('the state survives a redraw: a second action for the same id shows the busy, refuses the click, then shows the failure with its copy', async () => {
    const w = stubWriter(writeError('Nenhum terminal respondeu', 409, { error: 'Nenhum terminal respondeu', command: COMMAND }));
    const session = { id: UUID, open: { target: 'terminal-live', command: COMMAND } };
    const first = openAction(session, { size: 'icon', write: w.write }) as ElementoFalso;
    first.querySelector('button')!.click();
    // The screen redraws while the open is in flight.
    const second = openAction(session, { size: 'icon', write: w.write }) as ElementoFalso;
    assert.equal(texto(second.querySelector('.open-status')), 'Abrindo…');
    assert.equal(second.querySelector('button')!.getAttribute('aria-busy'), 'true');
    second.querySelector('button')!.click();
    assert.equal(w.calls.length, 1, 'no second terminal');
    w.release();
    await settle();
    assert.equal(texto(second.querySelector('.open-fail')), 'Nenhum terminal respondeu');
    // And again after the answer: a third build still shows the failure and its copy.
    const third = openAction(session, { size: 'icon', write: w.write }) as ElementoFalso;
    assert.equal(texto(third.querySelector('.open-fail')), 'Nenhum terminal respondeu');
    assert.equal(third.querySelectorAll('.open-copy').length, 1);
    assert.ok(openStateOf(UUID).until - Date.now() <= FAIL_MS);
    assert.equal(openStateOf(UUID, Date.now() + FAIL_MS + 1), null, 'gone after the long TTL');
  });

  test('icon size: the failure popover closes with Fechar and with Escape; the next click clears it', async () => {
    const w = stubWriter(writeError('Nenhum terminal respondeu', 409, { error: 'Nenhum terminal respondeu', command: COMMAND }));
    w.release();
    const session = { id: UUID, open: { target: 'terminal-live', command: COMMAND } };
    const root = openAction(session, { size: 'icon', write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    await settle();
    const close = root.querySelector('.open-close')!;
    assert.equal(close.getAttribute('aria-label'), 'Fechar');
    close.click();
    assert.equal(texto(root.querySelector('.open-status')), '');
    assert.equal(openStateOf(UUID), null);

    root.querySelector('button')!.click();
    await settle();
    assert.ok(root.querySelector('.open-fail'));
    root.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(texto(root.querySelector('.open-status')), '');

    root.querySelector('button')!.click();
    await settle();
    const ok = stubWriter({ ok: true, opened: 'focused' });
    const again = openAction(session, { size: 'icon', write: ok.write }) as ElementoFalso;
    again.querySelector('button')!.click();
    assert.equal(texto(again.querySelector('.open-status')), 'Abrindo…', 'the click replaced the failure');
    ok.release();
    await settle();
    assert.equal(texto(again.querySelector('.open-status')), 'Terminal à frente');
  });

  test('busy "Abrindo…" with the button aria-busy (never `disabled`, which drops the focus), then the success beside it, gone after a while', async () => {
    for (const [target, opened, text] of [['desktop', 'desktop', 'Aberta no Claude Desktop'], ['terminal', 'terminal', 'Aberta no terminal'], ['terminal-live', 'focused', 'Terminal à frente']]) {
      const w = stubWriter({ ok: true, opened });
      const root = openAction({ id: UUID, open: { target, command: null } }, { size: 'full', write: w.write, successMs: 20 }) as ElementoFalso;
      const button = root.querySelector('button')!;
      const ev = clickEvent();
      button.dispatchEvent(ev);
      assert.equal(ev.defaultPrevented, true);
      assert.deepEqual(w.calls, [{ route: `/api/sessions/${UUID}/open`, body: {} }]);
      assert.equal(texto(root.querySelector('.open-status')), 'Abrindo…');
      assert.equal(button.getAttribute('aria-busy'), 'true');
      assert.equal(button.getAttribute('aria-disabled'), 'true');
      assert.ok(!button.hasAttribute('disabled'), 'the focus stays on the button');
      button.click();
      assert.equal(w.calls.length, 1, 'a click while in flight sends nothing');
      w.release();
      await settle();
      assert.equal(button.getAttribute('aria-busy'), null);
      assert.equal(button.getAttribute('aria-disabled'), null);
      assert.equal(texto(root.querySelector('.open-status')), text);
      assert.equal(byClass(root, 'open-copy').length, 0);
      await new Promise((ok) => setTimeout(ok, 40));
      assert.equal(texto(root.querySelector('.open-status')), '', 'the success fades');
    }
    assert.equal(SUCCESS_MS, 4000);
  });

  test('an error with a command shows the core text and "Copiar comando", which copies it', async () => {
    const copied: string[] = [];
    stubClipboard(async (t: string) => void copied.push(t));
    const w = stubWriter(writeError('Nenhum app de terminal respondeu', 502, { error: 'Nenhum app de terminal respondeu', command: COMMAND }));
    w.release();
    const root = openAction({ id: UUID, open: { target: 'terminal', command: COMMAND } }, { size: 'full', write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    await settle();
    assert.equal(texto(root.querySelector('.open-fail')), 'Nenhum app de terminal respondeu');
    const copy = root.querySelector('.open-copy')!;
    assert.equal(texto(copy), 'Copiar comando');
    copy.click();
    await settle();
    assert.deepEqual(copied, [COMMAND], 'the command of the answer, not screen text');
    assert.equal(texto(copy), 'Copiado');
  });

  test('an error without a command shows only the text; the remote button sends nothing', async () => {
    const w = stubWriter(writeError('A sessão não tem pasta para abrir', 422, { error: 'A sessão não tem pasta para abrir' }));
    w.release();
    const root = openAction({ id: UUID, open: { target: 'desktop', command: null } }, { size: 'icon', write: w.write }) as ElementoFalso;
    root.querySelector('button')!.click();
    await settle();
    assert.equal(texto(root.querySelector('.open-status')), 'A sessão não tem pasta para abrir');
    assert.equal(byClass(root, 'open-copy').length, 0);

    const r = stubWriter({ ok: true });
    const remote = openAction({ id: UUID, open: { target: 'remote', command: null } }, { size: 'icon', write: r.write }) as ElementoFalso;
    remote.querySelector('button')!.click();
    assert.equal(r.calls.length, 0);
  });

  test('a click inside the action never reaches the card or row around it', () => {
    const w = stubWriter({ ok: true, opened: 'desktop' });
    const row = documentoFalso.createElement('tr');
    let navigated = 0;
    row.addEventListener('click', () => void navigated++);
    const root = openAction({ id: UUID, open: { target: 'desktop', command: null } }, { size: 'icon', write: w.write }) as ElementoFalso;
    row.append(root);
    root.querySelector('button')!.click();
    root.querySelector('.open-status')!.click();
    assert.equal(navigated, 0);
    assert.equal(w.calls.length, 1);
    w.release();
  });
});

test('open-action.css: the card notice opens below the button, over the card, and the icon notice stays below too (#751)', () => {
  const css = readFileSync(`${UI_FOLDER}open-action.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector: string) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
  const small = rule('.open-size-small .open-status');
  assert.match(small, /top:\s*calc\(100% \+ 6px\)/, 'below the button');
  assert.doesNotMatch(small, /(^|[;\s])bottom:/, 'never above it, where the title of the card is');
  assert.match(small, /max-width:\s*min\([^)]*,\s*100%\)/, 'wide as the card at most');
  assert.match(rule('.open-size-small'), /display:\s*flex/);
  assert.match(rule('.open-size-small'), /(^|[;\s])width:\s*100%/, 'the action spans the act area, so the notice is not as narrow as the button');
  assert.match(rule('.open-size-icon .open-status'), /top:\s*calc\(100% \+ 6px\)/);
});

test('open-action.css: above 600px the notice of an opened leader card sits beside the button, as wide as the button, away from the titles (#751)', () => {
  const css = readFileSync(`${UI_FOLDER}open-action.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const media = css.match(/@media \(min-width: 601px\) \{([\s\S]*?\n)\}/)?.[1] ?? '';
  const rule = (selector: string) => media.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('.open-size-small.open-beside'), /display:\s*inline-flex/);
  assert.match(rule('.open-size-small.open-beside'), /width:\s*auto/);
  const status = rule('.open-size-small.open-beside .open-status');
  assert.match(status, /left:\s*calc\(100% \+ 8px\)/, 'to the right of the button');
  assert.match(status, /top:\s*0/);
  assert.match(status, /bottom:\s*auto/);
  assert.match(status, /width:\s*max-content/);
  assert.match(status, /max-width:\s*300px/);
  assert.doesNotMatch(css.replace(media, ''), /open-beside/, 'only above 600px: below it there is no room');
});

test('open-action.css: only open- classes, no colour by hand, loaded once by index.html', () => {
  const css = readFileSync(`${UI_FOLDER}open-action.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const shell = new Set([...readFileSync(`${UI_FOLDER}shell.css`, 'utf8').matchAll(/\.([a-z][a-z0-9-]*)/g)].map((m) => m[1]!));
  const own = [...new Set([...css.matchAll(/\.([a-z][a-z0-9-]*)/g)].map((m) => m[1]!))].filter((c) => !shell.has(c));
  assert.deepEqual(own.filter((c) => !c.startsWith('open-')), [], 'own class without the open- prefix');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/i);
  const page = readFileSync(`${UI_FOLDER}index.html`, 'utf8');
  assert.equal(page.match(/href="\/ui\/open-action\.css"/g)?.length, 1);
});

// ---------- The Detail (C70): the action in the header row, beside Atualizar, and nowhere else ----------

describe('Detail: the open action in the header (C70)', () => {
  const head = (extra: Record<string, unknown> = {}) => ({
    session: {
      id: UUID,
      title: 'Retry com backoff na fila',
      status: 'waiting',
      attention: { level: 'blocked', reason: 'turn_ended' },
      since: new Date().toISOString(),
      startedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
      model: 'claude-sonnet-5-5',
      cwd: '/tmp/demo',
      banner: null,
    },
    counts: { agents: 1, events: 96 },
    cost: null,
    branch: 'feat/9-retry',
    endedAt: null,
    command: null,
    local: 'local_00000000-0000-4000-8000-000000000000',
    opensSession: true,
    open: { target: 'desktop', command: null },
    ...extra,
  });

  async function mountDetail(data: Record<string, unknown>, write: (route: string, body: unknown) => Promise<unknown>) {
    Object.assign(globalThis, { location: { hash: '', pathname: `/ui/sessions/${UUID}`, search: '' }, history: { replaceState() {} } });
    // @ts-expect-error: browser module, plain JavaScript
    const { mount } = await import('../../ui/screens/session-detail.js');
    const area = documentoFalso.createElement('main');
    const base = `/api/sessions/${UUID}`;
    const abort = () => Object.assign(new Error('left'), { name: 'AbortError' });
    const ctx = {
      params: { id: UUID },
      read: async (route: string) => {
        if (route === base) return data;
        throw abort();
      },
      write,
      title() {},
      onChange() {},
      onRestart() {},
      navigate() {},
    };
    const leave = await mount(area, ctx);
    return { area, leave };
  }

  test('idle: the button sits in the header row, before Atualizar; the idle line has none', async () => {
    const w = stubWriter({ ok: true, opened: 'desktop' });
    const { area, leave } = await mountDetail(head(), w.write);
    try {
      const row = area.querySelector('.sd-actions')!;
      const kids = row.children;
      const action = row.querySelector('.open-action')!;
      assert.ok(action, 'the action is in the actions of the header, beside the meta line');
      assert.equal(kids[kids.indexOf(action) + 1]!.getAttribute('class'), 'sd-refresh', 'right before Atualizar');
      assert.equal(texto(action.querySelector('button')), 'Abrir no Claude Desktop');
      const idle = area.querySelector('.sd-idle')!;
      assert.ok(idle, 'the idle line is drawn');
      assert.equal(idle.querySelectorAll('.open-action').length, 0, 'no open button in the idle line');
      assert.deepEqual(idle.querySelectorAll('button').map(texto), ['Responder'], 'only the reply button of the issue 759 (A2 c), which opens no session');
      action.querySelector('button')!.click();
      assert.deepEqual(w.calls, [{ route: `/api/sessions/${UUID}/open`, body: {} }]);
      w.release();
    } finally {
      leave?.();
    }
  });

  test('#761: Sua vez without a band keeps the notice: a quiet line, role status, the text of the turn, no yellow band; with a band the title says Sua vez', async () => {
    const turn = head({ session: { ...head().session, attention: { level: 'blocked', reason: 'turn_ended' }, banner: null } });
    const { area, leave } = await mountDetail(turn, stubWriter({}).write);
    try {
      const line = area.querySelector('.sd-idle')!;
      assert.ok(line, 'the notice is still drawn');
      assert.equal(line.getAttribute('role'), 'status');
      // #754: the line is the note and the "Responder" button of #759 (A2 c); the sentence is the note alone.
      const note = texto(line.querySelector('p')!);
      assert.match(note, /^Sua vez · o turno terminou (há .+ )?e a vez é sua\.$/);
      assert.ok(!note.includes('Em pausa') && !note.includes('Nada trava'), 'it is not idle');
      assert.deepEqual(line.querySelectorAll('button').map(texto), ['Responder']);
      assert.equal(area.querySelector('.sd-band'), null, 'no strong yellow band');
      const dot = line.querySelector('.attention-dot')!;
      assert.match(dot.getAttribute('class')!, /attention-dot-blocked attention-dot-low/, 'the low dot, beside the text');
      // #754: #759 moved the state pill from `.sd-row` to `.sd-meta`.
      assert.match(texto(area.querySelector('.sd-meta')!), /Sua vez/, 'the header pill is the blocked one, named by its reason');
    } finally {
      leave?.();
    }
    const withBand = head({ session: { ...head().session, attention: { level: 'blocked', reason: 'turn_ended' }, banner: { type: 'question', text: 'Rodo os testes?', since: new Date().toISOString() } } });
    const again = await mountDetail(withBand, stubWriter({}).write);
    try {
      assert.ok(again.area.querySelector('.sd-band'), 'with a banner the band is drawn');
      assert.equal(again.area.querySelector('.sd-idle'), null, 'and the quiet line is not');
      assert.match(texto(again.area.querySelector('.sd-band')!), /Precisa de você · Sua vez\./);
    } finally {
      again.leave?.();
    }
  });

  test('#761: an idle session keeps its idle line, with the hollow dot', async () => {
    const idle = head({ session: { ...head().session, attention: { level: 'idle', reason: 'interrupted' }, banner: null } });
    const { area, leave } = await mountDetail(idle, stubWriter({}).write);
    try {
      const line = area.querySelector('.sd-idle')!;
      // #754: "Em pausa" replaced "Ociosa" (#753); the note is the sentence, the "Responder" button comes beside it (#759).
      assert.match(texto(line.querySelector('p')!), /^Em pausa · interrompida/);
      assert.match(line.querySelector('.attention-dot')!.getAttribute('class')!, /attention-dot-idle/);
    } finally {
      leave?.();
    }
  });

  test('blocked: the yellow band has no button; a terminal session says so in the header', async () => {
    const blocked = head({
      session: { ...head().session, attention: { level: 'blocked', reason: 'permission' }, banner: { type: 'permission', text: 'Pede permissão para npm run migrate', since: new Date().toISOString() } },
      command: 'npm run migrate',
      local: null,
      open: { target: 'terminal', command: COMMAND },
    });
    const { area, leave } = await mountDetail(blocked, stubWriter({}).write);
    try {
      const band = area.querySelector('.sd-band')!;
      assert.ok(band, 'the band is drawn');
      assert.equal(band.querySelectorAll('.open-action').length, 0, 'no open button in the band');
      assert.deepEqual(band.querySelectorAll('button').map(texto), ['Responder'], 'the band has the reply button of the issue 759 (A2 b), which opens no session');
      assert.equal(texto(area.querySelector('.sd-actions .open-action button')), 'Abrir no terminal');
      assert.equal(area.querySelectorAll('.open-action').length, 1, 'one action on the page');
    } finally {
      leave?.();
    }
  });

  test('none: no button in the header', async () => {
    const { area, leave } = await mountDetail(head({ open: { target: 'none', command: null } }), stubWriter({}).write);
    try {
      assert.equal(area.querySelectorAll('.open-action').length, 0);
      assert.ok(area.querySelector('.sd-refresh'));
    } finally {
      leave?.();
    }
  });
});

// ---------- Sessions (C71): the icon in the row's last cell ----------

describe('Sessions: the open icon in the row (C71)', () => {
  const row = (id: string, open: Record<string, unknown> | undefined) => ({
    id,
    title: `Sessão ${id}`,
    status: 'active',
    attention: null,
    lastActivity: new Date().toISOString(),
    running: true,
    durationMs: 12 * 60_000,
    agents: 1,
    costUsd: 1.84,
    cwd: '/tmp/demo',
    account: null,
    open,
  });
  const LIST = {
    items: [row(UUID, { target: 'desktop', command: null }), row('b91d04aa-0000-4000-8000-000000000001', { target: 'terminal', command: COMMAND }), row('c3f09b52-0000-4000-8000-000000000002', { target: 'terminal-live', command: COMMAND }), row('demo-1', { target: 'none', command: null })],
    page: 1,
    pages: 1,
    total: 4,
    perPage: 10,
    registered: 4,
    directories: [],
    counts: {},
  };

  test('monitor, terminal and square terminal by target; none leaves the cell empty; the click opens without navigating the row', async () => {
    // Sessões measures the window to fit its rows (issue 279): a ResizeObserver that never fires is enough here.
    Object.assign(globalThis, { location: { hash: '', pathname: '/ui/sessions', search: '' }, history: { replaceState() {} }, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
    // Sessões waits for its stylesheet before the first read (issue 279); the fake DOM never loads it, so the sheet is already there.
    if (!documentoFalso.querySelector('link[data-screen="sessions"]')) {
      const sheet = documentoFalso.createElement('link');
      sheet.setAttribute('data-screen', 'sessions');
      documentoFalso.head.append(sheet);
    }
    // @ts-expect-error: browser module, plain JavaScript
    const { mount } = await import('../../ui/screens/sessions.js');
    const area = documentoFalso.createElement('main');
    const navigated: string[] = [];
    const w = stubWriter({ ok: true, opened: 'terminal' });
    const leave = await mount(area, { params: {}, read: async () => LIST, write: w.write, navigate: (r: string) => void navigated.push(r), onChange() {}, onRestart() {}, title() {} });
    try {
      const cells = area.querySelectorAll('td.sessions-open');
      assert.equal(cells.length, 4, 'every row keeps the cell');
      assert.deepEqual(
        cells.map((c) => c.querySelector('button')?.getAttribute('aria-label') ?? null),
        ['Abrir no Claude Desktop', 'Abrir no terminal', 'Ir para o terminal', null],
      );
      assert.deepEqual(
        cells.slice(0, 3).map((c) => c.querySelector('button')!.getAttribute('data-open-target')),
        ['desktop', 'terminal', 'terminal-live'],
      );
      cells[1]!.querySelector('button')!.click();
      assert.deepEqual(navigated, [], 'the row does not navigate');
      assert.deepEqual(w.calls.map((c) => c.route), ['/api/sessions/b91d04aa-0000-4000-8000-000000000001/open']);
      w.release();
      await settle();
      assert.equal(texto(cells[1]!.querySelector('.open-status')), 'Aberta no terminal');
      // The rest of the row still opens the Detail.
      cells[0]!.parentNode!.querySelector('td.st')!.click();
      assert.deepEqual(navigated, [`/ui/sessions/${UUID}`]);
    } finally {
      leave?.();
    }
  });
});

// ---------- Dashboard (C71): the icon beside "Abrir ›" in the "precisam de você" inbox ----------

describe('Dashboard: the open icon in the inbox (C71)', () => {
  test('the icon sits beside "Abrir ›", outside any link; its click opens without following the card link; a remote card has it off', async () => {
    // @ts-expect-error: browser module, plain JavaScript
    const dashboard = await import('../../ui/screens/dashboard.js');
    const numbers = { sessions: { total: 2, active: 0, waiting: 2, withError: 0 }, agents: { active: 0, sessions: 0 }, subagents: { active: 0, sessions: 0 }, events: { today: 0, lastHour: 0, total: 0 }, cost: { usd: 0, days: 30, unpriced: [] } };
    const attention = {
      total: 2,
      items: [
        { session: UUID, title: 'Migração', project: 'motor-de-regras', level: 'needs', reason: 'permission', shortReason: 'Pede permissão', longReason: 'pede permissão', minutes: 2, machine: null, open: { target: 'terminal-live', command: COMMAND } },
        { session: 'r1', title: 'Remota', project: 'painel', level: 'needs', reason: 'question', shortReason: 'Fez uma pergunta', longReason: 'x', minutes: 3, machine: { id: 'ws', label: 'ws-exemplo' }, open: { target: 'remote', command: null } },
      ],
    };
    const area = documentoFalso.createElement('main');
    const signal = new AbortController();
    const w = stubWriter({ ok: true, opened: 'focused' });
    const cleanup = await dashboard.mount(area, {
      read: async (route: string) => (route.startsWith('/api/dashboard') ? { numbers, agents: [], activity: [] } : attention),
      write: w.write,
      signal: signal.signal,
      onChange: () => {},
      onRestart: () => {},
      counter: () => {},
      navigate: () => {},
    });
    try {
      const minis = area.querySelectorAll('.mini');
      assert.equal(minis.length, 2);
      const actions = minis[0]!.querySelector('.dash-mini-actions')!;
      assert.equal(texto(actions), 'Abrir ›');
      const button = actions.querySelector('button')!;
      assert.equal(button.getAttribute('aria-label'), 'Ir para o terminal');
      assert.equal(button.closest('a'), null, 'the button is not inside a link');
      assert.equal(actions.querySelector('a')!.getAttribute('href'), `/ui/sessions/${UUID}`, '"Abrir ›" still goes to the Detail');
      assert.equal(actions.querySelector('a')!.getAttribute('aria-label'), 'Abrir motor-de-regras', 'the link names its session');
      let reached = 0;
      minis[0]!.addEventListener('click', () => void reached++);
      const ev = clickEvent();
      button.dispatchEvent(ev);
      assert.equal(ev.defaultPrevented, true);
      assert.equal(reached, 0, 'the card does not see the click');
      assert.deepEqual(w.calls.map((c) => c.route), [`/api/sessions/${UUID}/open`]);
      w.release();
      await settle();
      assert.equal(texto(actions.querySelector('.open-status')), 'Terminal à frente');
      // Issue 243 (C49): the remote card opens the remote Detail; its icon is the "outra máquina" case, off.
      const remote = minis[1]!.querySelector('.dash-mini-actions')!;
      assert.equal(remote.querySelector('a')!.getAttribute('href'), '/ui/sessions/r1?machine=ws');
      const off = remote.querySelector('button')!;
      assert.equal(off.getAttribute('aria-disabled'), 'true');
      off.dispatchEvent(clickEvent());
      await settle();
      assert.equal(w.calls.length, 1, 'a remote session never POSTs to this core');
    } finally {
      signal.abort();
      cleanup?.();
    }
  });
});
