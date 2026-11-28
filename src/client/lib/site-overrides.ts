/*
 * "Tampilan Situs" overrides, kept ONLY in this visitor's browser (demo pattern from the user's desain-web project).
 * Images live in IndexedDB as Blobs, texts in localStorage, all keys prefixed per app. Nothing is sent to the server,
 * so a public demo admin can never change what other visitors see.
 * Pages mark editable spots in HTML:
 *   data-editable="key"        -> element text replaced by the saved text
 *   data-editable-bg="slot"    -> element gets CSS var --hero-image: url(blob:...)
 */
export const PREFIX = 'arsipdigital:';
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT = 240;
const DB_NAME = 'site-overrides';
const STORE = 'files';

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** Detects JPEG/PNG/WebP from the first bytes; anything else (SVG, GIF, HTML…) is rejected. */
export function sniffImage(b: Uint8Array): ImageType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

/** Returns an Indonesian error message, or null when the file is an acceptable image. */
export async function validateImage(file: Blob): Promise<string | null> {
  if (file.size === 0) return 'File kosong.';
  if (file.size > MAX_IMAGE_BYTES) return 'Ukuran gambar maksimal 2 MB.';
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!sniffImage(head)) return 'Format harus JPG, PNG, atau WebP.';
  return null;
}

/** Trims, collapses whitespace and caps length; empty means "use the default text". */
export const cleanText = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveImage(slot: string, file: Blob) {
  const error = await validateImage(file);
  if (error) throw new Error(error);
  await withStore('readwrite', (s) => s.put(file, PREFIX + slot));
}

export async function getImageUrl(slot: string): Promise<string | null> {
  try {
    const blob = await withStore<Blob | undefined>('readonly', (s) => s.get(PREFIX + slot));
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}

export const getText = (key: string): string | null => {
  try {
    return localStorage.getItem(`${PREFIX}text:${key}`);
  } catch {
    return null;
  }
};

export function saveText(key: string, value: string) {
  const text = cleanText(value);
  try {
    if (text) localStorage.setItem(`${PREFIX}text:${key}`, text);
    else localStorage.removeItem(`${PREFIX}text:${key}`);
  } catch {
    throw new Error('Browser menolak penyimpanan lokal (mode privat?).');
  }
}

/** Removes every override of this app from this browser. */
export async function resetOverrides() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(`${PREFIX}text:`)) localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  try {
    const keys = await withStore<IDBValidKey[]>('readonly', (s) => s.getAllKeys());
    for (const key of keys) if (String(key).startsWith(PREFIX)) await withStore('readwrite', (s) => s.delete(key));
  } catch {
    /* ignore */
  }
}

/** Applies saved texts and images to the current page. Safe to call on any page. */
export async function applyOverrides(root: ParentNode = document) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-editable]')) {
    const text = getText(el.dataset.editable!);
    if (text) el.textContent = text;
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-editable-bg]')) {
    const url = await getImageUrl(el.dataset.editableBg!);
    if (url) el.style.setProperty('--hero-image', `url("${url}")`);
  }
}
