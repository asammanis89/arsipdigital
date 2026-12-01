import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/*
 * Page motion with GSAP 3 + ScrollTrigger (presets from the ui-ux-pro-max "Scroll Reveal / Stagger List" entries).
 * One MutationObserver animates whatever the pages render, so no page needs its own animation code:
 *   - headings and banners fade up on load,
 *   - cards and tiles reveal in small staggered batches as they scroll into view,
 *   - table rows and list items stagger in each time a list is (re)rendered,
 *   - numbers in stat cards count up.
 * prefers-reduced-motion: nothing moves and every element keeps its final state.
 */
gsap.registerPlugin(ScrollTrigger);

const CARDS = '.card, .stat-card, .file-box, .loan-box, .auth-card';
const HEAD = '.page-header > *, .auth-hero > *:not(h1)';
const ROWS = 'tbody > tr, .list-group > .list-group-item, .timeline > li';
const NUMBERS = '.stat-value';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const seen = new WeakSet<Element>();

/** Splits "3.330", "74.4%", "120" into a number plus formatting; null when the text is not a plain figure. */
export function parseFigure(text: string): { value: number; decimals: number; grouped: boolean; suffix: string } | null {
  const m = /^\s*(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)(\s*%?)\s*$/.exec(text);
  if (!m) return null;
  const raw = m[1]!;
  const grouped = /^\d{1,3}(\.\d{3})+$/.test(raw);
  const value = grouped ? Number(raw.replace(/\./g, '')) : Number(raw.replace(',', '.'));
  const decimals = grouped ? 0 : (raw.split(/[.,]/)[1]?.length ?? 0);
  return { value, decimals, grouped, suffix: m[2] ?? '' };
}

function countUp(el: Element) {
  const final = el.textContent ?? '';
  const fig = parseFigure(final);
  if (!fig || fig.value === 0) return;
  const state = { n: 0 };
  gsap.to(state, {
    n: fig.value,
    duration: 1.1,
    ease: 'power1.out',
    onUpdate: () => {
      el.textContent = (fig.grouped ? Math.round(state.n).toLocaleString('id-ID') : state.n.toFixed(fig.decimals)) + fig.suffix;
    },
    onComplete: () => {
      el.textContent = final;
    },
  });
}

const fresh = (els: Element[]) => els.filter((el) => !seen.has(el) && (seen.add(el), true));

function animate(root: ParentNode) {
  const head = fresh([...root.querySelectorAll(HEAD)]);
  if (head.length) gsap.from(head, { opacity: 0, y: 16, duration: 0.5, stagger: 0.06, ease: 'power2.out', clearProps: 'opacity,transform' });

  const cards = fresh([...root.querySelectorAll(CARDS)]).filter((el) => !el.closest('.modal'));
  if (cards.length) {
    gsap.set(cards, { opacity: 0, y: 20 });
    ScrollTrigger.batch(cards, {
      start: 'top 92%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.55, stagger: 0.07, ease: 'power2.out', clearProps: 'opacity,transform' }),
    });
  }

  const rows = fresh([...root.querySelectorAll(ROWS)]).slice(0, 30);
  if (rows.length) gsap.from(rows, { opacity: 0, y: 8, duration: 0.3, stagger: 0.025, ease: 'power1.out', clearProps: 'opacity,transform' });

  for (const el of fresh([...root.querySelectorAll(NUMBERS)])) countUp(el);
}

const HEADLINES = '.auth-hero h1, .page-header h1';
const PARALLAX = '.auth-hero';

/** Wraps each word of a headline in a span (text stays in reading order) and lets the words rise in one by one. */
function revealWords(el: Element) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    const parts = (node.textContent ?? '').split(/(\s+)/);
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) frag.append(part);
      else {
        const span = document.createElement('span');
        span.className = 'w';
        span.textContent = part;
        frag.append(span);
      }
    }
    node.replaceWith(frag);
  }
  gsap.from(el.querySelectorAll('.w'), { opacity: 0, yPercent: 60, rotate: 3, duration: 0.6, stagger: 0.05, ease: 'power3.out', clearProps: 'all' });
}

/** Background photos drift slower than the page (scrubbed to scroll). */
function parallax(root: ParentNode) {
  for (const el of fresh([...root.querySelectorAll(PARALLAX)].map((e) => e as Element)).filter((e) => !e.closest('.modal'))) {
    gsap.fromTo(el, { backgroundPositionY: '35%' }, { backgroundPositionY: '65%', ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  }
}

/** Material-style ripple from the pointer position on every button. */
function ripples() {
  document.addEventListener('pointerdown', (e) => {
    const btn = (e.target as Element).closest?.('.btn, .theme-toggle, .rail-nav a, .drawer-nav a');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'ripple';
    const size = Math.max(rect.width, rect.height) * 2;
    dot.style.width = dot.style.height = `${size}px`;
    dot.style.left = `${e.clientX - rect.left - size / 2}px`;
    dot.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.append(dot);
    dot.addEventListener('animationend', () => dot.remove());
  });
}

let started = false;
/** Starts the page motion; safe to call more than once. */
export function startMotion(root: HTMLElement = document.body) {
  if (started || reduced()) return;
  started = true;
  ripples();
  for (const h of fresh([...root.querySelectorAll(HEADLINES)])) revealWords(h);
  parallax(root);
  animate(root);
  // Animate what pages render later. ScrollTrigger.refresh() itself adds and removes a measuring <div> in <body>, so the observer
  // is paused while this runs (otherwise refresh -> mutation -> refresh repeats every frame and keeps the page busy), and only new
  // elements wake it up: count-up text, button ripples and "Lainnya" menu moves do not.
  const OPTS = { childList: true, subtree: true } as const;
  const OWN = '.ripple, .overflow-menu';
  const wanted = (records: MutationRecord[]) =>
    records.some((r) => [...r.addedNodes].some((n) => n instanceof Element && !n.closest(OWN)));
  let queued = false;
  const observer = new MutationObserver((records) => {
    if (queued || !wanted(records)) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      observer.disconnect();
      for (const h of fresh([...root.querySelectorAll(HEADLINES)])) revealWords(h);
      parallax(root);
      animate(root);
      ScrollTrigger.refresh();
      observer.observe(root, OPTS);
    });
  });
  observer.observe(root, OPTS);
}
