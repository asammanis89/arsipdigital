import '../styles/app.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $, $$ } from '../lib/dom';
import { startMotion } from '../lib/motion';
import { startOverflowMenus } from '../lib/overflow';
import { initTheme } from '../lib/theme';

/*
 * "Tentang" page: static content in tentang.html, this script only adds the theme switch, the screenshot tabs and motion.
 * Every element starts in its final state; GSAP hides and reveals it only when motion is allowed, so with
 * prefers-reduced-motion (or without JS) the whole page is visible at once.
 */
gsap.registerPlugin(ScrollTrigger);
initTheme();
startMotion(); // button ripples, same as the other pages
startOverflowMenus();

/* ---------- Screenshot tabs (WAI-ARIA tabs: click, arrows, Home/End) ---------- */
const tabs = $$<HTMLButtonElement>('[role="tab"]');
function selectTab(tab: HTMLButtonElement, focus = false) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls')!)!;
    if (on && panel.hidden) {
      panel.hidden = false;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) gsap.from(panel, { opacity: 0, y: 12, duration: 0.4, ease: 'power2.out', clearProps: 'opacity,transform' });
    } else if (!on) panel.hidden = true;
  }
  if (focus) tab.focus();
}
for (const [i, tab] of tabs.entries()) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (e) => {
    const next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    selectTab(tabs[(next + tabs.length) % tabs.length]!, true);
  });
}

/* ---------- Motion ---------- */
const mm = gsap.matchMedia();
mm.add({ motion: '(prefers-reduced-motion: no-preference)', wide: '(min-width: 768px)' }, (ctx) => {
  const { motion, wide } = ctx.conditions as { motion: boolean; wide: boolean };
  if (!motion) return;

  // Hero: text rises line by line, the app window tilts up into place, the archive code tab drops on it.
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .from('[data-hero]', { opacity: 0, y: 22, duration: 0.6, stagger: 0.08 })
    .from('[data-device]', { opacity: 0, y: 40, rotateX: 12, scale: 0.96, transformPerspective: 1200, duration: 0.9 }, 0.15)
    .from('[data-chip]', { opacity: 0, y: -18, scale: 0.8, duration: 0.5, ease: 'back.out(2)' }, 0.75);

  // Problem -> solution: "before" slides in, the arrow points, then the answer arrives.
  for (const row of $$('[data-pair]')) {
    gsap.timeline({ scrollTrigger: { trigger: row, start: 'top 85%', once: true }, defaults: { ease: 'power2.out' } })
      .from(row.querySelector('.ps-before'), { opacity: 0, x: wide ? -30 : 0, y: wide ? 0 : 16, duration: 0.5 })
      .from(row.querySelector('.ps-arrow'), { opacity: 0, scale: 0.4, duration: 0.3 }, '-=0.1')
      .from(row.querySelector('.ps-after'), { opacity: 0, x: wide ? 30 : 0, y: wide ? 0 : 16, duration: 0.5 }, '-=0.1');
  }

  // Flow: the connecting line draws itself with the scroll and each step pops in as the line reaches it.
  const flow = $('[data-flow]')!;
  const steps = $$('[data-step]', flow);
  const tl = gsap.timeline({ scrollTrigger: { trigger: flow, start: 'top 80%', end: 'bottom 70%', scrub: 0.6 } });
  tl.fromTo('[data-flow-fill]', wide ? { scaleX: 0 } : { scaleY: 0 }, { ...(wide ? { scaleX: 1 } : { scaleY: 1 }), ease: 'none', duration: steps.length });
  steps.forEach((step, i) => {
    tl.from(step.querySelector('.flow-icon'), { opacity: 0, scale: 0.5, duration: 0.5, ease: 'back.out(2)' }, i)
      .from(step.querySelector('div'), { opacity: 0, y: 12, duration: 0.5 }, i + 0.15);
  });

  // Cards and tiles: small staggered batches as they scroll into view.
  const reveal = $$('[data-reveal]');
  gsap.set(reveal, { opacity: 0, y: 24 });
  ScrollTrigger.batch(reveal, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.55, stagger: 0.08, ease: 'power2.out', clearProps: 'opacity,transform' }),
  });

  // Archive code: each part of HK.01/BKD/2026/0001 lands one after another, then its label.
  gsap.timeline({ scrollTrigger: { trigger: '[data-anatomy]', start: 'top 85%', once: true } })
    .from('[data-part] b', { opacity: 0, y: -14, duration: 0.4, stagger: 0.15, ease: 'back.out(2)' })
    .from('.code-slash', { opacity: 0, duration: 0.2, stagger: 0.15 }, 0.2)
    .from('[data-part] small', { opacity: 0, y: 8, duration: 0.35, stagger: 0.1 }, '-=0.2');
});
