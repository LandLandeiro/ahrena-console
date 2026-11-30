// O Detalhe da sessão (#29 e #30): o topo do A5 e as abas Agentes (C4), Conversa (C5) e Linha do
// tempo (C6), sobre `GET /api/sessions/<id>…` (src/api/session-detail.ts). Workflow e Decisões não entram
// nesta versão.
//
// Tudo o que vem do núcleo, e o texto da conversa mais ainda, é conteúdo não confiável: entra por
// `textContent` (`el()`), nunca como HTML.

import { el, icon } from '../dom.js';
import { agentAvatar, personAvatar } from '../agent-icon.js';
import { loading, error, errorBand, empty } from '../states.js';
import { subagentNodeName } from './workflow-format.js';
import { agentDepths, agentRouteId, agentViewHref } from './agent-view-format.js';
import { openAction } from '../open-action.js';
import { seedOf } from '../session-seed.js';
import { create as workflowTab } from './session-detail-workflow.js';
import { create as decisionsTab } from './session-detail-decisions.js';
import { createComposeBox } from './session-message.js';
import { messageBody } from './chat-text.js';
import { downNotice, downText, isMachineUnreachable, LOCAL, LOCAL_LABEL, machineFromQuery, normalizeMachines, readAgeText, REMOTE_REREAD_MS, routeWithMachine, touchesRemotes, withQuery } from '../machine-filter.js';
import { attentionOf, isBlocked, isIdle, isYourTurn, reasonLabel, attentionDot } from '../attention.js';
import { inProject, kindLabel, needsOrIdleLabel, stateLabel, stateLabels } from '../state-labels.js';
import { stateIcon, stateOfSession, stateTag } from '../state-icon.js';

// ---------- Formatos ----------

const NUM = new Intl.NumberFormat('pt-BR');
const DEC = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const USD = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HOUR = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

const num = (n) => NUM.format(n);
const usd = (v) => (v === null || v === undefined ? 'sem preço' : `~US$ ${USD.format(v)}`);

/** 6.000.000 → "6,0 M"; 230.000 → "230 k"; 4.100 → "4,1 k". */
function tokens(n) {
  if (n >= 1e6) return `${DEC.format(n / 1e6)} M`;
  if (n >= 1e4) return `${num(Math.round(n / 1e3))} k`;
  if (n >= 1e3) return `${DEC.format(n / 1e3)} k`;
  return num(n);
}

/** "claude-opus-5-5" → "Opus 5.5". */
export function modelName(id) {
  if (!id) return null;
  const m = /claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2})(?!\d))?/i.exec(id);
  if (!m) return id;
  return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}`;
}

/** 40 s, 12 min, 1 h 05 min. */
function duration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** "agora", "2 min", "3 h", "2 d". */
function ago(iso, now = Date.now()) {
  const m = Math.round((now - Date.parse(iso)) / 60_000);
  if (m < 1) return 'agora';
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} d`;
}

/** "hoje, 22:41", "ontem, 09:10" ou "18/10, 09:10". */
function when(iso, now = new Date()) {
  const d = new Date(iso);
  const day = (x) => x.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const prefix = day(d) === day(now) ? 'hoje' : day(d) === day(yesterday) ? 'ontem' : DAY.format(d);
  return `${prefix}, ${HOUR.format(d)}`;
}

/* ADR-0028: a session, agent or event is drawn by the state tag (icon and words); the words are in state-labels.js and
   the maps read the mode when they are read. */
/** The timeline's status filter: the core's `waiting` takes both the blocked and the idle events. */
const STATUS_FILTER = stateLabels({ active: 'active', working: 'active', error: 'error', completed: 'completed', abandoned: 'abandoned', waiting: needsOrIdleLabel });

/** #759: The tag of a state: the attention when there is one; a waiting one without it is active; the rest by status. */
function statusPill(status, attention = null, { fraction = 0 } = {}) {
  const { kind, label } = stateOfSession({ attention, status });
  return stateTag({ kind, label, fraction });
}

/**
 * The quiet line (issue 245): no band, only what happened and since when. "Sua vez" (ADR-0028) is blocked, so
 * its line starts with the state and does not say "Ociosa" nor that nothing blocks the session.
 */
export function idleNote(attention, since, now = Date.now()) {
  const when = since ? ago(since, now).replace('agora', 'menos de 1 min') : null;
  const what = {
    turn_ended: when ? `o turno terminou há ${when} e a vez é sua` : 'o turno terminou e a vez é sua',
    interrupted: when ? `interrompida há ${when}, no meio do turno` : 'interrompida no meio do turno',
    first_prompt: when ? `aberta no prompt há ${when}, sem o primeiro pedido` : 'aberta no prompt, sem o primeiro pedido',
  }[attentionOf(attention)?.reason ?? ''];
  if (isYourTurn(attention)) return `${reasonLabel(attention)} · ${what}.`;
  return `${stateLabel('idle')} · ${what ?? 'a vez é sua'}. Nada trava a sessão.`;
}

