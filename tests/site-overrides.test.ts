import { describe, expect, it } from 'vitest';
import { cleanText, MAX_TEXT, sniffImage, validateImage } from '../src/client/lib/site-overrides';

const bytes = (...b: number[]) => new Uint8Array(b);

describe('sniffImage', () => {
  it('accepts JPEG, PNG and WebP signatures', () => {
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImage(new TextEncoder().encode('RIFF\x00\x00\x00\x00WEBP'))).toBe('image/webp');
  });
  it('rejects SVG, GIF and HTML', () => {
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffImage(new TextEncoder().encode('GIF89a......'))).toBeNull();
    expect(sniffImage(new TextEncoder().encode('<!doctype html>'))).toBeNull();
  });
});

describe('validateImage', () => {
  it('rejects empty, oversized and non-image files', async () => {
    expect(await validateImage(new Blob([]))).toBe('File kosong.');
    expect(await validateImage(new Blob([new Uint8Array(2 * 1024 * 1024 + 1)]))).toBe('Ukuran gambar maksimal 2 MB.');
    expect(await validateImage(new Blob(['<svg></svg>']))).toBe('Format harus JPG, PNG, atau WebP.');
  });
  it('accepts a small PNG', async () => {
    expect(await validateImage(new Blob([bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0)]))).toBeNull();
  });
});

describe('cleanText', () => {
  it('collapses whitespace and caps length', () => {
    expect(cleanText('  Halo\n\n  warga  ')).toBe('Halo warga');
    expect(cleanText('x'.repeat(500))).toHaveLength(MAX_TEXT);
  });
});
