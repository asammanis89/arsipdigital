import { Dropdown } from 'bootstrap';

/*
 * "Tombol tidak muat → dropdown" (user request 2026-11-28).
 * Watched rows: any flex row with two or more buttons / button groups as direct children, and the navigation bars in NAVS.
 * When the items wrap to a second line or overflow sideways (narrow window, phone), trailing items move into a
 * "Lainnya" dropdown at the end of the row; when space comes back they move back to exactly where they were.
 * The main action (.btn-primary, .cta, [data-keep]) stays visible; rows without one keep their first item. A button group is folded button by
 * button. Nodes are moved, not cloned, so their click handlers keep working. Without JS the plain row stays as it is.
 */
const NAVS = '.pillbar, .site-nav, [data-overflow]';
const SKIP = '.dropdown-menu, .modal-footer, .overflow-menu, .input-group, .pagination, .sidebar, .rail, .offcanvas';
const KEEP = '.btn-primary, .cta, [data-keep]';

interface Moved { node: HTMLElement; parent: Node; next: Node | null; className: string }
interface Row { el: HTMLElement; nav: boolean; moved: Moved[]; menu: HTMLElement | null }
const rows = new Map<HTMLElement, Row>();

/** Direct children that count as items of the row. */
const itemsOf = (row: Row) =>
  [...row.el.children].filter(
    (c): c is HTMLElement =>
      c instanceof HTMLElement && c !== row.menu && (row.nav ? c.tagName === 'A' : c.matches('.btn, .btn-group')) && c.offsetParent !== null,
  );

function overflowing(row: Row) {
  const { el } = row;
  const items = itemsOf(row);
  if (!items.length) return false;
  // Vertical stacks (column flex) are meant to be on several lines.
  if (getComputedStyle(el).flexDirection.startsWith('column')) return false;
  if (el.scrollWidth > el.clientWidth + 1) return true;
  // An item that shrank until its label is cut (overflow:hidden lets flex items shrink below their text) counts too.
  if (items.some((i) => i.scrollWidth > i.clientWidth + 1)) return true;
  // Wrapped = pushed down by about a line. Items of different heights centred on one line differ by less than half the first one's height.
  const top = items[0]!.offsetTop;
  const limit = Math.max(4, items[0]!.offsetHeight / 2);
  return items.some((i) => Math.abs(i.offsetTop - top) > limit) || (!!row.menu && Math.abs(row.menu.offsetTop - top) > limit);
}

function restore(row: Row) {
  for (const m of row.moved.reverse()) {
    m.node.className = m.className;
    m.parent.insertBefore(m.node, m.next && m.next.parentNode === m.parent ? m.next : null);
  }
  row.moved = [];
  for (const group of row.el.querySelectorAll<HTMLElement>(':scope > .btn-group[hidden]')) group.hidden = false;
  if (row.menu) {
    Dropdown.getInstance(row.menu.querySelector('[data-bs-toggle]')!)?.dispose();
    row.menu.remove();
    row.menu = null;
  }
}

function makeMenu(row: Row) {
  const wrap = document.createElement('div');
  wrap.className = `dropdown overflow-menu${row.nav ? ' overflow-menu-nav' : ''}`;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = row.nav ? 'overflow-toggle' : 'btn btn-light overflow-toggle';
  toggle.setAttribute('data-bs-toggle', 'dropdown');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Menu lainnya');
  const icon = document.createElement('i');
  icon.className = 'bi bi-three-dots';
  icon.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.className = 'overflow-label';
  text.textContent = 'Lainnya';
  toggle.append(icon, text);
  const list = document.createElement('ul');
  list.className = 'dropdown-menu dropdown-menu-end';
  wrap.append(toggle, list);
  row.el.append(wrap);
  row.menu = wrap;
  new Dropdown(toggle, { popperConfig: { strategy: 'fixed' } });
  return list;
}

/** Moves one button/link into the menu (prepended, so the menu keeps the original order). */
function moveIn(row: Row, list: HTMLElement, node: HTMLElement) {
  row.moved.push({ node, parent: node.parentNode!, next: node.nextSibling, className: node.className });
  node.className = `dropdown-item${node.classList.contains('active') ? ' active' : ''}`;
  const li = document.createElement('li');
  li.append(node);
  list.prepend(li);
}

function fit(row: Row) {
  restore(row);
  if (!row.el.isConnected || row.el.offsetParent === null) return;
  const items = itemsOf(row);
  const count = items.reduce((n, i) => n + (i.matches('.btn-group') ? i.querySelectorAll(':scope > .btn, :scope > a').length : 1), 0);
  if (count < 2 || !overflowing(row)) return;
  const list = makeMenu(row);
  // Keep the main action visible; when the row has none, keep its first item instead.
  const keepFirst = !items.some((i) => i.matches(KEEP));
  const movable = items.filter((i, idx) => !(keepFirst && idx === 0) && !i.matches(KEEP));
  for (let i = movable.length - 1; i >= 0 && overflowing(row); i--) {
    const item = movable[i]!;
    if (item.matches('.btn-group')) {
      const buttons = [...item.querySelectorAll<HTMLElement>(':scope > .btn, :scope > a')];
      for (let b = buttons.length - 1; b >= 0; b--) moveIn(row, list, buttons[b]!);
      item.hidden = true;
    } else moveIn(row, list, item);
  }
  if (!list.children.length) restore(row);
}

function scan(root: ParentNode) {
  const found = new Set<HTMLElement>();
  for (const el of root.querySelectorAll<HTMLElement>(NAVS)) found.add(el);
  for (const btn of root.querySelectorAll<HTMLElement>('.btn')) {
    let parent = btn.parentElement;
    if (parent?.matches('.btn-group')) parent = parent.parentElement;
    if (!parent || found.has(parent) || parent.closest(SKIP)) continue;
    if (!getComputedStyle(parent).display.includes('flex')) continue;
    const n = [...parent.children].filter((c) => c.matches('.btn, .btn-group')).length;
    const groups = [...parent.children].filter((c) => c.matches('.btn-group')).length;
    if (n >= 2 || (n === 1 && groups === 1)) found.add(parent);
  }
  for (const el of found) {
    if (rows.has(el) || el.closest('.overflow-menu')) continue;
    const row: Row = { el, nav: el.matches(NAVS), moved: [], menu: null };
    rows.set(el, row);
    resizeObserver.observe(el);
    fit(row);
  }
}

let queued = false;
const refit = () => {
  if (queued) return;
  queued = true;
  // setTimeout, not requestAnimationFrame: rAF is paused in background tabs and the queue would never drain.
  setTimeout(() => {
    queued = false;
    for (const [el, row] of rows) {
      if (!el.isConnected) {
        rows.delete(el);
        resizeObserver.unobserve(el);
        continue;
      }
      fit(row);
    }
  }, 60);
};
const resizeObserver = new ResizeObserver(refit);

/** Re-measures every watched row (call after showing a hidden panel). */
export const refitOverflowMenus = refit;

let started = false;
/** Watches the page for button rows / nav bars that do not fit and folds their extra items into a dropdown. */
export function startOverflowMenus(root: HTMLElement = document.body) {
  if (started) return;
  started = true;
  scan(root);
  let pending = false;
  new MutationObserver((records) => {
    if (records.every((r) => (r.target as Element).closest?.('.overflow-menu'))) return; // our own moves
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      scan(root);
    }, 60);
  }).observe(root, { childList: true, subtree: true });
  // A folded row is narrower than its content, so it may not resize when the window grows: watch the page too.
  resizeObserver.observe(document.documentElement);
  window.addEventListener('resize', refit);
  document.fonts?.ready.then(refit);
}