/** Texto com `código` entre crases: cada pedaço vira nó de texto ou `<code>`, nunca HTML. */
function withCode(text) {
  const parts = String(text ?? '').split(/`([^`\n]+)`/);
  return parts.map((p, i) => (i % 2 ? el('code', { class: 'sd-code' }, p) : p));
}

const TOOL_ICON = { Bash: 'terminal', Edit: 'edit', Write: 'edit', MultiEdit: 'edit', Read: 'file', Agent: 'robot', Task: 'robot', Grep: 'search', Glob: 'search', TaskUpdate: 'tasks', TaskCreate: 'tasks', TodoWrite: 'tasks' };

function copyButton(text, label) {
  const b = el('button', { type: 'button', class: 'sd-copy', title: `Copiar ${label}`, 'aria-label': `Copiar ${label}` }, icon('copy'));
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      b.classList.add('sd-copied');
      setTimeout(() => b.classList.remove('sd-copied'), 1200);
    } catch {}
  });
  return b;
}

function pill(iconName, ...children) {
  return el('span', { class: 'sd-pill mono' }, iconName ? icon(iconName) : null, ...children);
}

// ---------- A tela ----------

// O registro das abas, na ordem da barra. Uma aba nova é uma linha aqui e um módulo em
// `ui/screens/detalhe-<aba>.js` que exporta `criar(ctx, base, { cabeca, rotular })` e devolve
// `{ mostrar(corpo), esconder(), atualizar() }`:
// - `base` é `/api/sessions/<id>`; `cabeca()` é o topo já lido (`GET /api/sessions/<id>`);
// - `rotular(texto)` põe o "(…)" ao lado do nome da aba; `null` tira.
// A aba carrega o próprio CSS, se tiver.
const TABS_LIST = [
  { id: 'conversation', rotulo: 'Conversa', create: conversationTab },
  { id: 'agents', rotulo: 'Agentes', create: agentsTab },
  { id: 'timeline', rotulo: 'Linha do tempo', create: timelineTab },
  { id: 'workflow', rotulo: 'Workflow', create: workflowTab },
  { id: 'decisions', rotulo: 'Decisões', create: decisionsTab },
];

// #754, ADR-0028: Projeto hides the tabs that read as the record of a process: Linha do tempo and Workflow.
const PROJECT_HIDDEN_TABS = new Set(['timeline', 'workflow']);
/** #754: The tabs of the current mode, in the order of the bar. */
const tabsNow = () => TABS_LIST.filter((a) => !(inProject() && PROJECT_HIDDEN_TABS.has(a.id)));

let cssLoaded = false;
function loadCss() {
  if (cssLoaded || document.querySelector('link[data-screen="session-detail"]')) return;
  cssLoaded = true;
  document.head.append(el('link', { rel: 'stylesheet', href: '/ui/screens/session-detail.css', 'data-screen': 'session-detail' }));
}

/** Why a remote session's Detail writes nothing here (issue 243): every write of the Detail is local. */
export const REMOTE_READ_ONLY = 'Esta sessão roda em outra máquina: daqui o console só lê.';

/**
 * The Detail's read and write for a remote session (issue 243, C49): every route under `base` goes with
 * `?machine=<id>`; a write is refused before it leaves (this core would write about a local session).
 * `onRead()` is called after a good read, `onUnreachable(machine)` on the 503 `machine-unreachable`.
 * A 503 on a route that already answered becomes a quiet `AbortError` (the tab keeps what it shows);
 * on a route that never answered, an error with the notice's text.
 */
export function remoteDetailContext(ctx, base, machineId, { onRead = () => {}, onUnreachable = () => {} } = {}) {
  const answered = new Set();
  const pathOf = (route) => String(route).split('?')[0];
  const ours = (route) => typeof route === 'string' && (route === base || route.startsWith(`${base}/`) || route.startsWith(`${base}?`));
  return {
    ...ctx,
    async read(route, options) {
      if (!ours(route)) return ctx.read(route, options);
      try {
        const answer = await ctx.read(routeWithMachine(route, machineId), options);
        answered.add(pathOf(route));
        onRead();
        return answer;
      } catch (e) {
        if (!isMachineUnreachable(e)) throw e;
        const seen = normalizeMachines([{ ...e.body.machine, id: e.body.machine?.id ?? machineId }])[0] ?? { id: machineId, label: 'Máquina remota', lastReadAt: null };
        // #754: the answer of the session does not say that the person stopped the machine or that it is updating; the list the sidebar reads does.
        const m = { ...seen, held: ctx.heldMachines?.get?.().get(seen.id) ?? null };
        onUnreachable(m);
        if (answered.has(pathOf(route))) {
          const quiet = new Error('machine-unreachable');
          quiet.name = 'AbortError';
          throw quiet;
        }
        const t = m.held ? downText(m) : null;
        const told = new Error(t ? `${t.title} ${t.text}` : `${m.label} sem conexão. As sessões de lá voltam quando ela responder.`);
        Object.assign(told, { status: e.status, body: e.body });
        throw told;
      }
    },
    write: () => Promise.reject(Object.assign(new Error(REMOTE_READ_ONLY), { name: 'WriteError', status: 0 })),
  };
}

export async function mount(area, ctx) {
  loadCss();
  const id = ctx.params.id;
  const base = `/api/sessions/${encodeURIComponent(id)}`;
  // Issue 243 (C49): `?machine=<id>` opens a remote session, read through the tunnel.
  const machineChoice = machineFromQuery(location.search);
  const remoteId = machineChoice && machineChoice !== LOCAL && machineChoice !== 'all' ? machineChoice : null;
  let lastRead = null;
  let down = null;
  const noticeSlot = el('div', { class: 'sd-machine-notice' });
  noticeSlot.hidden = true;
  const sourceLine = el('div', { class: 'sd-source' });
  function drawNotice() {
    noticeSlot.replaceChildren(...(down ? [downNotice(down)] : []));
    noticeSlot.hidden = !down;
  }
  function drawSource() {
    if (!remoteId) return;
    const label = headData?.machine?.label ?? down?.label ?? 'máquina remota';
    sourceLine.replaceChildren(icon('cable'), el('span', {}, `Lida do núcleo da ${label}, pelo túnel${lastRead ? ` · ${readAgeText(Date.now() - lastRead)}` : ''}`));
  }
  if (remoteId) {
    ctx = remoteDetailContext(ctx, base, remoteId, {
      onRead: () => {
        lastRead = Date.now();
        if (down) {
          down = null;
          drawNotice();
        }
        drawSource();
      },
      onUnreachable: (m) => {
        down = m;
        drawNotice();
        drawSource();
      },
    });
  }
  const top = el('div', { class: 'sd-top' });
  const tabs = el('nav', { class: 'sd-tabs', role: 'tablist', 'aria-label': 'Abas da sessão' });
  const body = el('div', { class: 'sd-body', role: 'tabpanel' });
  area.replaceChildren(loading({ label: 'Carregando a sessão', pending: true }));

  let headData = null;
  /* #759: The plan the Agentes read already gives (`/agents`, `tasks`): the header says "2 de 5" and the Conversa draws the plan beside it. */
  let plan = null;
  /* #759: `#responder` (A2 c): the Conversa with the reply field focused, where "Sua vez" and the card of the question lead. */
  const wantsReply = location.hash === '#responder';
  let tab = wantsReply ? 'conversation' : (location.hash.slice(1) && tabsNow().some((a) => a.id === location.hash.slice(1))) ? location.hash.slice(1) : null;
  const labels = {};
  const tabScreens = Object.fromEntries(
    TABS_LIST.map((a) => [a.id, a.create(ctx, base, { head: () => headData, plan: () => plan, setLabel: (t) => ((labels[a.id] = t ?? undefined), drawTabs()), remote: remoteId ? { id: remoteId } : null })]),
  );

  /** #759: What the card of the question and "Sua vez" do: the Conversa, with the reply field focused. */
  async function reply() {
    if (tab !== 'conversation') await switchTo('conversation');
    tabScreens.conversation.focusReply();
  }
  function drawHead() {
    if (!headData) return;
    const keepFocus = String(document.activeElement?.getAttribute?.('class') ?? '').includes('sd-ask-action');
    top.replaceChildren(...drawTop(headData, { refresh: refreshAll, write: ctx.write, source: remoteId ? sourceLine : null, plan, reply }));
    if (keepFocus) top.querySelector('.sd-ask-action')?.focus?.();
  }
  async function readPlan() {
    try {
      const a = await ctx.read(`${base}/agents`);
      const fresh = a?.tasks?.total ? a.tasks : null;
      if (JSON.stringify(fresh) === JSON.stringify(plan)) return;
      plan = fresh;
    } catch {
      // #759: the fraction and the plan are an extra: a read that fails leaves what was there
      return;
    }
    drawHead();
    tabScreens.conversation.drawAside?.();
  }

  function drawTabs() {
    tabs.replaceChildren(
      ...tabsNow().map((a) => {
        // Até a aba dizer o dela, Agentes e Linha do tempo usam as contagens do topo.
        const fallback = { agents: headData?.counts.agents, timeline: headData ? num(headData.counts.events) : null }[a.id];
        const label = labels[a.id] ?? fallback;
        const count = label === undefined || label === null ? '' : String(label);
        const b = el('button', { type: 'button', role: 'tab', class: `sd-tab${a.id === tab ? ' on' : ''}`, 'aria-selected': a.id === tab ? 'true' : 'false', 'data-tab': a.id }, a.rotulo, ...(count ? [' ', el('span', { class: 'sd-tab-count' }, count)] : []));
        b.addEventListener('click', () => switchTo(a.id));
        return b;
      }),
    );
  }

  function switchTo(fresh) {
    if (fresh === tab) return Promise.resolve();
    tabScreens[tab]?.hide();
    tab = fresh;
    history.replaceState(null, '', `${location.pathname}${location.search}#${tab}`);
    drawTabs();
    body.replaceChildren(loading({ label: 'Carregando', blocks: 2 }));
    return tabScreens[tab].show(body);
  }

  async function readHead() {
    try {
      headData = await ctx.read(base);
      ctx.title(headData.session.title);
      drawHead();
      drawSource();
      drawTabs();
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
      // C49: the remote does not answer and nothing was read yet: the notice is the state.
      if (!headData && remoteId && down) {
        area.replaceChildren(noticeSlot);
        return false;
      }
      if (!headData) {
        area.replaceChildren(
          e.status === 404
            ? empty({ title: 'Sessão não encontrada', text: `O núcleo não conhece a sessão ${id}.`, action: { label: 'Voltar para Sessões', icon: 'back', onClick: () => ctx.navigate('/ui/sessions') } })
            : error({ text: e.message, retry: () => first() }),
        );
      } else {
        top.querySelector('.error-band')?.remove();
        top.append(errorBand({ title: 'Não deu para atualizar.', text: e.message, action: { label: 'Tentar de novo', onClick: refreshAll } }));
      }
      return false;
    }
  }

  // #765: until the head answers, the header is what the list knew (title, state, reason) and the body says it is loading.
  function paintSeed() {
    const seed = headData ? null : seedOf(id);
    if (!seed) return area.replaceChildren(loading({ label: 'Carregando a sessão', pending: true }));
    top.replaceChildren(backLink(), el('div', { class: 'sd-head-row' }, el('div', { class: 'sd-meta' }, statusPill(seed.status, seed.attention))), el('h1', {}, seed.title));
    body.replaceChildren(loading({ label: 'Carregando', blocks: 2 }));
    area.replaceChildren(noticeSlot, top, body);
  }

  async function first() {
    // C49: while the remote is down and nothing was read, a retry keeps the notice on screen.
    if (!(remoteId && down)) paintSeed();
    if (!(await readHead())) return;
    tab ??= 'conversation';
    area.replaceChildren(noticeSlot, top, tabs, body);
    drawTabs();
    body.replaceChildren(loading({ label: 'Carregando', blocks: 2 }));
    void readPlan();
    /* #759: A5: the screen opens at the top; a session that needs you gives the focus to the button of its card. */
    if (isBlocked(headData.session.attention)) top.querySelector('.sd-ask-action')?.focus?.();
    await tabScreens[tab].show(body);
    if (wantsReply) {
      history.replaceState(null, '', `${location.pathname}${location.search}#conversation`);
      tabScreens.conversation.focusReply();
    }
  }

  async function refreshAll() {
    if (!headData) return first();
    await readHead();
    void readPlan();
    tabScreens[tab].refresh();
  }

  // Ao vivo: a mudança desta sessão relê o topo e a aba aberta, juntando as que chegam perto.
  let wait = null;
  ctx.onChange((changes) => {
    if (!changes.some((m) => m.sessionId === id)) return;
    clearTimeout(wait);
    wait = setTimeout(refreshAll, 400);
  });
  ctx.onRestart(refreshAll);

  // A remote session changes nothing on this core's `/api/changes`: re-read now and then, and soon after
  // a machine goes down or comes back; the age of the read ticks every second.
  let background = null;
  let ticker = null;
  if (remoteId) {
    background = setInterval(() => refreshAll(), REMOTE_REREAD_MS);
    ticker = setInterval(drawSource, 1000);
    ctx.onChange((changes) => {
      if (!touchesRemotes(changes)) return;
      clearTimeout(wait);
      wait = setTimeout(refreshAll, 1000);
    });
  }
  const stop = () => {
    clearTimeout(wait);
    clearInterval(background);
    clearInterval(ticker);
  };
  ctx.signal?.addEventListener?.('abort', stop);

  await first();
  return stop;
}

