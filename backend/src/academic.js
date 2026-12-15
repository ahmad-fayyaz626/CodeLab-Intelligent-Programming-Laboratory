import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { labFor, courseFor, exerciseFor, visibleCourse, requireOpen } from './access.js';
import { limit, roles } from './auth.js';
import { ApiError, body, list, missing, newest, ok, requireThat, uuid } from './http.js';
import { lock } from './transactions.js';
import {
  courseView, enrollmentView, exerciseView, labView, publicTestView, teacherHintView, testView,
} from './views.js';

const teacher = roles('teacher');
const student = roles('student');
const academic = roles('teacher', 'student');
export const exerciseOrder = [{ position: 'asc' }, { id: 'asc' }];

function validPolicy(policy, maximum = 4) {
  requireThat(policy.maxLevel <= maximum && (policy.mode !== 'disabled' || policy.maxLevel === 0),
    422, 'VALIDATION_FAILED', 'The hint policy exceeds the permitted maximum.');
}

async function draftLab(db, user, id, change) {
  return db.$transaction(async (tx) => {
    await lock(tx, 'lab:' + uuid(id));
    const lab = await labFor(tx, user, id);
    requireThat(lab.status === 'draft', 409, 'LAB_LOCKED', 'Published lab content is locked.');
    return change(tx, lab);
  });
}

async function draftExercise(db, req, change) {
  const { labId, id } = await exerciseFor(db, req.user, req.params.exerciseId);
  return draftLab(db, req.user, labId, async (tx) => {
    const exercise = await exerciseFor(tx, req.user, id);
    return change(tx, exercise);
  });
}

async function inspectLab(db, lab) {
  const exercises = await db.exercise.findMany({
    where: { labId: lab.id }, include: { tests: true },
  });
  const issues = [];
  if (!exercises.length) issues.push('Add at least one exercise.');
  if (lab.opensAt && lab.closesAt && lab.opensAt >= lab.closesAt) issues.push('Close time must follow open time.');
  for (const item of exercises) {
    if (item.type === 'comprehension') {
      if (item.languages.length || item.tests.length || !item.question || !item.answerKey) {
        issues.push(item.title + ' needs a question and answer key, with no executable tests.');
      } else if (item.question.kind === 'output' &&
        (item.answerKey.expectedOutput === null || item.answerKey.correctChoiceId !== null || item.question.choices.length)) {
        issues.push(item.title + ' requires an output answer and no choices.');
      } else if (item.question.kind === 'choice' && (item.answerKey.expectedOutput !== null ||
        !item.question.choices.some((choice) => choice.id === item.answerKey.correctChoiceId))) {
        issues.push(item.title + ' requires a correct choice from the question.');
      }
    } else if (item.question || item.languages.length !== 1 || !item.tests.length || item.tests.length > 10 ||
      (item.type === 'debugging' && !item.languages[0].starterCode.trim())) {
      issues.push(item.title + ' needs Python, up to ten tests, and starter code for debugging.');
    }
  }
  return { valid: issues.length === 0, issues };
}

