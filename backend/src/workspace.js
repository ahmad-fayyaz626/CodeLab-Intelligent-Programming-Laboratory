import { Router } from 'express';
import { exerciseFor, ownedAttempt, requireOpen, requirePython, visibleLab } from './access.js';
import { limit, roles } from './auth.js';
import { ApiError, body, list, missing, newest, ok, requireThat, uuid } from './http.js';
import { normalizeOutput } from './output.js';
import { lock, once } from './transactions.js';
import { attemptView, draftView, jobView, submissionView } from './views.js';

const student = roles('student');
const reader = roles('teacher', 'student');

async function enqueue(tx, req, kind) {
  const data = req.body;
  const exercise = await exerciseFor(tx, req.user, data.exerciseId);
  requireOpen(exercise.lab);
  requireThat(exercise.type !== 'comprehension', 422, 'INVALID_EXERCISE', 'Submit a prediction for this exercise.');
  requirePython(exercise, data.language, data.sourceCode);
  await lock(tx, 'execution-queue');
  const active = { status: { in: ['queued', 'processing'] } };
  requireThat(!await tx.executionJob.count({ where: { ...active, attempt: { studentId: req.user.id } } }),
    409, 'EXECUTION_ALREADY_ACTIVE', 'Wait for your current job to finish.');
  requireThat(await tx.executionJob.count({ where: active }) < 30,
    503, 'QUEUE_FULL', 'The queue is full. Retry shortly.');

  let tests = [];
  if (kind === 'submit') {
    tests = await tx.testCase.findMany({ where: { exerciseId: exercise.id } });
  } else {
    requireThat((data.customInput === undefined) !== (data.publicTestId === undefined),
      400, 'INVALID_REQUEST', 'Choose either custom input or one public test.');
    if (data.publicTestId) {
      const test = await tx.testCase.findFirst({
        where: { id: data.publicTestId, exerciseId: exercise.id, visibility: 'public' },
      });
      missing(test);
      tests = [test];
    } else {
      requireThat(Buffer.byteLength(data.customInput) <= 8192,
        422, 'VALIDATION_FAILED', 'Custom input exceeds 8 KiB.');
    }
  }
  const attempt = await tx.attempt.create({ data: {
    exerciseId: exercise.id, studentId: req.user.id, kind,
    language: data.language, sourceCode: data.sourceCode,
  } });
  const job = await tx.executionJob.create({ data: {
    attemptId: attempt.id, payload: { tests, customInput: data.customInput ?? null },
  } });
  if (kind === 'run') return { attempt: attemptView(attempt), job: jobView(job) };
  const submission = await tx.submission.create({ data: { attemptId: attempt.id }, include: { attempt: true } });
  return submissionView(submission);
}