// ---------- Topo (A5) ----------

function backLink() {
  return el('a', { class: 'sd-back', href: '/ui/sessions', title: 'Voltar para Sessões', 'aria-label': 'Voltar para Sessões' }, icon('back'), el('span', {}, 'Sessões'));
}

/** #759: "às 15:31" today, "em 18/10, 09:10" another day. */
function startedAt(iso, now = new Date()) {
  const d = new Date(iso);
  return d.toDateString() === now.toDateString() ? `às ${HOUR.format(d)}` : `em ${DAY.format(d)}, ${HOUR.format(d)}`;
}

/**
 * #759: The header in two lines (M10): the meta line (the state tag with the plan fraction when the screen reads one, the
 * machine, the start and the link of the configuration) with the actions beside it, and the title under it. Under 640 px
 * the row stacks, so the state never runs under the button.
 */
function drawTop(c, { refresh, write, source = null, plan = null, reply }) {
  const s = c.session;
  const now = Date.now();
  const end = s.status === 'active' || s.status === 'waiting' ? now : Date.parse(c.endedAt ?? s.since);
  const { kind } = stateOfSession({ attention: s.attention, status: s.status });
  const fraction = kind === 'working' && plan?.total ? plan.done / plan.total : 0;
  const machineLabel = c.machine?.label ?? LOCAL_LABEL;
  const config = el('a', { class: 'sd-config', href: `/ui/agent-config?tab=settings&provider=${s.identity?.provider === 'codex' ? 'codex' : 'claude'}&session=${encodeURIComponent(s.id)}${source ? '&machine=remote' : ''}` }, 'Configuração em vigor');
  const meta = el(
    'div',
    { class: 'sd-meta' },
    statusPill(s.status, s.attention, { fraction }),
    kind === 'working' && plan?.total ? el('span', { class: 'sd-plan-count' }, `${num(plan.done)} de ${num(plan.total)}`) : null,
    // #754: Projeto keeps the state and the plan; the machine, the start and "Configuração em vigor" are the record of a process.
    ...(inProject()
      ? []
      : [el('span', { class: 'sd-where' }, icon(c.machine?.label ? 'server' : 'laptop'), machineLabel), el('span', { class: 'sd-since' }, `começou ${startedAt(s.startedAt)}`), config]),
  );
  const actions = el(
    'div',
    { class: 'sd-actions' },
    // C70 (issue 285): the open action beside Atualizar, whether the session needs you or not.
    // A remote session (C49) gets the "outra máquina" case of C70: off, with where it runs.
    openAction({ id: s.id, open: c.open, machine: c.machine }, { size: 'full', className: 'sd-open', write, machine: c.machine?.label ?? null }),
    el('button', { type: 'button', class: 'sd-refresh', title: 'Atualizar', 'aria-label': 'Atualizar', onClick: refresh }, icon('refresh')),
  );
  const pills = el(
    'div',
    { class: 'sd-pills' },
    pill(null, s.id.slice(0, 12), copyButton(s.id, 'o id da sessão')),
    pill('clock', duration(end - Date.parse(s.startedAt))),
  );
  const folder = s.cwd ? el('div', { class: 'sd-folder mono' }, icon('folder'), el('span', {}, s.cwd), copyButton(s.cwd, 'a pasta')) : null;
  /* #759: The card only when the session is stuck (or stopped by an error); idle and "Sua vez" (ADR-0028) get one muted line. Both lead to the reply field. */
  const blocked = isBlocked(s.attention) || s.status === 'error';
  const notice = s.banner && blocked ? band(c, reply) : isIdle(s.attention) || isYourTurn(s.attention) ? idleLine(c, reply) : null;
  // #754: Projeto also drops the id and duration, the folder and the line of the tunnel.
  if (inProject()) return [backLink(), el('div', { class: 'sd-head-row' }, meta, actions), el('h1', {}, s.title), notice].filter(Boolean);
  return [backLink(), el('div', { class: 'sd-head-row' }, meta, actions), el('h1', {}, s.title), pills, folder, source, notice].filter(Boolean);
}

/** #759: The primary button of the card and of the idle line (A2 b and c): the dark one of the system, to the reply field. */
function replyButton(reply) {
  return el('button', { type: 'button', class: 'btn primary sd-ask-action', onClick: () => reply() }, 'Responder');
}

function idleLine(c, reply) {
  const dot = isYourTurn(c.session.attention) ? attentionDot('blocked', { low: true }) : attentionDot('idle');
  return el('section', { class: 'sd-idle', role: 'status' }, dot, el('p', {}, idleNote(c.session.attention, c.session.since)), replyButton(reply));
}

/** O texto da faixa com o comando que pede permissão em `<code>`, montado pelo DOM. */
function withCommand(text, command) {
  const i = command ? text.indexOf(command) : -1;
  if (i < 0) return withCode(text);
  return [text.slice(0, i), el('code', { class: 'sd-code' }, command), text.slice(i + command.length)];
}

