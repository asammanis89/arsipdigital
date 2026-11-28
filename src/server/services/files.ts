import type { Context } from 'hono';
import { MAX_UPLOAD_BYTES } from '../../shared/constants';
import { sha256Hex } from '../auth/password';
import type { AppEnv } from '../context';
import { HttpError } from '../http';

/**
 * Archive files. Spacefast Functions have no object-storage binding, so file bytes are stored
 * base64-encoded in `archive_files` (max 2 MB each). The type is detected from the first bytes
 * ("magic numbers"), never from the file name or the browser-supplied Content-Type.
 */
const SIGNATURES: { mime: string; ext: string; bytes: number[] }[] = [
  { mime: 'application/pdf', ext: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mime: 'image/png', ext: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: 'image/jpeg', ext: 'jpg', bytes: [0xff, 0xd8, 0xff] },
];

export function detectFileType(bytes: Uint8Array) {
  return SIGNATURES.find((sig) => sig.bytes.every((b, i) => bytes[i] === b)) ?? null;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Keeps a safe display name (letters, digits, dot, dash, underscore, space) with the detected extension. */
export function safeFilename(name: string, ext: string): string {
  const base =
    name
      .split(/[\/]/)
      .pop()!
      .replace(/\.[^.]*$/, '')
      .replace(/[^\p{L}\p{N}._ -]/gu, '_')
      .replace(/^[.\s]+/, '')
      .trim()
      .slice(0, 100) || 'dokumen';
  return `${base}.${ext}`;
}

export interface UploadedFile {
  originalName: string;
  mime: string;
  size: number;
  sha256: string;
  base64: string;
}

const TOO_BIG = 'Ukuran berkas maksimal 2 MB.';
const BAD_TYPE = 'Hanya berkas PDF, JPG, atau PNG yang diizinkan.';

/** Parses a multipart body. Rejects oversized requests before reading them (413). */
export async function readMultipart(c: Context<AppEnv>): Promise<Record<string, string | File>> {
  const contentLength = Number(c.req.header('content-length') ?? 0);
  if (contentLength > MAX_UPLOAD_BYTES + 64 * 1024) throw new HttpError(413, TOO_BIG, { file: [TOO_BIG] });
  let body: Record<string, string | File | (string | File)[]>;
  try {
    body = await c.req.parseBody();
  } catch {
    throw new HttpError(400, 'Form unggah tidak valid.');
  }
  const out: Record<string, string | File> = {};
  for (const [key, value] of Object.entries(body)) out[key] = Array.isArray(value) ? value[0]! : value;
  return out;
}

/** Validates the `file` field: present (422), ≤ 2 MB (413), PDF/JPEG/PNG by magic bytes (415). */
export async function readUploadedFile(file: string | File | undefined): Promise<UploadedFile> {
  if (!(file instanceof File) || file.size === 0) {
    throw new HttpError(422, 'Pilih berkas yang akan diunggah.', { file: ['Pilih berkas yang akan diunggah.'] });
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, TOO_BIG, { file: [TOO_BIG] });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > MAX_UPLOAD_BYTES) throw new HttpError(413, TOO_BIG, { file: [TOO_BIG] });
  const type = detectFileType(bytes);
  if (!type) throw new HttpError(415, BAD_TYPE, { file: [BAD_TYPE] });
  return {
    originalName: safeFilename(file.name, type.ext),
    mime: type.mime,
    size: bytes.length,
    sha256: await sha256Hex(bytes),
    base64: toBase64(bytes),
  };
}

/** Escapes text for a PDF literal string; non-ASCII characters are transliterated or dropped. */
function pdfText(value: string): string {
  return value
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/([\()])/g, '\$1');
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Builds a tiny valid one-page PDF (Helvetica, A4) with a title and a few lines of text.
 * Used for the synthetic seed documents; each file stays well under 2 KB.
 */
export function minimalPdf(title: string, lines: string[]): Uint8Array<ArrayBuffer> {
  const ops: string[] = ['BT', '/F1 15 Tf', '56 780 Td', '18 TL'];
  for (const l of wrap(title, 60).slice(0, 3)) ops.push(`(${pdfText(l)}) Tj T*`);
  ops.push('/F1 10 Tf', '14 TL', 'T*');
  for (const l of lines.flatMap((x) => wrap(x, 90)).slice(0, 12)) ops.push(`(${pdfText(l)}) Tj T*`);
  ops.push('ET');
  const stream = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (ch) => ch.charCodeAt(0)); // ASCII only, so string length = byte length
}
