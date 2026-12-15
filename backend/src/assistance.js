import { Router } from 'express';
import { activePolicy, exerciseFor, ownedAttempt, requireOpen, requirePython } from './access.js';
import { limit, roles } from './auth.js';
import { ack, body, digest, missing, newest, ok, requireThat, uuid } from './http.js';
import { lock, once } from './transactions.js';
import { attemptView } from './views.js';

const student = roles('student');
const cooldownMs = 30_000;

async function stateFor(db, req, exerciseId, attemptId) {
  const attempt = await ownedAttempt(db, req.user, attemptId);
  missing(attempt.exerciseId === exerciseId);
  const identity = { studentId: req.user.id, exerciseId };
  const latest = await db.attempt.findFirst({
    where: { ...identity, OR: [{ kind: { in: ['initial', 'prediction'] } }, { job: { status: 'completed' } }] },
    orderBy: newest,
  });
  const policy = activePolicy(attempt.exercise);
  const revealedHints = await db.hint.findMany({ where: { attemptId }, orderBy: { level: 'asc' } });
  const draft = attempt.language && await db.draft.findUnique({
    where: { studentId_exerciseId_language: { ...identity, language: attempt.language } },
  });
  const newestDismissal = await db.attempt.findFirst({
    where: { ...identity, dismissedAt: { not: null } }, orderBy: { dismissedAt: 'desc' },
  });
  const cooling = newestDismissal?.dismissedAt > new Date(Date.now() - cooldownMs);
  const budget = attempt.kind === 'initial' || (attempt.exercise.type === 'comprehension' && attempt.kind !== 'prediction')
    ? Math.min(1, policy.maxLevel) : policy.maxLevel;
  const next = revealedHints.length ? revealedHints.at(-1).level + 1 : policy.mode === 'immediate' ? budget : 1;
  const stale = latest?.id !== attemptId || (draft && draft.sourceCode !== attempt.sourceCode &&
    draft.updatedAt > attempt.createdAt);
  const nextLevel = next <= budget && next > 0 && policy.mode !== 'disabled' ? next : null;
  const failures = await db.attempt.count({
    where: { ...identity, job: { status: 'completed' }, NOT: { evaluation: { path: ['outcome'], equals: 'accepted' } } },
  });
  const eligible = !stale && !cooling && nextLevel !== null;
  const reason = stale ? 'Refresh guidance for the current snapshot.'
    : cooling ? 'Guidance is paused for 30 seconds after dismissal.'
      : nextLevel === null ? 'No further hints are available for this snapshot.' : null;
  return { attempt, state: {
    attemptId, revealedHints: stale ? [] : revealedHints,
    nextLevel: eligible ? nextLevel : null, eligible, reason,
    suggested: eligible && failures >= policy.suggestAfterFailures,
  } };
}

function completed(hint) {
  return { id: hint.id, status: 'completed', hint, failureCode: null };
}

async function chooseHint(tx, attempt, level) {
  const { exercise } = attempt;
  const policy = activePolicy(exercise);
  const outcome = attempt.evaluation?.outcome ?? null;
  // Before a prediction the only available hint avoids exercise-specific answer text.
  if (exercise.type === 'comprehension' && attempt.kind === 'initial') {
    return { source: 'rule', text: 'Trace the statements in order. Write down each value just before it is printed.' };
  }
  if (level === 1 && outcome === 'wrong_answer') {
    return { source: 'rule', text: 'Compare the public example with the expression in your print statement.' };
  }
  const authored = await tx.teacherHint.findFirst({
    where: { exerciseId: exercise.id, level, OR: [{ diagnosticCode: null }, { diagnosticCode: outcome }] },
    orderBy: { id: 'asc' },
  });
  if (authored) return { source: 'teacher', text: authored.text };
  const cacheKey = digest(JSON.stringify({
    student: attempt.studentId, exercise: exercise.id, revision: exercise.revision,
    language: attempt.language, source: attempt.sourceCode, evidence: attempt.evaluation,
    policy, level, generator: 1,
  }));
  const cached = await tx.hintCache.findUnique({ where: { key: cacheKey } });
  if (cached) return { source: 'cache', text: cached.text };
  if (level <= 2) {
    const text = level === 1
      ? 'Read the first public example and identify what changes between input and output.'
      : 'Work through one public example by hand and compare each step with your program.';
    await tx.hintCache.create({ data: { key: cacheKey, text } });
    return { source: 'rule', text };
  }
  return null;
}