// The class of each tool state and of the band is its API value (`sd-e-<state>`, `sd-t-<type>`).
/** The band title: "Precisa de você · Pede permissão." or "Com erro." */
export function bandTitle(session) {
  if (session.banner?.type === 'error' || session.attention?.reason === 'error') return `${stateLabel('error')}.`;
  const reason = reasonLabel(session.attention);
  return reason ? `${stateLabel('blocked')} · ${reason}.` : `${stateLabel('blocked')}.`;
}

/** #754: in Projeto the notice keeps its action, and the command waits behind "Ver o comando". */
function projectBand(c, reply) {
  const f = c.session.banner;
  const text = c.command ? f.text.replace(c.command, '').replace(/\s+/g, ' ').trim() : f.text;
  // #754: The command enters the DOM only when asked for, so it is not in the text of the notice before the click.
  const slot = el('span', {});
  const see = el('button', { type: 'button', class: 'sd-see', 'aria-expanded': 'false' }, 'Ver o comando');
  see.addEventListener('click', () => {
    const open = see.getAttribute('aria-expanded') !== 'true';
    see.setAttribute('aria-expanded', open ? 'true' : 'false');
    slot.replaceChildren(...(open ? [el('code', { class: 'sd-code' }, c.command)] : []));
  });
  return el(
    'section',
    { class: `sd-band sd-t-${f.type}`, role: f.type === 'error' ? 'alert' : 'status' },
    icon(f.type === 'error' ? 'error' : 'shield'),
    el('p', {}, el('b', {}, bandTitle(c.session)), ' ', ...withCode(text), `. Há ${ago(f.since).replace('agora', 'menos de 1 min')}.`, ' ', ...(c.command ? [see, ' ', slot] : [])),
    replyButton(reply),
  );
}

function band(c, reply) {
  const f = c.session.banner;
  if (inProject()) return projectBand(c, reply);
  return el(
    'section',
    { class: `sd-band sd-t-${f.type}`, role: f.type === 'error' ? 'alert' : 'status' },
    icon(f.type === 'error' ? 'error' : 'shield'),
    el('p', {}, el('b', {}, bandTitle(c.session)), ' ', ...withCommand(f.text, c.command), `. Há ${ago(f.since).replace('agora', 'menos de 1 min')}.`),
    replyButton(reply),
  );
}

// ---------- Aba Agentes (C4) ----------

function agentsTab(ctx, base, { head } = {}) {
  let target = null;
  // Back from an agent's view (issue 539): the entry carries the agent the person came from, and its row gets
  // the focus once, on the first draw; a later draw of the live tab never takes the focus again.
  let focusAgent = history.state?.focusAgent ?? null;
  async function draw() {
    try {
      const a = await ctx.read(`${base}/agents`);
      target?.replaceChildren(...agents(a, head?.()?.session?.attention ?? null, ctx.params.id));
      if (focusAgent && target) {
        [...target.querySelectorAll('.sd-node')].find((n) => n.getAttribute('data-agent') === focusAgent)?.focus();
        focusAgent = null;
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      target?.replaceChildren(error({ title: 'Não deu para ler os agentes', text: e.message, retry: draw }));
    }
  }
  return {
    show(node) {
      target = node;
      return draw();
    },
    hide: () => (target = null),
    refresh: () => draw(),
  };
}

function number(iconName, label, value, detail) {
  return el('div', { class: 'card sd-number' }, el('div', { class: 'eyebrow' }, icon(iconName), label), el('div', { class: 'sd-value' }, el('b', { class: 'mono' }, value), detail ? el('small', {}, detail) : null));
}

function agents(a, sessionAttention = null, sessionId = null) {
  const t0 = a.tasks;
  if (inProject()) {
    // #754: Projeto keeps the plan and the agents; the numbers, the tools and the flow of tokens are the process.
    const depths = agentDepths(a.agents);
    return [
      el('section', { class: 'card sd-block' }, el('header', {}, el('div', { class: 'eyebrow' }, icon('tasks'), 'Progresso das tarefas')), t0 && t0.total ? progress(t0) : el('p', { class: 'sd-none' }, 'Sem plano nesta conversa.')),
      el('section', { class: 'sd-tree' }, el('div', { class: 'eyebrow' }, icon('robot'), `Agentes · ${a.agents.length}`), ...a.agents.map((g) => node(g, sessionAttention, sessionId, depths[g.id] ?? 0))),
    ];
  }
  const n = a.numbers;
  const numbers = el(
    'div',
    { class: 'sd-numbers' },
    number('bolt', 'Eventos', num(n.events), `${num(n.perMinute)}/min`),
    number('key', 'Ferramentas', num(n.tools), `${num(n.uniqueTools)} únicas`),
    number('subagent', 'Subagentes', num(n.subagents), '+1 principal'),
    number('layers', 'Compactações', num(n.compactions)),
    number('alert', 'Erros', num(n.errors)),
    number('timer', 'Duração', `${num(n.durationMin)} min`, n.running ? 'rodando' : null),
  );

  const largest = Math.max(1, ...a.tools.map((f) => f.n));
  const tools = el(
    'section',
    { class: 'card sd-block' },
    el('header', {}, el('div', { class: 'eyebrow' }, icon('key'), 'Ferramentas mais usadas'), el('small', {}, `${num(n.uniqueTools)} no total`)),
    a.tools.length
      ? el(
          'ul',
          { class: 'sd-bars' },
          ...a.tools.map((f) => {
            const bar = el('span', { class: 'sd-full' });
            bar.style.setProperty('--w', `${(f.n / largest) * 100}%`);
            return el('li', {}, el('span', { class: 'sd-ico' }, icon(TOOL_ICON[f.name] ?? 'key')), el('span', { class: 'mono sd-name' }, f.name), el('span', { class: 'sd-rail' }, bar), el('span', { class: 'mono sd-n' }, num(f.n)));
          }),
        )
      : el('p', { class: 'sd-none' }, 'Nenhuma ferramenta ainda.'),
  );

  const t = a.tasks;
  const tasks = el(
    'section',
    { class: 'card sd-block' },
    el('header', {}, el('div', { class: 'eyebrow' }, icon('tasks'), 'Progresso das tarefas')),
    t && t.total ? progress(t) : el('p', { class: 'sd-none' }, 'Sem plano nesta sessão.'),
  );

  const k = a.tokens;
  const flow = el(
    'section',
    { class: 'card sd-block' },
    el('header', {}, el('div', { class: 'eyebrow' }, icon('coins'), 'Fluxo de tokens'), k ? el('small', {}, `${tokens(k.total)} no total`) : null),
    k && k.total ? tokenFlow(k) : el('p', { class: 'sd-none' }, 'Nenhum uso medido ainda.'),
  );

  const tree = el(
    'section',
    { class: 'sd-tree' },
    el('div', { class: 'eyebrow' }, icon('robot'), `Agentes · ${a.agents.length}`),
    ...(() => {
      const depths = agentDepths(a.agents);
      return a.agents.map((g) => node(g, sessionAttention, sessionId, depths[g.id] ?? 0));
    })(),
  );

  return [numbers, el('div', { class: 'sd-two' }, tools, tasks), flow, tree];
}

function progress(t) {
  const pct = Math.round((t.done / t.total) * 100);
  const r = 26;
  const back = 2 * Math.PI * r;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('class', 'sd-ring');
  svg.setAttribute('aria-hidden', 'true');
  for (const [cls, dash] of [['sd-bg', `${back} ${back}`], ['sd-front', `${(back * pct) / 100} ${back}`]]) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k, v] of Object.entries({ cx: 32, cy: 32, r, class: cls, 'stroke-dasharray': dash, transform: 'rotate(-90 32 32)' })) c.setAttribute(k, String(v));
    svg.append(c);
  }
  const inProgress = t.steps.filter((p) => p.state === 'in_progress').length;
  const pending = t.steps.filter((p) => p.state === 'pending').length;
  const show = 4;
  const steps = t.steps.slice(0, show);
  const rest = t.steps.length - steps.length;
  return el(
    'div',
    { class: 'sd-tasks' },
    el('div', { class: 'sd-ring-box' }, svg, el('b', { class: 'sd-pct' }, `${pct}%`), el('div', {}, el('b', {}, `${t.done} / ${t.total} concluídas`), t.current ? el('div', { class: 'sd-current' }, `Atual: ${t.current}`) : null)),
    el(
      'div',
      { class: 'sd-legend' },
      el('span', { class: 'sd-l-ok' }, 'Concluídas ', el('b', {}, num(t.done))),
      el('span', { class: 'sd-l-progress' }, 'Em andamento ', el('b', {}, num(inProgress))),
      el('span', { class: 'sd-l-pending' }, 'Pendentes ', el('b', {}, num(pending))),
    ),
    planSteps(steps, rest),
  );
}

