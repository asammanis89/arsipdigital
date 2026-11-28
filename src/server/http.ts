import type { Context } from 'hono';
import type { z } from 'zod';
import type { AppEnv } from './context';

/** Thrown inside handlers; converted into a JSON response by the app's error handler. */
export class HttpError extends Error {
  constructor(
    public readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429,
    message: string,
    public readonly errors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

/** Validates input with a zod schema; on failure throws 422 with per-field messages. */
export function validate<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    (errors[key] ??= []).push(issue.message);
  }
  throw new HttpError(422, 'Data yang dikirim belum valid.', errors);
}

export async function readJson(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new HttpError(400, 'Body harus berupa JSON.');
  }
}

export function parseId(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Data tidak ditemukan.');
  return id;
}

/**
 * Escapes LIKE wildcards so user input is matched literally. Use with `ESCAPE '!'`:
 * `!` behaves the same in MySQL and SQLite (a backslash does not — MySQL treats it as a string escape).
 */
export function likeTerm(term: string): string {
  return `%${term.replace(/[!%_]/g, (ch) => `!${ch}`)}%`;
}

/** Translates unique-constraint violations from MySQL or SQLite into a 409 with a readable message. */
export function uniqueViolation(error: unknown, messages: Record<string, [field: string, message: string]>): HttpError | null {
  const text = String((error as Error)?.message ?? error);
  if (!/UNIQUE constraint failed|Duplicate entry|ER_DUP_ENTRY/i.test(text)) return null;
  for (const [needle, [field, message]] of Object.entries(messages)) {
    if (text.includes(needle)) return new HttpError(409, message, { [field]: [message] });
  }
  return new HttpError(409, 'Data duplikat.');
}

export function isForeignKeyViolation(error: unknown): boolean {
  return /FOREIGN KEY constraint failed|foreign key constraint fails|ER_ROW_IS_REFERENCED/i.test(String((error as Error)?.message ?? error));
}
