import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { csrfGuard, requireAuth } from './auth/session';
import type { AppBindings, AppEnv } from './context';
import { HttpError } from './http';
import { activityRoutes } from './routes/activity';
import { authRoutes } from './routes/auth';
import { dashboardRoutes } from './routes/dashboard';
import { archiveRoutes } from './routes/archives';
import { loanRoutes } from './routes/loans';
import { masterRoutes } from './routes/master';
import { reportRoutes } from './routes/reports';
import { setupRoutes } from './routes/setup';
import { userRoutes } from './routes/users';

/** Builds the API; the same app runs in the Spacefast worker, on Node (dev) and in tests. */
export function createApp(getBindings: (env: unknown) => AppBindings) {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', async (c, next) => {
    c.set('bindings', getBindings(c.env));
    await next();
  });
  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin' }));
  app.use('*', async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
  });
  app.use('*', csrfGuard);

  app.get('/health', (c) => c.json({ status: 'ok', app: 'ArsipDigital', demo: c.get('bindings').demoMode }));

  app.route('/auth', authRoutes);
  app.route('/setup', setupRoutes);

  for (const path of ['/dashboard/*', '/archives/*', '/loans/*', '/classifications/*', '/units/*', '/reports/*', '/users/*', '/activity-logs/*']) {
    app.use(path, requireAuth);
  }
  app.route('/dashboard', dashboardRoutes);
  app.route('/archives', archiveRoutes);
  app.route('/loans', loanRoutes);
  app.route('/reports', reportRoutes);
  app.route('/', masterRoutes);
  app.route('/users', userRoutes);
  app.route('/activity-logs', activityRoutes);

  app.notFound((c) => c.json({ message: 'Endpoint tidak ditemukan.' }, 404));
  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ message: error.message, ...(error.errors ? { errors: error.errors } : {}) }, error.status);
    }
    console.error('[arsipdigital] unhandled error', c.req.method, c.req.path, error);
    return c.json({ message: 'Terjadi kesalahan pada server. Silakan coba lagi.' }, 500);
  });
  return app;
}