/** The kind of the icon of a plan step: done, working, next (the state icon, ADR-0028); the word follows for a reader of the screen. */
const STEP_KIND = { completed: 'completed', in_progress: 'working', pending: 'queued' };

/** #759: The steps of a plan, each with its state icon and its state in words, never by colour alone; `rest` is what a cut left out. */
function planSteps(steps, rest = 0) {
  return el(
    'ul',
    { class: 'sd-steps' },
    ...steps.map((p, i) => {
      const kind = STEP_KIND[p.state] ?? 'queued';
      return el(
        'li',
        { class: `sd-p-${p.state}`, 'aria-current': p.state === 'in_progress' ? 'step' : null },
        stateIcon(kind, { fraction: 0.5 }),
        el('span', { class: 'cc-sr-only' }, `${kindLabel(kind)}: `),
        p.state === 'in_progress' ? (p.activeText ?? p.text) : p.text,
        i === steps.length - 1 && rest > 0 ? el('span', { class: 'sd-more' }, ` · +${rest}`) : null,
      );
    }),
  );
}

/** #759: The plan beside the conversation: every step with its icon, and the count in the title. */
function planCard(t) {
  return el('section', { class: 'card sd-plan' }, el('header', {}, el('b', {}, 'Plano'), el('span', { class: 'sd-plan-count' }, `${num(t.done)} de ${num(t.total)}`)), planSteps(t.steps));
}

/** #759: The numbers of use beside the conversation, only the ones the screen reads: what was spent, the model and the branch. */
function usageCard(c) {
  // #754: Essencial draws no card of use: what was spent is in Uso e custo, and the model and the branch are the process.
  if (inProject()) return null;
  const rows = [
    c.cost ? ['Gasto até agora', usd(c.cost.usd), false] : null,
    c.session.model ? ['Modelo', modelName(c.session.model), false] : null,
    c.branch ? ['Branch', c.branch, true] : null,
  ].filter(Boolean);
  if (!rows.length) return null;
  return el('dl', { class: 'card sd-usage' }, ...rows.map(([name, value, code]) => el('div', { class: 'sd-kv' }, el('dt', {}, name), el('dd', { class: code ? 'mono' : '' }, value))));
}

function tokenFlow(k) {
  const parts = [
    ['read', 'Cache lido', k.cacheRead],
    ['written', 'Cache gravado', k.cacheWrite],
    ['input', 'Entrada', k.input],
    ['output', 'Saída', k.output],
  ];
  const bar = el('div', { class: 'sd-flow', role: 'img', 'aria-label': parts.map(([, r, v]) => `${r} ${tokens(v)}`).join(', ') });
  for (const [cls, , v] of parts) {
    if (!v) continue;
    const p = el('span', { class: `sd-f-${cls}` });
    p.style.setProperty('--w', `${(v / k.total) * 100}%`);
    bar.append(p);
  }
  return el('div', {}, bar, el('div', { class: 'sd-legend' }, ...parts.map(([cls, r, v]) => el('span', { class: `sd-f-${cls}` }, `${r} `, el('b', { class: 'mono' }, tokens(v))))));
}

/**
 * An agent node; the main one carries the session's attention (issue 245), a subagent none. A subagent row is
 * a real link to its view (issue 521): keyboard reachable, named by where it goes; the main agent's is not a
 * link, its conversation is the Conversa tab. The rows indent by `parent` (`data-depth`).
 */
function node(g, sessionAttention = null, sessionId = null, depth = g.type === 'main' ? 0 : 1) {
  const end = g.end ? Date.parse(g.end) : Date.now();
  // A subagent is named by its `agentType` and described by its `description` (issue 540, the list of issue 529).
  // A list that predates them gives `name` and `task`, which is what the row showed before (issue 540).
  const { short, full } = g.type === 'main' ? { short: g.name, full: null } : subagentNodeName(g.agentType ?? g.description ?? g.name);
  const sub =
    g.type === 'main'
      ? [inProject() ? null : modelName(g.model), inProject() ? null : g.turns !== null ? `${num(g.turns)} turno${g.turns === 1 ? '' : 's'}` : null]
      : [full, g.agentType ? (g.description ?? g.task) : g.task, duration(end - Date.parse(g.start))];
  const isSub = g.type === 'subagent';
  const routeId = sessionId ? agentRouteId(sessionId, g.id) : g.id;
  const attributes = {
    class: `card sd-node${isSub ? ' sd-sub' : ''}${isSub && sessionId ? ' sd-agent-link' : ''}`,
    'data-agent': g.type === 'main' ? 'main' : routeId,
    'data-depth': String(depth),
    ...(isSub && sessionId ? { href: agentViewHref(sessionId, routeId), 'aria-label': `Abrir a vista de ${short}` } : {}),
  };
  const row = el(
    isSub && sessionId ? 'a' : 'div',
    attributes,
    el('span', { class: 'sd-ico' }, icon(g.type === 'main' ? 'robot' : 'subagent')),
    el('div', { class: 'sd-text' }, el('b', { title: g.name }, short), el('small', { title: sub.filter(Boolean).join(' · ') }, sub.filter(Boolean).join(' · '))),
    el('span', { class: 'mono sd-cost' }, g.costUsd === null || inProject() ? '' : usd(g.costUsd)),
    statusPill(g.status, g.type === 'main' && (g.status === 'waiting' || g.status === 'error') ? sessionAttention : null),
    isSub && sessionId ? el('span', { class: 'sd-go', 'aria-hidden': 'true' }, icon('chevron-right')) : null,
  );
  row.style.setProperty('--sd-depth', String(depth));
  // Leaving for the view marks this entry, so the browser's Back button finds the row too (issue 539).
  if (isSub && sessionId) row.addEventListener('click', () => history.replaceState({ ...history.state, focusAgent: routeId }, ''));
  return row;
}

// ---------- Aba Conversa (C5) ----------

const TOOL_STATE = {
  ok: { rotulo: 'OK', icone: 'ok' },
  error: { rotulo: 'Erro', icone: 'error' },
  // #754: the permission label comes from state-labels.js, so both modes read the same.
  permission: { get rotulo() { return stateLabel('permission'); }, icone: 'hourglass' },
  running: { rotulo: 'Rodando', icone: 'clock' },
};

/** "mcp__ccd_turn__update_plan" → "update_plan"; the full name stays in the tooltip. */
const shortTool = (name) => String(name ?? '').replace(/^mcp__.+__/, '');

