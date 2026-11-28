/** Thin fetch wrapper: JSON in/out, CSRF header, consistent error objects, 401 → login redirect. */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

type Query = Record<string, string | number | undefined | null>;

export function buildQuery(query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export async function api<T = any>(
  path: string,
  options: { method?: string; body?: unknown; query?: Query; redirectOn401?: boolean } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: BodyInit | undefined;
  if (method !== 'GET') headers['X-Requested-With'] = 'fetch';
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}${buildQuery(options.query)}`, { method, headers, body, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
  }

  // Pages behind login send the visitor to the login page; the login page itself opts out (no redirect loop).
  const onLoginPage = /^\/(index\.html)?$/.test(location.pathname);
  if (response.status === 401 && options.redirectOn401 !== false && !onLoginPage) {
    const next = encodeURIComponent(location.pathname + location.search);
    location.href = `/?next=${next}`;
    throw new ApiError(401, 'Sesi berakhir.');
  }

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json() : null;
  if (!response.ok) {
    throw new ApiError(response.status, data?.message ?? `Terjadi kesalahan (${response.status}).`, data?.errors ?? {});
  }
  return data as T;
}
