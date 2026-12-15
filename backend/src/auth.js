import { randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ack, ApiError, body, digest, list, newest, ok, requireThat, uuid } from './http.js';
import { userView } from './views.js';

const cookie = 'codelab.sid';
const sessionDuration = 12 * 60 * 60 * 1000;
const token = () => randomBytes(32).toString('base64url');
const equal = (first, second) => Boolean(first && second &&
  timingSafeEqual(Buffer.from(digest(first)), Buffer.from(digest(second))));
const dummyPassword = argon2.hash(token());

export const limit = (max, windowMs = 60_000) => rateLimit({
  limit: max, windowMs, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', 'Try again shortly.')),
});

export function roles(...allowed) {
  return (req, _res, next) => {
    requireThat(req.user, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
    const { role, status } = req.user;
    requireThat(status === 'approved', 403, 'ACCOUNT_' + status.toUpperCase(), 'This account is awaiting access or has been restricted.');
    requireThat(allowed.includes(role), 403, 'ROLE_FORBIDDEN', 'This role cannot use that operation.');
    next();
  };
}

export async function readSession(db, raw) {
  if (typeof raw !== 'string' || raw.length !== 43) return null;
  const session = await db.session.findUnique({ where: { id: digest(raw) }, include: { user: true } });
  return session?.expiresAt > new Date() && session.user.status !== 'suspended' ? session : null;
}

export function sessionMiddleware(db) {
  return async (req, _res, next) => {
    req.session = await readSession(db, req.cookies[cookie]);
    req.user = req.session?.user;
    next();
  };
}

export function checkCsrf(origin) {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    requireThat(req.get('origin') === origin, 403, 'CSRF_INVALID', 'This request came from an unexpected origin.');
    if (req.method === 'POST' && ['/auth/login', '/auth/register'].includes(req.path)) return next();
    requireThat(req.session, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
    requireThat(equal(req.get('x-csrf-token'), req.session.csrf), 403, 'CSRF_INVALID', 'Refresh this page and try again.');
    next();
  };
}

export function authRoutes(db, origin) {
  const router = Router();
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'), path: '/' };

  router.post('/auth/register', limit(12), body('Register'), async (req, res) => {
    const { email, password, role, name } = req.body;
    requireThat(name.trim(), 422, 'VALIDATION_FAILED', 'Enter a name.');
    try {
      const user = await db.user.create({ data: {
        email: email.toLowerCase(), name: name.trim(), role,
        status: role === 'teacher' ? 'pending' : 'approved',
        passwordHash: await argon2.hash(password),
      } });
      ok(res, userView(user), 201);
    } catch (error) {
      if (error.code === 'P2002') throw new ApiError(409, 'EMAIL_EXISTS', 'That email is already registered.');
      throw error;
    }
  });

  router.post('/auth/login', limit(20), body('Login'), async (req, res) => {
    const user = await db.user.findUnique({ where: { email: req.body.email.toLowerCase() } });
    const valid = await argon2.verify(user?.passwordHash ?? await dummyPassword, req.body.password);
    requireThat(user && valid, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    requireThat(user.status !== 'suspended', 403, 'ACCOUNT_SUSPENDED', 'This account is suspended.');
    const raw = token();
    await db.$transaction(async (tx) => {
      if (req.session) await tx.session.deleteMany({ where: { id: req.session.id } });
      await tx.session.create({ data: {
        id: digest(raw), userId: user.id, csrf: token(), expiresAt: new Date(Date.now() + sessionDuration),
      } });
    });
    res.cookie(cookie, raw, { ...cookieOptions, maxAge: sessionDuration });
    ok(res, userView(user));
  });

  router.get('/auth/csrf', (req, res) => {
    requireThat(req.session, 401, 'AUTH_REQUIRED', 'Sign in to obtain a CSRF token.');
    ok(res, { csrfToken: req.session.csrf });
  });

  router.get('/auth/me', (req, res) => {
    requireThat(req.user, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
    ok(res, userView(req.user));
  });

  router.post('/auth/logout', async (req, res) => {
    await db.session.deleteMany({ where: { id: req.session.id } });
    res.clearCookie(cookie, cookieOptions);
    ack(res);
  });

  router.get('/admin/users', roles('admin'), async (req, res) => {
    const { role, status } = req.query;
    requireThat(role === undefined || ['admin', 'teacher', 'student'].includes(role), 400, 'INVALID_REQUEST', 'Invalid role.');
    requireThat(status === undefined || ['pending', 'approved', 'rejected', 'suspended'].includes(status), 400, 'INVALID_REQUEST', 'Invalid status.');
    ok(res, await list(req, db.user, { where: { role, status }, orderBy: newest }, userView));
  });

  router.patch('/admin/teachers/:userId/approval', roles('admin'), body('Approval'), async (req, res) => {
    const id = uuid(req.params.userId);
    const teacher = await db.user.findFirst({ where: { id, role: 'teacher' } });
    requireThat(teacher, 404, 'RESOURCE_NOT_FOUND', 'Teacher application was not found.');
    const { count } = await db.user.updateMany({
      where: { id, role: 'teacher', status: 'pending' }, data: { status: req.body.decision },
    });
    requireThat(count, 409, 'INVALID_TRANSITION', 'This application has already been reviewed.');
    ok(res, userView({ ...teacher, status: req.body.decision }));
  });
  return router;
}