function conversationTab(ctx, base, { head, plan = () => null, remote = null } = {}) {
  let target = null;
  // `?agent=<id>` (the Workflow tab's steps, issue 332) opens the conversation of that subagent.
  let agent = new URLSearchParams(location.search).get('agent');
  // #61: the compose box at the foot of the tab. It is made once and survives every re-draw of the
  // list, so the text being typed and the message in flight stay.
  let compose = null;
  const composeBox = () =>
    (compose ??= createComposeBox(ctx, ctx.params.id, {
      // Issue 243: a remote session's process runs over there; the box stays off, with the reason.
      remote: Boolean(remote),
      head: () => head?.() ?? null,
      // C53: a session with no live process offers the header's open action (issue 285) in the box too.
      openControl: () => { const h = head?.(); return h?.open ? openAction({ id: ctx.params.id, open: h.open }, { size: 'full', className: 'sm-open', write: ctx.write }) : null; },
      onDelivered: () => draw(),
      onShowConversation: () => draw().then(() => list.lastElementChild?.scrollIntoView?.({ block: 'end' })),
    }));
  const opened = new Set();
  const closed = new Set();
  const openedRuns = new Set();
  const list = el('div', { class: 'card sd-messages' });
  const selector = el('select', { class: 'sd-select', 'aria-label': 'Agente' });
  const count = el('span', { class: 'sd-pill mono' });
  selector.addEventListener('change', () => {
    agent = selector.value;
    draw();
  });
  const bar = el('div', { class: 'sd-bar' }, selector, count, el('button', { type: 'button', class: 'btn outline', onClick: () => draw() }, icon('refresh'), 'Atualizar'));
  // A re-draw replaces only this wrapper: the compose box is placed once per show and never moved, so a
  // live change does not take the focus, the caret or an IME composition away from the person typing.
  const content = el('div', { class: 'sd-conversation' });
  /* #759: The plan and the numbers of use beside the conversation (the wireframe); empty, the column is not there. */
  const aside = el('aside', { class: 'sd-aside', 'aria-label': 'Plano e uso' });
  const layout = el('div', { class: 'sd-conv' }, el('div', { class: 'sd-conv-main' }), aside);
  function drawAside() {
    const h = head?.() ?? null;
    const t = plan?.() ?? null;
    aside.replaceChildren(...[t?.total ? planCard(t) : null, h ? usageCard(h) : null].filter(Boolean));
    aside.hidden = aside.childNodes.length === 0;
  }

  // issue 414 (L5): the conversation is a growing model keyed by `message.id`. A live update reads only the
  // delta (`?after=<cursor>`) and upserts by id — a new id appends at the end, a seen id replaces its node
  // in place (so a tool line going running→ok/erro swaps only that one node and keeps the open blocks
  // open). Stuck to the bottom, the list follows the new blocks; scrolled up on purpose it holds the read
  // position and shows the "N novas mensagens" pill, which lands at the bottom and sticks again on click.
  let messages = [];
  let cursor = null;
  let stuck = true;
  let pending = 0;
  const newPill = el('button', { type: 'button', class: 'sd-newpill', hidden: true });
  newPill.addEventListener('click', () => landAtBottom());

  /* #759: A5: only the list of the conversation sticks to its end. It scrolls by itself (`.sd-messages`), so the page keeps the
     header and the card of the question at the top. */
  const scroller = () => list;
  function atBottom() {
    const s = scroller();
    if (!s) return true;
    return s.scrollHeight - s.scrollTop - s.clientHeight <= 48;
  }
  function landAtBottom() {
    const s = scroller();
    if (s) s.scrollTop = s.scrollHeight;
    stuck = true;
    pending = 0;
    drawPill();
  }
  function drawPill() {
    newPill.hidden = pending <= 0;
    if (pending > 0) newPill.replaceChildren(icon('arrow-down'), `${num(pending)} ${pending === 1 ? 'nova mensagem' : 'novas mensagens'}`);
  }
  function onScroll() {
    if (atBottom()) {
      stuck = true;
      if (pending) {
        pending = 0;
        drawPill();
      }
    } else {
      stuck = false;
    }
  }
  let listening = null;
  function listen() {
    const s = scroller();
    if (s === listening) return;
    stopListening();
    s?.addEventListener('scroll', onScroll);
    listening = s;
  }
  function stopListening() {
    listening?.removeEventListener('scroll', onScroll);
    listening = null;
  }
  ctx.signal?.addEventListener?.('abort', stopListening);

  // A message's signature changes whenever anything that affects its node does: text, model, tokens, or any
  // of its tools' state, summary or payload size. A changed signature is what tells the diff to swap a node.
  const toolSig = (f) => `${f.id}|${f.name}|${f.state}|${f.summary ?? ''}|${String(f.input ?? '').length}|${String(f.result ?? '').length}`;
  const msgSig = (m) => `${m.id}|${m.role}|${m.text ?? ''}|${m.model ?? ''}|${m.tokens ? `${m.tokens.input}/${m.tokens.output}` : ''}|${m.tools.map(toolSig).join(';')}`;
  const sigOf = (msgs) => msgs.map(msgSig).join('#');

  const emptyNote = () => el('p', { class: 'sd-none' }, 'Nenhuma mensagem deste agente ainda.');

  function render(entries) {
    list.replaceChildren(...(entries.length ? entries.map((e) => e.node) : [emptyNote()]));
  }

  // Keyed, in-place diff: an unchanged node is left alone, a changed node is swapped for its new build, a
  // new id is inserted, trailing nodes are trimmed. No `replaceChildren` of the whole list, so the siblings,
  // the scroll and the blocks the person opened stay put. Messages only append or change in place (upsert by
  // id), so the walk never has to reorder.
  function reconcile(entries) {
    for (const c of [...list.childNodes]) if (c.getAttribute?.('data-mid') == null) c.remove();
    if (!entries.length) {
      list.replaceChildren(emptyNote());
      return;
    }
    let i = 0;
    for (const e of entries) {
      const cur = list.childNodes[i];
      const curKey = cur?.getAttribute?.('data-mid') ?? null;
      if (curKey === e.key) {
        if (cur.getAttribute('data-sig') !== e.sig) {
          list.insertBefore(e.node, cur);
          cur.remove();
        }
        i++;
      } else {
        if (cur) list.insertBefore(e.node, cur);
        else list.append(e.node);
        i++;
      }
    }
    while (list.childNodes[i]) list.childNodes[i].remove();
  }

  /* #765: the first paint is the last block of 30 messages; the older ones come in the next turns of the loop,
     each put above the ones on screen with the scroll held where the reader is. A turn that arrives (a live delta, a
     new full read) cancels what is left and builds the whole list. */
  const BLOCK = 30;
  let blocksToken = null;
  const cancelBlocks = () => (blocksToken = null);
  // #765: a tool-only assistant message folds into the reply that follows it, so a cut never falls inside such a run.
  const foldsForward = (m) => m.role !== 'you' && !m.text && !m.tools.some((f) => f.state === 'permission');
  function renderInBlocks(all) {
    cancelBlocks();
    let from = all.length - BLOCK;
    while (from > 0 && foldsForward(all[from - 1])) from--;
    if (from <= 0) return render(buildEntries(all));
    render(buildEntries(all.slice(from)));
    const token = (blocksToken = {});
    const step = () => {
      if (blocksToken !== token || ctx.signal?.aborted) return;
      let start = Math.max(0, from - BLOCK);
      while (start > 0 && foldsForward(all[start - 1])) start--;
      const older = buildEntries(all.slice(start, from));
      const s = scroller();
      const before = s?.scrollHeight ?? 0;
      const first = list.firstChild;
      for (const e of older) list.insertBefore(e.node, first);
      if (s && !stuck) s.scrollTop += s.scrollHeight - before;
      from = start;
      if (from > 0) setTimeout(step, 0);
      else blocksToken = null;
    };
    setTimeout(step, 0);
  }

  function applyFull(c) {
    messages = c.messages ?? [];
    cursor = c.cursor ?? null;
    agent = c.agent;
    selector.replaceChildren(...c.agents.map((a) => el('option', { value: a.id, selected: a.id === c.agent }, a.name)));
    count.replaceChildren(icon('conversation'), `${num(c.total)} mensage${c.total === 1 ? 'm' : 'ns'}`);
    renderInBlocks(messages);
    content.replaceChildren(bar, list, newPill);
    pending = 0;
    // Match the real scroll position: on the first draw the scroller is not attached yet (so this is
    // true and show() lands at the bottom), but a `reset` while the reader is scrolled up keeps it there
    // instead of yanking the view down on the next delta.
    stuck = atBottom();
    drawPill();
  }

  async function draw() {
    try {
      const c = await ctx.read(`${base}/conversation${agent ? `?agent=${encodeURIComponent(agent)}` : ''}`);
      applyFull(c);
    } catch (e) {
      if (e.name === 'AbortError') return;
      content.replaceChildren(error({ title: 'Não deu para ler a conversa', text: e.message, retry: draw }));
    }
  }

  // A live update: read only the delta since the cursor and upsert by id. Without a cursor (the core does
  // not yet speak the delta contract) it falls back to a full read, as before. A `reset` re-reads it all.
  async function live() {
    if (cursor == null) return draw();
    let c;
    try {
      c = await ctx.read(`${base}/conversation?after=${encodeURIComponent(cursor)}${agent ? `&agent=${encodeURIComponent(agent)}` : ''}`);
    } catch (e) {
      // A live blip keeps what is on screen; the next change or the background re-read tries again.
      return;
    }
    if (c.reset) return applyFull(c);
    cursor = c.cursor ?? cursor;
    if (typeof c.total === 'number') count.replaceChildren(icon('conversation'), `${num(c.total)} mensage${c.total === 1 ? 'm' : 'ns'}`);
    let fresh = 0;
    for (const m of c.messages ?? []) {
      const i = messages.findIndex((x) => x.id === m.id);
      if (i >= 0) messages[i] = m;
      else {
        messages.push(m);
        fresh++;
      }
    }
    if (!(c.messages?.length)) return;
    cancelBlocks();
    reconcile(buildEntries(messages));
    if (stuck) landAtBottom();
    else if (fresh > 0) {
      pending += fresh;
      drawPill();
    }
  }

  // The text leads; the tool calls are the how, folded into one "N ações" line. A run of assistant
  // messages that only call tools folds into a single line, so a long stretch of work reads as one
  // step. A call waiting for permission stays out and open: it asks for the person.
  // The tool-only messages before an assistant reply fold into that reply, above its text, the way a
  // chat shows "used N tools" inside the turn; a run with no reply after it gets its own assistant row.
  const asks = (f) => f.state === 'permission';
  // Builds the folded nodes, each tagged with its primary `message.id` (`data-mid`) and a content
  // signature (`data-sig`) so the live diff can tell a changed node from an unchanged one.
  function buildEntries(msgs) {
    const entries = [];
    let run = []; // source messages folded into the next reply (tool-only assistant turns)
    let runTools = [];
    let runAt = null;
    const push = (owner, before, source) => {
      const node = message(owner, before);
      const key = String(owner.id);
      const sig = sigOf(source);
      node.setAttribute('data-mid', key);
      node.setAttribute('data-sig', sig);
      entries.push({ key, sig, node });
    };
    for (const m of msgs) {
      if (m.role !== 'you' && !m.text && !m.tools.some(asks)) {
        run.push(m);
        runTools.push(...m.tools);
        runAt ??= m;
        continue;
      }
      if (m.role !== 'you') {
        push(m, runTools, [...run, m]);
      } else {
        if (run.length) push({ ...runAt, tools: [] }, runTools, [...run]);
        push(m, [], [m]);
      }
      run = [];
      runTools = [];
      runAt = null;
    }
    if (run.length) push({ ...runAt, tools: [] }, runTools, [...run]);
    return entries;
  }

  function message(m, before = []) {
    const you = m.role === 'you';
    const body = m.text ? messageBody(m.text) : { nodes: [], system: false };
    const done = [...before, ...m.tools.filter((f) => !asks(f))];
    // A message with only harness tags (a reminder, a task notice, a slash command) reads as a notice row.
    if (you && body.system) {
      return el('div', { class: 'sd-msg sd-system', title: HOUR.format(new Date(m.at)) }, el('span', { class: 'sd-avatar' }), el('div', { class: 'sd-content' }, ...body.nodes));
    }
    return el(
      'article',
      { class: `sd-msg ${you ? 'sd-you' : 'sd-assistant'}` },
      // #754: "Você" is written in the header, so the person icon is decoration; the assistant is Claude, whose name is not beside the logo.
      el('span', { class: `sd-avatar${you ? '' : ' sd-avatar-agent'}` }, you ? personAvatar({ named: true }) : agentAvatar('Claude')),
      el(
        'div',
        { class: 'sd-content' },
        el(
          'header',
          {},
          el('b', {}, you ? 'Você' : 'Assistente'),
          m.model && !inProject() ? el('span', { class: 'sd-pill mono' }, modelName(m.model)) : null,
          m.tokens && !inProject() ? el('span', { class: 'sd-pill mono', title: 'Tokens de entrada e de saída' }, `↓ ${tokens(m.tokens.input)} · ↑ ${tokens(m.tokens.output)}`) : null,
          el('time', { class: 'mono', datetime: m.at }, HOUR.format(new Date(m.at))),
        ),
        done.length ? activity(done) : null,
        ...body.nodes,
        ...m.tools.filter(asks).map(tool),
      ),
    );
  }

  function activity(tools) {
    // Keyed by its first call, so an open fold stays open across the live re-draws.
    const key = tools[0].id;
    const isOpen = openedRuns.has(key);
    const failed = tools.filter((f) => f.state === 'error').length;
    const names = [...new Set(tools.map((f) => shortTool(f.name)))];
    const body = el('div', { class: 'sd-activity-body', hidden: !isOpen }, ...tools.map(tool));
    const head = el(
      'button',
      { type: 'button', class: 'sd-activity-head', 'aria-expanded': isOpen ? 'true' : 'false' },
      icon(isOpen ? 'chevron-down' : 'chevron-right'),
      el('span', { class: 'sd-activity-count' }, `${num(tools.length)} aç${tools.length === 1 ? 'ão' : 'ões'}`),
      inProject() ? null : el('span', { class: 'sd-activity-names' }, names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : '')),
      failed ? el('span', { class: 'sd-e-error' }, icon('error'), `${num(failed)} com erro`) : null,
    );
    head.addEventListener('click', () => {
      const open = body.hidden;
      body.hidden = !open;
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      head.firstChild.replaceWith(icon(open ? 'chevron-down' : 'chevron-right'));
      if (open) openedRuns.add(key);
      else openedRuns.delete(key);
    });
    return el('div', { class: 'sd-activity' }, head, body);
  }

  function tool(f) {
    // A que pede permissão já vem aberta, como no C5; a pessoa pode fechar.
    const isOpen = opened.has(f.id) || (f.state === 'permission' && !closed.has(f.id) && !inProject());
    const st = TOOL_STATE[f.state];
    const detail = el(
      'div',
      { class: 'sd-tool-body', hidden: !isOpen },
      f.input ? el('div', {}, el('div', { class: 'eyebrow' }, 'Entrada'), el('pre', { class: 'mono sd-pre' }, f.input)) : null,
      f.result ? el('div', {}, el('div', { class: 'eyebrow' }, 'Resultado'), el('pre', { class: 'mono sd-pre' }, f.result)) : null,
      !f.input && !f.result ? el('p', { class: 'sd-none' }, 'Sem entrada nem resultado guardados.') : null,
    );
    const headData = el(
      'button',
      { type: 'button', class: 'sd-tool-head', 'aria-expanded': isOpen ? 'true' : 'false' },
      icon(isOpen ? 'chevron-down' : 'chevron-right'),
      ...(inProject() && f.state === 'permission'
        ? [el('b', { class: 'sd-name' }, 'Ver o comando')]
        : inProject()
          ? [el('span', { class: 'mono sd-summary' }, f.summary ?? '')]
          : [el('b', { class: 'mono sd-name', title: f.name }, shortTool(f.name)), el('span', { class: 'mono sd-summary' }, f.summary ?? '')]),
      st && !inProject() ? el('span', { class: `mono sd-situation sd-e-${f.state}` }, icon(st.icone), st.rotulo) : null,
    );
    headData.addEventListener('click', () => {
      const open = detail.hidden;
      detail.hidden = !open;
      headData.setAttribute('aria-expanded', open ? 'true' : 'false');
      headData.firstChild.replaceWith(icon(open ? 'chevron-down' : 'chevron-right'));
      (open ? opened : closed).add(f.id);
      (open ? closed : opened).delete(f.id);
    });
    if (inProject() && f.state === 'permission') {
      return el('div', { class: 'sd-tool sd-asks' }, el('p', { class: 'sd-asking' }, icon('shield'), el('b', {}, stateLabel('permission'))), headData, detail);
    }
    return el('div', { class: `sd-tool${f.state === 'permission' ? ' sd-asks' : ''}` }, headData, detail);
  }

  return {
    async show(node) {
      target = node;
      await draw();
      if (target !== node) return;
      layout.firstChild.replaceChildren(content, composeBox().node);
      drawAside();
      node.replaceChildren(layout);
      /* #759: A5: opening the tab leaves the page at the top and lands the list on its latest message; a live update does
         not scroll when the reader is up the list, so someone reading further up is not pulled down. */
      listen();
      landAtBottom();
      // "Mandar mensagem" from a list opens here with `?focus=message`: the box takes the focus once.
      if (new URLSearchParams(location.search).get('focus') === 'message') {
        history.replaceState(null, '', `${location.pathname}${withQuery(location.search, { focus: null })}${location.hash}`);
        composeBox().focus();
      }
    },
    hide: () => {
      target = null;
      stopListening();
    },
    refresh: () => (compose?.refresh(), drawAside(), live()),
    drawAside: () => (target ? drawAside() : undefined),
    /** #759: "Responder": the reply field takes the focus once it can (a box with no live process says why and offers the open action). */
    focusReply: () => composeBox().focus(),
  };
}