export function workspaceRoutes(db) {
  const router = Router();

  async function withDraft(req) {
    const item = await exerciseFor(db, req.user, req.params.exerciseId);
    requirePython(item, req.params.language, req.body?.sourceCode ?? '');
    return { studentId: req.user.id, exerciseId: item.id, language: req.params.language };
  }

  router.get('/exercises/:exerciseId/drafts/:language', student, async (req, res) => {
    const identity = await withDraft(req);
    const draft = await db.draft.findUnique({ where: { studentId_exerciseId_language: identity } });
    requireThat(draft, 404, 'DRAFT_NOT_FOUND', 'There is no saved draft.');
    ok(res, draftView(draft));
  });

  router.put('/exercises/:exerciseId/drafts/:language', student, body('DraftWrite'), async (req, res) => {
    const identity = await withDraft(req);
    requireOpen((await exerciseFor(db, req.user, identity.exerciseId)).lab);
    const { revision, sourceCode } = req.body;
    const draft = await db.$transaction(async (tx) => {
      await lock(tx, 'student:' + req.user.id);
      const where = { studentId_exerciseId_language: identity };
      const previous = await tx.draft.findUnique({ where });
      requireThat(revision === (previous?.revision ?? 0), 409, 'DRAFT_CONFLICT', 'A newer draft is already saved.');
      return previous
        ? tx.draft.update({ where, data: { sourceCode, revision: { increment: 1 } } })
        : tx.draft.create({ data: { ...identity, sourceCode } });
    });
    ok(res, draftView(draft));
  });

  router.post('/executions', student, limit(30), body('RunRequest'), async (req, res) => {
    ok(res, await once(db, req, 'run', (tx) => enqueue(tx, req, 'run')), 202);
  });

  router.get('/executions/:executionId', student, async (req, res) => {
    const job = await db.executionJob.findUnique({
      where: { id: uuid(req.params.executionId) }, include: { attempt: true },
    });
    missing(job && job.attempt.kind === 'run');
    await ownedAttempt(db, req.user, job.attemptId);
    ok(res, { attempt: attemptView(job.attempt), job: jobView(job) });
  });

  router.post('/submissions', student, limit(30), body('SubmitRequest'), async (req, res) => {
    ok(res, await once(db, req, 'submit', (tx) => enqueue(tx, req, 'submit')), 202);
  });

  router.get('/submissions/:submissionId', reader, async (req, res) => {
    const submission = await db.submission.findUnique({
      where: { id: uuid(req.params.submissionId) }, include: { attempt: true },
    });
    missing(submission);
    await ownedAttempt(db, req.user, submission.attemptId);
    ok(res, submissionView(submission));
  });

  router.post('/exercises/:exerciseId/predictions', student, body('Prediction'), async (req, res) => {
    const result = await once(db, req, 'prediction', async (tx) => {
      const exercise = await exerciseFor(tx, req.user, req.params.exerciseId);
      requireOpen(exercise.lab);
      requireThat(exercise.type === 'comprehension' && exercise.answerKey,
        422, 'INVALID_EXERCISE', 'This exercise has no prediction question.');
      const { output, choiceId } = req.body;
      const isOutput = exercise.question.kind === 'output';
      requireThat(isOutput ? output !== undefined && choiceId === undefined
        : output === undefined && exercise.question.choices.some((choice) => choice.id === choiceId),
      422, 'VALIDATION_FAILED', 'Supply an answer matching the question.');
      const identity = { exerciseId: exercise.id, studentId: req.user.id };
      if (await tx.attempt.count({ where: { ...identity, kind: 'prediction' } })) {
        throw new ApiError(409, 'INVALID_TRANSITION', 'Your prediction has already been graded.');
      }
      const { expectedOutput, correctChoiceId, explanation } = exercise.answerKey;
      const correct = isOutput ? normalizeOutput(output) === normalizeOutput(expectedOutput) : choiceId === correctChoiceId;
      const attempt = await tx.attempt.create({ data: { ...identity, kind: 'prediction' } });
      const submission = await tx.submission.create({ data: {
        attemptId: attempt.id, status: 'evaluated', correct, score: correct ? exercise.marks : 0,
      }, include: { attempt: true } });
      return { submission: submissionView(submission), expectedOutput, correctChoiceId, explanation };
    });
    ok(res, result, 201);
  });

  router.get('/exercises/:exerciseId/attempts', student, async (req, res) => {
    const exercise = await exerciseFor(db, req.user, req.params.exerciseId);
    ok(res, await list(req, db.attempt, {
      where: { exerciseId: exercise.id, studentId: req.user.id }, orderBy: newest,
    }, attemptView));
  });

  router.get('/attempts/:attemptId', reader, async (req, res) => {
    ok(res, attemptView(await ownedAttempt(db, req.user, req.params.attemptId)));
  });

  router.get('/submissions', student, async (req, res) => {
    const exerciseId = req.query.exerciseId === undefined ? undefined : uuid(req.query.exerciseId);
    ok(res, await list(req, db.submission, {
      where: { attempt: { studentId: req.user.id, exerciseId, exercise: { lab: visibleLab(req.user) } } },
      include: { attempt: true }, orderBy: newest,
    }, submissionView));
  });
  return router;
}
