import { $, confirmDialog, showError, toast, withLoading } from '../lib/dom';
import { mountApp } from '../lib/layout';
import { MAX_TEXT, getImageUrl, getText, resetOverrides, saveImage, saveText, validateImage } from '../lib/site-overrides';

// Admin-only "Tampilan Situs": sign-in photo + texts, stored in this browser only (see lib/site-overrides.ts).
await mountApp('site', ['admin']);

const DEFAULT_BANNER = '/img/shelves.webp';
const preview = $<HTMLImageElement>('#banner-preview')!;
const drop = $('#banner-drop')!;
const input = $<HTMLInputElement>('#banner-file')!;
const fileError = $('#banner-file-error')!;
const form = $<HTMLFormElement>('#text-form')!;
const fields = { hero_title: $<HTMLInputElement>('#hero_title')!, hero_text: $<HTMLTextAreaElement>('#hero_text')! };

let blobUrl: string | null = null;
async function refreshPreview() {
  const url = await getImageUrl('banner');
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = url;
  preview.src = url ?? DEFAULT_BANNER;
}

function fillTexts() {
  for (const [key, el] of Object.entries(fields)) {
    el.maxLength = MAX_TEXT;
    el.value = getText(key) ?? '';
  }
}

function setFileError(message: string | null) {
  input.classList.toggle('is-invalid', Boolean(message));
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  fileError.textContent = message ?? '';
}

async function useFile(file: File | undefined) {
  if (!file) return;
  setFileError(null);
  const error = await validateImage(file);
  if (error) {
    setFileError(error);
    toast(error, 'danger');
  } else {
    try {
      await saveImage('banner', file);
      await refreshPreview();
      toast('Foto halaman masuk diperbarui.');
    } catch (err) {
      showError(err);
    }
  }
  input.value = '';
}

input.addEventListener('change', () => void useFile(input.files?.[0]));

// The whole dropzone accepts a dropped file; clicking its empty area opens the file picker.
drop.addEventListener('click', (event) => {
  if (!(event.target as HTMLElement).closest('input, label')) input.click();
});
for (const type of ['dragenter', 'dragover'] as const) {
  drop.addEventListener(type, (event) => {
    event.preventDefault();
    drop.classList.add('drag');
  });
}
drop.addEventListener('dragleave', (event) => {
  if (!drop.contains(event.relatedTarget as Node | null)) drop.classList.remove('drag');
});
drop.addEventListener('drop', (event) => {
  event.preventDefault();
  drop.classList.remove('drag');
  void useFile(event.dataTransfer?.files[0]);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await withLoading($<HTMLButtonElement>('#text-submit'), async () => {
    try {
      for (const [key, el] of Object.entries(fields)) saveText(key, el.value);
      fillTexts();
      toast('Teks halaman masuk disimpan.');
    } catch (err) {
      showError(err);
    }
  });
});

$('#reset-site')!.addEventListener('click', async () => {
  const ok = await confirmDialog({
    title: 'Kembalikan ke bawaan',
    message: 'Foto dan teks halaman masuk yang Anda simpan di browser ini akan dihapus, dan halaman masuk kembali ke tampilan bawaan.',
    confirmText: 'Kembalikan',
  });
  if (!ok) return;
  await resetOverrides();
  setFileError(null);
  fillTexts();
  await refreshPreview();
  toast('Halaman masuk dikembalikan ke tampilan bawaan.');
});

fillTexts();
void refreshPreview();

// Stop the browser from opening an image that is dropped outside the dropzone.
for (const type of ['dragover', 'drop'] as const) document.addEventListener(type, (e) => e.preventDefault());
