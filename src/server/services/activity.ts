import type { Context } from 'hono';
import type { AppEnv } from '../context';
import { nowSql } from '../db/migrations';

export type ActivityAction =
  | 'login'
  | 'logout'
  | 'login_failed'
  | 'created'
  | 'updated'
  | 'deleted'
  | 'uploaded'
  | 'downloaded'
  | 'status_changed'
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'returned'
  | 'password_changed'
  | 'demo_reset';

/** Keys that must never be written into the audit trail. */
const REDACTED_KEYS = new Set(['password', 'password_hash', 'password_confirmation', 'current_password', 'content_base64']);

function sanitize(properties: Record<string, unknown> | undefined): string | null {
  if (!properties) return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    clean[key] = REDACTED_KEYS.has(key) ? '[redacted]' : value;
  }
  return JSON.stringify(clean).slice(0, 4000);
}

/** Returns only the fields whose value changed — what the audit log stores for updates. */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    if (key === 'updated_at') continue;
    const from = before[key] ?? null;
    const to = after[key] ?? null;
    if (String(from) !== String(to)) changes[key] = { from, to };
  }
  return changes;
}

export async function logActivity(
  c: Context<AppEnv>,
  entry: {
    action: ActivityAction;
    description: string;
    subjectType?: string;
    subjectId?: number | null;
    properties?: Record<string, unknown>;
    user?: { id: number; name: string } | null;
  },
) {
  const { db } = c.get('bindings');
  const user = entry.user === undefined ? (c.get('user') ?? null) : entry.user;
  await db
    .prepare(
      `INSERT INTO activity_logs (user_id, user_name, action, subject_type, subject_id, description, properties, ip_address, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      user?.id ?? null,
      user?.name ?? null,
      entry.action,
      entry.subjectType ?? null,
      entry.subjectId ?? null,
      entry.description.slice(0, 255),
      sanitize(entry.properties),
      clientIp(c),
      (c.req.header('user-agent') ?? '').slice(0, 255),
      nowSql(),
    )
    .run();
}

export function clientIp(c: Context): string | null {
  const forwarded = c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0];
  return forwarded?.trim().slice(0, 45) || null;
}