export function assistanceRoutes(db) {
  const router = Router();

  router.post('/exercises/:exerciseId/initial-attempt', student, limit(30), body('InitialAttempt'), async (req, res) => {
    const result = await once(db, req, 'initial', async (tx) => {
      const exercise = await exerciseFor(tx, req.user, req.params.exerciseId);
      requireOpen(exercise.lab);
      const { sourceCode, language } = req.body;
      if (exercise.type === 'comprehension') {
        requireThat(sourceCode === null && language === null, 422, 'INVALID_EXERCISE', 'Prediction snapshots have no editable source.');
      } else {
        requireThat(sourceCode !== null && language !== null, 422, 'INVALID_EXERCISE', 'Supply the Python source snapshot.');
        requirePython(exercise, language, sourceCode);
      }
      const where = { studentId: req.user.id, exerciseId: exercise.id };
      const latest = await tx.attempt.findFirst({ where, orderBy: newest });
      if (latest && latest.language === language && latest.sourceCode === sourceCode &&
        (latest.kind === 'initial' || latest.evaluation)) return attemptView(latest);
      const attempt = await tx.attempt.create({ data: { ...where, kind: 'initial', sourceCode, language } });
      return attemptView(attempt);
    });
    ok(res, result, 201);
  });

  router.get('/exercises/:exerciseId/assistance', student, async (req, res) => {
    const exercise = await exerciseFor(db, req.user, req.params.exerciseId);
    ok(res, (await stateFor(db, req, exercise.id, uuid(req.query.attemptId))).state);
  });

  router.post('/assistance/requests', student, limit(25), body('AssistanceRequest'), async (req, res) => {
    const result = await once(db, req, 'hint', async (tx) => {
      const { exerciseId, attemptId, requestedLevel: level } = req.body;
      const { state, attempt } = await stateFor(tx, req, exerciseId, attemptId);
      requireOpen(attempt.exercise.lab);
      const previous = state.revealedHints.find((hint) => hint.level === level);
      if (previous) return completed(previous);
      requireThat(state.eligible && state.nextLevel === level,
        state.eligible ? 422 : 403, state.eligible ? 'INVALID_HINT_LEVEL' : 'ASSISTANCE_FORBIDDEN',
        state.reason ?? 'Reveal the next available level first.');
      const content = await chooseHint(tx, attempt, level);
      requireThat(content, 503, 'AI_UNAVAILABLE', 'No hint is available at this level. You can ask your teacher.');
      return completed(await tx.hint.create({ data: { attemptId, level, ...content } }));
    });
    ok(res, result, 202);
  });

  router.get('/assistance/requests/:requestId', student, async (req, res) => {
    const hint = await db.hint.findUnique({ where: { id: uuid(req.params.requestId) } });
    missing(hint);
    await ownedAttempt(db, req.user, hint.attemptId);
    ok(res, completed(hint));
  });

  router.post('/assistance/dismiss', student, body('Dismiss'), async (req, res) => {
    await db.$transaction(async (tx) => {
      await lock(tx, 'student:' + req.user.id);
      const attempt = await ownedAttempt(tx, req.user, req.body.attemptId);
      await tx.attempt.update({ where: { id: attempt.id }, data: { dismissedAt: new Date() } });
    });
    ack(res);
  });
  return router;
}
