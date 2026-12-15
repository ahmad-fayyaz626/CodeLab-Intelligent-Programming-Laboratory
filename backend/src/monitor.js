import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { exerciseFor, labFor, requireOpen, visibleLab } from './access.js';
import { readSession, roles } from './auth.js';
import { body, list, missing, newest, ok, pagination, requireThat, uuid } from './http.js';
import { once } from './transactions.js';
import { helpView, studentView } from './views.js';

const student = roles('student');
const teacher = roles('teacher');
const academic = roles('teacher', 'student');

async function progress(db, lab, user) {
  const attempts = await db.attempt.findMany({
    where: { studentId: user.id, exercise: { labId: lab.id }, kind: { not: 'initial' } },
    orderBy: newest, select: {
      id: true, exerciseId: true, submission: { select: { correct: true } },
    },
  });
  const [totalExercises, hintCount, openHelpCount] = await Promise.all([
    db.exercise.count({ where: { labId: lab.id } }),
    db.hint.count({ where: { attempt: { studentId: user.id, exercise: { labId: lab.id } } } }),
    db.helpRequest.count({ where: { labId: lab.id, studentId: user.id, status: { not: 'resolved' } } }),
  ]);
  return {
    student: studentView(user), totalExercises,
    completedExercises: new Set(attempts.filter((item) => item.submission?.correct).map((item) => item.exerciseId)).size,
    latestAttemptId: attempts[0]?.id ?? null, attemptCount: attempts.length, hintCount, openHelpCount,
  };
}

function helpScope(user) {
  return {
    lab: visibleLab(user),
    ...(user.role === 'student' ? { studentId: user.id } : {}),
  };
}

async function ownHelp(db, user, id) {
  const item = await db.helpRequest.findFirst({
    where: { id: uuid(id), ...helpScope(user) }, include: { student: true },
  });
  missing(item);
  return item;
}

async function eventSnapshot(db, lab, user) {
  const studentId = user.role === 'student' ? user.id : undefined;
  const attempt = { studentId, exercise: { labId: lab.id } };
  const [help, jobs, predictions, hints] = await Promise.all([
    db.helpRequest.findMany({
      where: { labId: lab.id, studentId }, select: { id: true, updatedAt: true }, orderBy: { id: 'asc' },
    }),
    db.executionJob.findMany({
      where: { attempt }, select: { id: true, updatedAt: true }, orderBy: { id: 'asc' },
    }),
    db.submission.findMany({
      where: { attempt: { ...attempt, kind: 'prediction' } }, select: { id: true }, orderBy: { id: 'asc' },
    }),
    db.hint.count({ where: { attempt } }),
  ]);
  return JSON.stringify({ help, jobs, predictions, hints });
}

async function stream(db, req, res) {
  const rawSession = req.cookies['codelab.sid'];
  const labId = req.query.labId === undefined ? null : uuid(req.query.labId);
  if (labId) await labFor(db, req.user, labId);
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  const signatures = new Map();
  let running = false;
  let heartbeatAt = Date.now();
  const send = (type, lab) => {
    const event = { id: randomUUID(), type, labId: lab, resourceId: lab ?? req.user.id, occurredAt: new Date() };
    res.write('id: ' + event.id + '\nevent: ' + type + '\ndata: ' + JSON.stringify(event) + '\n\n');
  };
  async function tick() {
    if (running || res.destroyed) return;
    running = true;
    try {
      const session = await readSession(db, rawSession);
      if (session?.user.status !== 'approved') {
        send('access.revoked', labId);
        res.end();
        return;
      }
      const labs = await db.lab.findMany({
        where: { ...visibleLab(session.user), ...(labId && { id: labId }) }, select: { id: true },
      });
      const allowed = new Set(labs.map((lab) => lab.id));
      if ((labId && !allowed.has(labId)) || [...signatures.keys()].some((id) => !allowed.has(id))) {
        send('access.revoked', labId);
        res.end();
        return;
      }
      for (const lab of labs) {
        const signature = await eventSnapshot(db, lab, session.user);
        if (signatures.get(lab.id) !== signature) {
          await labFor(db, session.user, lab.id);
          signatures.set(lab.id, signature);
          send('progress.updated', lab.id);
        }
      }
      if (Date.now() - heartbeatAt >= 15_000) {
        heartbeatAt = Date.now();
        res.write(': heartbeat\n\n');
      }
    } catch {
      res.end();
    } finally {
      running = false;
    }
  }
  const interval = setInterval(tick, 1_000);
  res.once('close', () => clearInterval(interval));
  void tick();
}

export function monitorRoutes(db) {
  const router = Router();

  router.get('/labs/:labId/progress', teacher, async (req, res) => {
    const lab = await labFor(db, req.user, req.params.labId);
    const { pageSize, page, skip, take } = pagination(req);
    const where = { courseId: lab.courseId, student: { status: 'approved' } };
    const [rows, total] = await Promise.all([
      db.enrollment.findMany({ where, skip, take, include: { student: true }, orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }] }),
      db.enrollment.count({ where }),
    ]);
    const items = await Promise.all(rows.map(({ student: user }) => progress(db, lab, user)));
    ok(res, { items, total, page, pageSize });
  });

  router.get('/labs/:labId/progress/me', student, async (req, res) => {
    const lab = await labFor(db, req.user, req.params.labId);
    ok(res, await progress(db, lab, req.user));
  });

  router.post('/help-requests', student, body('HelpWrite'), async (req, res) => {
    const item = await once(db, req, 'help', async (tx) => {
      const exercise = await exerciseFor(tx, req.user, req.body.exerciseId);
      missing(exercise.labId === req.body.labId);
      requireOpen(exercise.lab);
      const message = req.body.message.trim();
      requireThat(message, 422, 'VALIDATION_FAILED', 'Describe where you got stuck.');
      const identity = { studentId: req.user.id, exerciseId: exercise.id, labId: exercise.labId };
      requireThat(!await tx.helpRequest.count({ where: { ...identity, status: { not: 'resolved' } } }),
        409, 'INVALID_TRANSITION', 'You already have an open request for this exercise.');
      return helpView(await tx.helpRequest.create({
        data: { ...identity, message }, include: { student: true },
      }));
    });
    ok(res, item, 201);
  });

  router.get('/help-requests', academic, async (req, res) => {
    const { status, labId } = req.query;
    requireThat(status === undefined || ['open', 'acknowledged', 'resolved'].includes(status),
      400, 'INVALID_REQUEST', 'Invalid help status.');
    if (labId !== undefined) await labFor(db, req.user, labId);
    ok(res, await list(req, db.helpRequest, {
      where: { ...helpScope(req.user), labId, status }, include: { student: true }, orderBy: newest,
    }, helpView));
  });

  router.get('/help-requests/:requestId', academic, async (req, res) => {
    ok(res, helpView(await ownHelp(db, req.user, req.params.requestId)));
  });

  router.patch('/help-requests/:requestId', teacher, body('HelpUpdate'), async (req, res) => {
    const item = await ownHelp(db, req.user, req.params.requestId);
    const { status, response } = req.body;
    requireThat(item.status === 'open' || (item.status === 'acknowledged' && status === 'resolved'),
      409, 'INVALID_TRANSITION', 'This help request has already moved past that state.');
    const updated = await db.helpRequest.updateMany({
      where: { id: item.id, status: item.status }, data: { status, response },
    });
    requireThat(updated.count === 1, 409, 'INVALID_TRANSITION', 'This request changed. Refresh and try again.');
    ok(res, helpView(await ownHelp(db, req.user, item.id)));
  });

  router.get('/events', academic, (req, res) => stream(db, req, res));
  return router;
}