// ---------- Aba Linha do tempo (C6) ----------

const PER_PAGE = 50;

function timelineTab(ctx, base, { setLabel }) {
  let target = null;
  let last = null;
  let howMany = PER_PAGE;
  const expanded = new Set();
  const filters = { q: '', from: '', to: '', status: '', type: '', tool: '', agent: '' };

  const search = el('input', { type: 'search', class: 'sd-field', placeholder: 'Buscar no resumo, ferramenta, conteúdo…', 'aria-label': 'Buscar' });
  const from = el('input', { type: 'datetime-local', class: 'sd-field sd-date', 'aria-label': 'De' });
  const until = el('input', { type: 'datetime-local', class: 'sd-field sd-date', 'aria-label': 'Até' });
  const selects = {
    status: el('select', { class: 'sd-chip mono', 'aria-label': 'Status' }),
    type: el('select', { class: 'sd-chip mono', 'aria-label': 'Tipo de evento' }),
    tool: el('select', { class: 'sd-chip mono', 'aria-label': 'Ferramenta' }),
    agent: el('select', { class: 'sd-chip mono', 'aria-label': 'Agente' }),
  };
  let pause = null;
  search.addEventListener('input', () => {
    clearTimeout(pause);
    pause = setTimeout(() => ((filters.q = search.value.trim()), restart()), 250);
  });
  from.addEventListener('change', () => ((filters.from = from.value), restart()));
  until.addEventListener('change', () => ((filters.to = until.value), restart()));
  for (const [k, s] of Object.entries(selects)) s.addEventListener('change', () => ((filters[k] = s.value), restart()));

  const filtersPanel = el(
    'section',
    { class: 'card sd-filters' },
    el('div', { class: 'sd-filters-row' }, el('label', { class: 'sd-search' }, icon('filter'), search), el('label', { class: 'sd-date' }, icon('calendar'), el('span', {}, 'De'), from), el('label', { class: 'sd-date' }, icon('calendar'), el('span', {}, 'Até'), until)),
    el('div', { class: 'sd-filters-row' }, ...Object.values(selects)),
  );
  const list = el('div', { class: 'card sd-events' });
  const footer = el('div', { class: 'sd-footer' });

  function options(sel, label, items, current) {
    sel.replaceChildren(el('option', { value: '' }, label), ...items.map(([v, r]) => el('option', { value: v, selected: v === current }, r)));
    sel.classList.toggle('on', !!current);
  }

  function query() {
    const p = new URLSearchParams();
    for (const k of ['q', 'status', 'type', 'tool', 'agent']) if (filters[k]) p.set(k, filters[k]);
    // `datetime-local` é a hora do lugar; a API quer ISO em UTC.
    for (const k of ['from', 'to']) if (filters[k]) p.set(k, new Date(filters[k]).toISOString());
    p.set('limit', String(howMany));
    return `${base}/events?${p}`;
  }

  function restart() {
    howMany = PER_PAGE;
    draw();
  }

  async function draw() {
    try {
      const r = await ctx.read(query());
      last = r;
      setLabel(`${num(r.filtered)}/${num(r.total)}`);
      options(selects.status, 'Status', r.options.status.filter((s) => STATUS_FILTER[s]).map((s) => [s, STATUS_FILTER[s]]), filters.status);
      options(selects.type, 'Tipo de evento', r.options.types.map((t) => [t, t]), filters.type);
      options(selects.tool, 'Ferramenta', r.options.tools.map((t) => [t, t]), filters.tool);
      options(selects.agent, 'Agente', r.options.agents.map((a) => [a.id, a.name]), filters.agent);
      list.replaceChildren(...(r.items.length ? r.items.map(row) : [el('p', { class: 'sd-none' }, r.total ? 'Nenhum evento com esses filtros.' : 'Nenhum evento ainda.')]));
      footer.replaceChildren(
        ...[
          r.items.length ? el('small', {}, `Mostrando ${num(r.items.length)} de ${num(r.filtered)}`) : null,
          r.next ? el('button', { type: 'button', class: 'btn outline', onClick: () => ((howMany += PER_PAGE), draw()) }, 'Carregar mais') : null,
        ].filter(Boolean),
      );
      target?.replaceChildren(filtersPanel, list, footer);
    } catch (e) {
      if (e.name === 'AbortError') return;
      target?.replaceChildren(error({ title: 'Não deu para ler a linha do tempo', text: e.message, retry: draw }));
    }
  }

  function row(e) {
    const isOpen = expanded.has(e.id);
    const data = el('pre', { class: 'mono sd-pre sd-data', hidden: !isOpen }, e.data ?? 'Sem dados guardados.');
    const head = el(
      'button',
      { type: 'button', class: 'sd-event-head', 'aria-expanded': isOpen ? 'true' : 'false' },
      icon(isOpen ? 'chevron-down' : 'chevron-right'),
      el('time', { class: 'mono', datetime: e.at, title: new Date(e.at).toLocaleString('pt-BR') }, ago(e.at)),
      statusPill(e.status, e.attention),
      el('span', { class: 'mono sd-type' }, e.type),
      el('span', { class: 'sd-summary' }, e.summary ?? ''),
      e.tool ? el('span', { class: 'sd-chip mono' }, e.tool) : null,
    );
    head.addEventListener('click', () => {
      const open = data.hidden;
      data.hidden = !open;
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      head.firstChild.replaceWith(icon(open ? 'chevron-down' : 'chevron-right'));
      if (open) expanded.add(e.id);
      else expanded.delete(e.id);
    });
    return el('div', { class: 'sd-event' }, head, data);
  }

  return {
    show(node) {
      target = node;
      if (last) target.replaceChildren(filtersPanel, list, footer);
      return draw();
    },
    hide: () => (target = null),
    refresh: () => draw(),
  };
}
