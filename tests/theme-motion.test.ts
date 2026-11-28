import { describe, expect, it, vi } from 'vitest';

// dom.ts pulls in Bootstrap, which needs a browser; the button template is not under test here.
vi.mock('../src/client/lib/dom', () => ({ html: () => '' }));
import { parseFigure } from '../src/client/lib/motion';
import { resolveTheme } from '../src/client/lib/theme';

describe('resolveTheme', () => {
  it('keeps a stored choice', () => {
    expect(resolveTheme('dark', false, null)).toBe('dark');
    expect(resolveTheme('light', true, null)).toBe('light');
  });
  it('follows the system when nothing valid is stored', () => {
    expect(resolveTheme(null, true, null)).toBe('dark');
    expect(resolveTheme('x', false, null)).toBe('light');
  });
  it('uses the app default before the system', () => {
    expect(resolveTheme(null, false, 'dark')).toBe('dark');
  });
});

describe('parseFigure (count-up)', () => {
  it('reads Indonesian thousands', () => expect(parseFigure('3.330')).toEqual({ value: 3330, decimals: 0, grouped: true, suffix: '' }));
  it('reads percentages with decimals', () => expect(parseFigure('74.4%')).toEqual({ value: 74.4, decimals: 1, grouped: false, suffix: '%' }));
  it('reads plain integers', () => expect(parseFigure('120')?.value).toBe(120));
  it('ignores text that is not a figure', () => {
    expect(parseFigure('—')).toBeNull();
    expect(parseFigure('III/b')).toBeNull();
    expect(parseFigure('12 / 30 jam')).toBeNull();
  });
});
