/**
 * Spacefast Functions entry. Bundled by scripts/build-worker.mjs into
 * dist/functions/api/[...rest].js, so this file router claims /api and everything under it;
 * every other path is served as static files from dist/.
 */
import { createApp } from './server/app';
import { withNormalizedDates } from './server/db/normalize';
import type { Db, Dialect } from './server/db/types';

interface WorkerEnv {
  DB: Db;
  DB_DIALECT?: string;
  SETUP_TOKEN?: string;
  DEMO_MODE?: string;
}

const app = createApp((env) => {
  const e = env as WorkerEnv;
  return {
    db: withNormalizedDates(e.DB),
    dialect: (e.DB_DIALECT === 'sqlite' ? 'sqlite' : 'mysql') as Dialect,
    setupToken: e.SETUP_TOKEN,
    demoMode: e.DEMO_MODE === 'true',
    secureCookies: true,
  };
});

type FnContext = { env: WorkerEnv; ctx?: ExecutionContext };

const handle = (request: Request, context: FnContext) =>
  app.fetch(request, context.env, context.ctx as ExecutionContext | undefined);

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
