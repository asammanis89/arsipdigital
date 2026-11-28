import { html } from './dom';

/** Light/dark colour mode on `<html data-bs-theme>`; the choice is stored under `theme` in localStorage. */
export type Theme = 'light' | 'dark';
const KEY = 'theme';
/** Theme used on the first visit; `null` follows the operating system (prefers-color-scheme). */
export const DEFAULT_THEME: Theme | null = null;

export function resolveTheme(stored: string | null, prefersDark: boolean, fallback: Theme | null = DEFAULT_THEME): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return fallback ?? (prefersDark ? 'dark' : 'light');
}

export const currentTheme = (): Theme => (document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light');

function apply(theme: Theme) {
  document.documentElement.setAttribute('data-bs-theme', theme);
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.setAttribute('aria-pressed', String(theme === 'dark'));
    button.setAttribute('title', theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
  }
  document.dispatchEvent(new CustomEvent<Theme>('themechange', { detail: theme }));
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* storage blocked: the switch still works for this page */
  }
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (doc.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) doc.startViewTransition(() => apply(theme));
  else apply(theme);
}

/** Sun/moon button; CSS shows the icon of the theme you would switch to. */
export const themeToggleButton = (extraClass = '') =>
  html`<button type="button" class="theme-toggle ${extraClass}" data-theme-toggle aria-label="Tema gelap" aria-pressed="false">
    <i class="bi bi-moon-stars-fill icon-to-dark" aria-hidden="true"></i><i class="bi bi-sun-fill icon-to-light" aria-hidden="true"></i></button>`;

/** Wires every toggle on the page and follows OS changes until the user picks a theme. */
export function initTheme() {
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.addEventListener('click', () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'));
  }
  apply(currentTheme());
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(KEY);
    } catch {
      /* ignore */
    }
    if (!stored && DEFAULT_THEME === null) apply(e.matches ? 'dark' : 'light');
  });
}
