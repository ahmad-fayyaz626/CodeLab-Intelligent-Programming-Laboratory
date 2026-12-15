import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { academicRoutes } from './academic.js';
import { assistanceRoutes } from './assistance.js';
import { authRoutes, checkCsrf, sessionMiddleware } from './auth.js';
import { ApiError, errorResponse, ok } from './http.js';
import { monitorRoutes } from './monitor.js';
import { workspaceRoutes } from './workspace.js';

export function createApp(db, { origin, executionAvailable = false }) {
  const app = express();
  const api = express.Router();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.set('X-Request-Id', req.id);
    next();
  });
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '200kb' }), cookieParser(), sessionMiddleware(db), checkCsrf(origin));
  api.get('/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    ok(res, { status: 'degraded', executionAvailable, aiAvailable: false });
  });
  api.use(authRoutes(db, origin), academicRoutes(db), workspaceRoutes(db), assistanceRoutes(db), monitorRoutes(db));
  api.use((_req, _res, next) => next(new ApiError(404, 'RESOURCE_NOT_FOUND', 'This operation is unavailable.')));
  app.use('/api/v1', api);
  app.use(errorResponse);
  return app;
}
