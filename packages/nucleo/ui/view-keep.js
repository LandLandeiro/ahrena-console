// What a switch of the mode keeps (#754, ADR-0028: "O que pede ação nunca some", item 7). The shell opens the screen again to redraw it with
// the new words; this keeps the scroll of the content and the focus on the same control, found again by what it is, not by the node
// that was thrown away. A focus outside the content (the mode button itself) stays where it is, because nothing there is redrawn.

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex], [role="tab"]';

/** #754: What names a control across a redraw: its tag and the first of data-key, id, aria-label and name, else its own text. */
function signature(node) {
  const tag = String(node.tagName ?? '').toLowerCase();
  const named = node.getAttribute?.('data-key') ?? node.getAttribute?.('id') ?? node.getAttribute?.('aria-label') ?? node.getAttribute?.('name');
  return `${tag}|${named ?? String(node.textContent ?? '').trim().slice(0, 60)}`;
}

/** Take the scroll and the focused control of `area`, before the redraw. */
export function captureView(area, doc = document) {
  const active = doc.activeElement;
  const inside = Boolean(active && active !== area && area.contains(active));
  return { scroll: area.scrollTop ?? 0, focus: inside ? signature(active) : null };
}

/** Put them back after the redraw; a control that no longer exists leaves the focus where the shell put it. */
export function restoreView(kept, area) {
  if (kept.focus) {
    const same = [...area.querySelectorAll(FOCUSABLE)].find((node) => signature(node) === kept.focus);
    same?.focus?.({ preventScroll: true });
  }
  area.scrollTop = kept.scroll;
}