export function academicRoutes(db) {
  const router = Router();

  router.get('/courses', academic, async (req, res) => {
    ok(res, await list(req, db.course, { where: visibleCourse(req.user), orderBy: newest }, courseView));
  });

  router.post('/courses', teacher, body('CourseWrite'), async (req, res) => {
    requireThat(req.body.title.trim(), 422, 'VALIDATION_FAILED', 'Enter a course title.');
    const course = await db.course.create({
      data: { ...req.body, teacherId: req.user.id, joinCode: randomBytes(9).toString('base64url') },
    });
    ok(res, courseView(course), 201);
  });

  router.get('/courses/:courseId', academic, async (req, res) => {
    ok(res, courseView(await courseFor(db, req.user, req.params.courseId)));
  });

  router.get('/courses/:courseId/join-code', teacher, async (req, res) => {
    const course = await courseFor(db, req.user, req.params.courseId);
    ok(res, { code: course.joinCode });
  });

  router.post('/enrollments/join', student, limit(15), body('Join'), async (req, res) => {
    const course = await db.course.findFirst({ where: { joinCode: req.body.code.trim(), archived: false } });
    requireThat(course, 422, 'INVALID_JOIN_CODE', 'Check the course code and try again.');
    try {
      const enrollment = await db.enrollment.create({
        data: { courseId: course.id, studentId: req.user.id }, include: { student: true },
      });
      ok(res, enrollmentView(enrollment), 201);
    } catch (error) {
      if (error.code === 'P2002') throw new ApiError(409, 'ALREADY_ENROLLED', 'You already joined this course.');
      throw error;
    }
  });

  router.get('/courses/:courseId/labs', academic, async (req, res) => {
    const course = await courseFor(db, req.user, req.params.courseId);
    const where = { courseId: course.id };
    if (req.user.role === 'student') where.status = { in: ['published', 'closed'] };
    ok(res, await list(req, db.lab, { where, orderBy: newest }, labView));
  });

  router.post('/courses/:courseId/labs', teacher, body('LabWrite'), async (req, res) => {
    const course = await courseFor(db, req.user, req.params.courseId);
    validPolicy(req.body.policy);
    requireThat(req.body.title.trim(), 422, 'VALIDATION_FAILED', 'Enter a lab title.');
    const lab = await db.lab.create({ data: { ...req.body, courseId: course.id } });
    ok(res, labView(lab), 201);
  });

  router.get('/labs/:labId', academic, async (req, res) => {
    ok(res, labView(await labFor(db, req.user, req.params.labId)));
  });

  router.post('/labs/:labId/validate', teacher, async (req, res) => {
    const lab = await labFor(db, req.user, req.params.labId);
    ok(res, await inspectLab(db, lab));
  });

  router.post('/labs/:labId/publish', teacher, async (req, res) => {
    const result = await draftLab(db, req.user, req.params.labId, async (tx, lab) => {
      const { valid, issues } = await inspectLab(tx, lab);
      if (!valid) throw new ApiError(422, 'VALIDATION_FAILED', issues.join(' '));
      return tx.lab.update({ where: { id: lab.id }, data: { status: 'published' } });
    });
    ok(res, labView(result));
  });

  router.get('/labs/:labId/exercises', academic, async (req, res) => {
    const lab = await labFor(db, req.user, req.params.labId);
    if (req.user.role === 'student' && lab.opensAt && lab.opensAt > new Date()) requireOpen(lab);
    ok(res, await list(req, db.exercise, { where: { labId: lab.id }, orderBy: exerciseOrder }, exerciseView));
  });

  router.post('/labs/:labId/exercises', teacher, body('ExerciseWrite'), async (req, res) => {
    const exercise = await draftLab(db, req.user, req.params.labId, async (tx, lab) => {
      const { policy, question, languages, title } = req.body;
      if (policy) validPolicy(policy, lab.policy.maxLevel);
      requireThat(title.trim(), 422, 'INVALID_EXERCISE', 'Enter an exercise title.');
      requireThat(languages.every(({ language, starterCode }) =>
        language === 'python' && Buffer.byteLength(starterCode) <= 32768) &&
        (!question || question.language === 'python'),
      422, 'INVALID_LANGUAGE', 'The presentation lab supports Python.');
      if (question) {
        requireThat(new Set(question.choices.map((choice) => choice.id)).size === question.choices.length,
          422, 'INVALID_EXERCISE', 'Choice IDs must be unique.');
      }
      return tx.exercise.create({
        data: { ...req.body, labId: lab.id, policy: policy ?? undefined, question: question ?? undefined },
      });
    });
    ok(res, exerciseView(exercise), 201);
  });

  router.get('/exercises/:exerciseId', academic, async (req, res) => {
    ok(res, exerciseView(await exerciseFor(db, req.user, req.params.exerciseId)));
  });

  router.get('/exercises/:exerciseId/public-tests', academic, async (req, res) => {
    const item = await exerciseFor(db, req.user, req.params.exerciseId);
    ok(res, await list(req, db.testCase, {
      where: { exerciseId: item.id, visibility: 'public' }, orderBy: { id: 'asc' },
    }, publicTestView));
  });

  router.get('/exercises/:exerciseId/answer-key', teacher, async (req, res) => {
    const item = await exerciseFor(db, req.user, req.params.exerciseId);
    missing(item.answerKey);
    ok(res, item.answerKey);
  });

  router.put('/exercises/:exerciseId/answer-key', teacher, body('AnswerKey'), async (req, res) => {
   const item = await draftExercise(db, req, (tx, exercise) => {
      requireThat(exercise.type === 'comprehension', 422, 'INVALID_EXERCISE', 'Only prediction exercises use answer keys.');
      return tx.exercise.update({ where: { id: exercise.id }, data: { answerKey: req.body } });
    });
    ok(res, item.answerKey);
  });

  router.get('/exercises/:exerciseId/tests', teacher, async (req, res) => {
    const item = await exerciseFor(db, req.user, req.params.exerciseId);
    ok(res, await list(req, db.testCase, { where: { exerciseId: item.id }, orderBy: { id: 'asc' } }, testView));
  });

  router.post('/exercises/:exerciseId/tests', teacher, body('TestWrite'), async (req, res) => {
    const test = await draftExercise(db, req, async (tx, exercise) => {
      const count = await tx.testCase.count({ where: { exerciseId: exercise.id } });
      requireThat(exercise.type !== 'comprehension' && count < 10 && req.body.weight > 0 &&
        Buffer.byteLength(req.body.input) <= 8192 && Buffer.byteLength(req.body.expectedOutput) <= 16384,
      422, 'VALIDATION_FAILED', 'Check the test count, weight and input/output lengths.');
      return tx.testCase.create({ data: { ...req.body, exerciseId: exercise.id } });
    });
    ok(res, testView(test), 201);
  });

  router.get('/exercises/:exerciseId/teacher-hints', teacher, async (req, res) => {
    const item = await exerciseFor(db, req.user, req.params.exerciseId);
    ok(res, await list(req, db.teacherHint, {
      where: { exerciseId: item.id }, orderBy: [{ level: 'asc' }, { id: 'asc' }],
    }, teacherHintView));
  });

  router.post('/exercises/:exerciseId/teacher-hints', teacher, body('TeacherHintWrite'), async (req, res) => {
    const hint = await draftExercise(db, req, (tx, exercise) => {
      requireThat(req.body.text.trim() && req.body.level <= (exercise.policy ?? exercise.lab.policy).maxLevel,
        422, 'INVALID_HINT_LEVEL', 'Check the hint text and permitted level.');
      return tx.teacherHint.create({ data: { ...req.body, exerciseId: exercise.id } });
    });
    ok(res, teacherHintView(hint), 201);
  });

  return router;
}
