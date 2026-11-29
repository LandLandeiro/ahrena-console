/* The attention vocabulary of every /ui screen (issue 245, #761): the old "waiting for you" split in two.

   - `blocked` ("Precisa de você"): the session is stuck until the person acts. Yellow, highlighted, always
     with the reason (permission, question, plan, decision). An `error` session is blocked too, but keeps
     its own red "Com erro" pill. "Sua vez" (`turn_ended`, #761) is blocked as well, with the lowest urgency:
     the turn ended and the session waits for the answer. Its pill and chip are light (outline, no fill),
     and still say it in text and icon, never by colour alone.
   - `idle` ("Ociosa"): nothing is stuck and nothing is asked. Neutral tokens, hollow dot, no fill, the
     reason in a light chip (interrupted, at the prompt).

   The words are not written here: they are read from state-labels.js (#760), in the mode of the moment.

   Every route answers the same `attention: { level, reason } | null` (packages/nucleo/README.md,
   "Precisa de você e ociosa (issue 245)"). The classes live in shell.css, loaded by every screen. */

import { el, icon } from './dom.js';
import { stateLabel, stateLabels } from './state-labels.js';

/* The words are in state-labels.js (#760), in the Dev and the Projeto column. The three maps below keep their names and
   shapes, but their text is read when it is used, so a change of mode shows in the next draw. */

/** The singular label of each level, as the pill says it. */
export const ATTENTION_LABEL = stateLabels(['blocked', 'idle']);
/** The plural, for pills, filters and columns. */
export const ATTENTION_PLURAL = stateLabels(['blocked', 'idle'], { plural: true });

const reason = (level, id, iconName) => ({
  level,
  get label() {
    return stateLabel(id);
  },
  icon: iconName,
});

/** The reasons, with the label and the icon (from dom.js) of each one. */
export const ATTENTION_REASONS = {
  permission: reason('blocked', 'permission', 'permission'),
  question: reason('blocked', 'question', 'question'),
  plan: reason('blocked', 'plan', 'list-checks'),
  decision: reason('blocked', 'decision', 'hand'),
  error: reason('blocked', 'error', 'error'),
  turn_ended: reason('blocked', 'turn_ended', 'your-turn'),
  interrupted: reason('idle', 'interrupted', 'interrupted'),
  first_prompt: reason('idle', 'first_prompt', 'no-prompt'),
};

/** The attention of a payload, checked: `{ level, reason }` or `null` (anything else is `null`). */
export function attentionOf(value) {
  if (!value || typeof value !== 'object') return null;
  if (value.level !== 'blocked' && value.level !== 'idle') return null;
  return { level: value.level, reason: typeof value.reason === 'string' ? value.reason : null };
}

/**
 * The attention of an item of `GET /api/attention`: its `attention`, or, from an older core (a remote
 * machine that was not updated), the old `level` (`needs` is blocked, `your-turn` idle) and `reason`.
 * "Sua vez" is the exception (#761): a remote from before it sends `your-turn` for the turn that ended, and
 * the core reads that as a session that needs you (src/api/attention-route.ts), so this does too.
 */
export function attentionOfItem(item) {
  const a = attentionOf(item?.attention);
  if (a) return a;
  if (item?.reason === 'error') return { level: 'blocked', reason: 'error' };
  if (item?.reason === 'your-turn' && (item.level === 'needs' || item.level === 'your-turn')) return { level: 'blocked', reason: 'turn_ended' };
  if (item?.level === 'needs') return { level: 'blocked', reason: ATTENTION_REASONS[item.reason]?.level === 'blocked' ? item.reason : null };
  if (item?.level === 'your-turn') return { level: 'idle', reason: null };
  return null;
}

/**
 * The status to draw when a payload carries no attention (`attention: null`): the core does not wait on
 * the person (delegating, background…), so a `waiting` status is drawn as `active`, never as idle. This is
 * the same column as `sessionColumnOf` in src/api/kanban.ts. Any other status is returned unchanged.
 */
export function statusWithoutAttention(status) {
  return status === 'waiting' ? 'active' : status;
}

export const isBlocked = (value) => attentionOf(value)?.level === 'blocked';
export const isIdle = (value) => attentionOf(value)?.level === 'idle';
/** "Sua vez" (#761): blocked, with the lowest urgency. It is a row in "Precisam de você", never a card. */
export const isYourTurn = (value) => {
  const a = attentionOf(value);
  return a?.level === 'blocked' && a.reason === 'turn_ended';
};
/** A blocked session stopped by an error: it keeps the red "Com erro" pill. */
export const isError = (value) => {
  const a = attentionOf(value);
  return a?.level === 'blocked' && a.reason === 'error';
};

/** The tone of an attention: `error`, `blocked`, `idle` or `null` (picks the pill and edge colors). */
export function attentionTone(value) {
  const a = attentionOf(value);
  if (!a) return null;
  return isError(a) ? 'error' : a.level;
}

/** The pill text: "Com erro", "Precisa de você", "Ociosa"; `null` without attention. */
export function attentionText(value) {
  const tone = attentionTone(value);
  if (!tone) return null;
  return tone === 'error' ? ATTENTION_REASONS.error.label : ATTENTION_LABEL[tone];
}

/** The reason label ("Pede permissão", "Sua vez"…); an unknown reason is `null`, never the raw value. */
export function reasonLabel(value) {
  const a = attentionOf(value);
  return a?.reason ? (ATTENTION_REASONS[a.reason]?.label ?? null) : null;
}

/**
 * The pill of an attention: yellow "Precisa de você", neutral hollow "Ociosa" or red "Com erro". "Sua vez" is
 * "Precisa de você" in its light form (`attention-pill-low`): outline without the strong yellow of a card.
 */
export function attentionPill(value, { extraClass = '' } = {}) {
  const tone = attentionTone(value);
  if (!tone) return null;
  return el(
    'span',
    { class: `attention-pill attention-pill-${tone}${isYourTurn(value) ? ' attention-pill-low' : ''}${extraClass ? ` ${extraClass}` : ''}`, 'data-attention': tone },
    el('span', { class: 'attention-pill-dot' }),
    attentionText(value),
  );
}

/**
 * The reason chip: strong (yellow) when blocked, light (neutral) when idle or when it is "Sua vez" (#761). The error reason has no
 * chip by default (the red pill already says it); `withError` draws a red chip where only the chip shows.
 */
export function reasonChip(value, { withError = false } = {}) {
  const a = attentionOf(value);
  const reason = a?.reason ? ATTENTION_REASONS[a.reason] : null;
  if (!reason) return null;
  if (a.reason === 'error' && !withError) return null;
  const kind = a.reason === 'error' ? ' attention-chip-error' : a.level === 'idle' || a.reason === 'turn_ended' ? ' attention-chip-light' : '';
  return el('span', { class: `attention-chip${kind}`, 'data-reason': a.reason }, icon(reason.icon), reason.label);
}

/** The pill and, after it, the reason chip (none for an error). */
export function attentionBadges(value) {
  return [attentionPill(value), reasonChip(value)].filter(Boolean);
}

/**
 * The status dot: solid yellow for blocked, hollow neutral for idle. `low` (#761, "Sua vez") is the low-urgency
 * variant of blocked: a yellow ring without the fill, as `attention-pill-low`; the text beside it always says the state.
 */
export function attentionDot(level, { low = false } = {}) {
  const blocked = level === 'blocked';
  return el('span', { class: `attention-dot attention-dot-${blocked ? 'blocked' : 'idle'}${blocked && low ? ' attention-dot-low' : ''}`, 'aria-hidden': 'true' });
}
