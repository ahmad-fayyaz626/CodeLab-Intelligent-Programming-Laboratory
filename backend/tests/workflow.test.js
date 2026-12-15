import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { contract } from '../src/http.js';
import { processNextJob } from '../src/worker.js';

const origin = 'http://127.0.0.1:5173';
const url = process.env.TEST_DATABASE_URL;
assert.ok(url && new URL(url).pathname.endsWith('_test'), 'Use an isolated *_test database.');
const db = new PrismaClient({ datasourceUrl: url });
const app = createApp(db, { origin });
const ajv = new Ajv2020({ strict: false });
addFormats(ajv);
const password = 'Integration demo password 123';
const policy = { maxLevel: 3, mode: 'progressive', suggestAfterFailures: 3, maxGenerations: 0 };
let adminEmail;

before(async () => {
  adminEmail = randomUUID() + '@codelab.test';
  await db.user.create({ data: {
    email: adminEmail, passwordHash: await argon2.hash(password), name: 'Integration Admin', role: 'admin', status: 'approved',
  } });
});
after(() => db.$disconnect());

function conforms(response, schema) {
  const validator = ajv.compile({ components: contract.components, $ref: '#/components/schemas/' + schema });
  assert.ok(validator(response.body), ajv.errorsText(validator.errors));
  return response.body.data;
}

class Actor {
  constructor() {
    this.agent = request.agent(app);
    this.email = randomUUID() + '@codelab.test';
  }

  call(method, path, payload, { key, csrf = true, requestOrigin = origin } = {}) {
    let req = this.agent[method]('/api/v1' + path).set('Origin', requestOrigin);
    if (csrf && this.token) req = req.set('X-CSRF-Token', this.token);
    if (key) req = req.set('Idempotency-Key', key);
    if (payload !== undefined) req = req.send(payload);
    return req;
  }

  async register(role, name) {
    return conforms(await this.call('post', '/auth/register', { role, name, email: this.email, password })
      .expect(201), 'UserResponse');
  }

  async login() {
    const result = await this.call('post', '/auth/login', { email: this.email, password }).expect(200);
    assert.match(result.headers['set-cookie'][0], /HttpOnly.*SameSite=Lax/i);
    this.token = conforms(await this.call('get', '/auth/csrf').expect(200), 'CsrfResponse').csrfToken;
    return conforms(result, 'UserResponse');
  }
}

test('admin, teacher and student complete a lab with defensive and recovery checks', async () => {
  const teacher = new Actor();
  const admin = new Actor();
  const student = new Actor();
  const outsider = new Actor();
  admin.email = adminEmail;

  await outsider.call('post', '/auth/register', { role: 'admin', name: 'Invalid', email: outsider.email, password }).expect(400);
  await outsider.call('post', '/auth/login', { email: outsider.email, password }, { requestOrigin: 'http://other.test' }).expect(403);
  const teacherAccount = await teacher.register('teacher', 'Integration Teacher');
  assert.equal((await teacher.login()).status, 'pending');
  await teacher.call('get', '/courses').expect(403);
  await admin.login();
  const pending = conforms(await admin.call('get', '/admin/users?role=teacher&status=pending').expect(200), 'UserPageResponse');
  assert.ok(pending.items.some(({ id }) => id === teacherAccount.id));
  await admin.call('patch', '/admin/teachers/' + teacherAccount.id + '/approval', { decision: 'approved' }).expect(200);
  assert.equal((await teacher.call('get', '/auth/me').expect(200)).body.data.status, 'approved');
  await admin.call('patch', '/admin/teachers/' + teacherAccount.id + '/approval', { decision: 'rejected' }).expect(409);
  const rejected = new Actor();
  const rejectedAccount = await rejected.register('teacher', 'Rejected Applicant');
  await admin.call('patch', '/admin/teachers/' + rejectedAccount.id + '/approval', { decision: 'rejected' }).expect(200);
  assert.equal((await rejected.login()).status, 'rejected');
  await rejected.call('get', '/courses').expect(403);

  const courseBody = { title: 'Integration Course', description: 'Test the published lab.' };
  await teacher.call('post', '/courses', courseBody, { csrf: false }).expect(403);
  const course = conforms(await teacher.call('post', '/courses', courseBody).expect(201), 'CourseResponse');
  const code = conforms(await teacher.call('get', '/courses/' + course.id + '/join-code').expect(200), 'JoinCodeResponse').code;
  await student.register('student', 'Integration Student');
  await student.login();
  await outsider.register('student', 'Unenrolled Student');
  await outsider.login();
  await student.call('post', '/courses', courseBody).expect(403);
  await student.call('post', '/enrollments/join', { code: 'invalid-code' }).expect(422);
  conforms(await student.call('post', '/enrollments/join', { code }).expect(201), 'EnrollmentResponse');
  await student.call('post', '/enrollments/join', { code }).expect(409);
  await outsider.call('get', '/courses/' + course.id).expect(404);

  const lab = conforms(await teacher.call('post', '/courses/' + course.id + '/labs', {
    title: 'Integration Lab', instructions: 'Practice Python.', learningObjectives: [],
    opensAt: null, closesAt: null, policy,
  }).expect(201), 'LabResponse');
  const labPath = '/labs/' + lab.id;
  await student.call('get', labPath).expect(404);
  await teacher.call('post', labPath + '/publish').expect(422);

  async function addExercise(type, position) {
    const isPrediction = type === 'comprehension';
    return conforms(await teacher.call('post', labPath + '/exercises', {
      title: type, description: 'Read the example.', type, position, marks: 10, examples: [], policy: null,
      languages: isPrediction ? [] : [{ language: 'python', starterCode: 'print(2)' }],
      question: isPrediction ? { kind: 'output', code: 'print(6)', prompt: 'Predict the output.', choices: [], language: 'python' } : null,
    }).expect(201), 'ExerciseResponse');
  }

  const coding = await addExercise('coding', 0);
  const debug = await addExercise('debugging', 1);
  const prediction = await addExercise('comprehension', 2);
  const ex = '/exercises/' + coding.id;
  const pred = '/exercises/' + prediction.id;
  const secret = 'private-test-value';
  for (const exercise of [coding, debug]) {
    await teacher.call('post', '/exercises/' + exercise.id + '/tests',
      { input: '4', expectedOutput: '8', visibility: 'public', weight: 1 }).expect(201);
    await teacher.call('post', '/exercises/' + exercise.id + '/tests',
      { input: secret, expectedOutput: secret, visibility: 'hidden', weight: 2 }).expect(201);
  }
  await teacher.call('put', pred + '/answer-key', { expectedOutput: '6', correctChoiceId: null, explanation: 'Six is printed.' }).expect(200);
  for (const level of [2, 3]) {
    await teacher.call('post', ex + '/teacher-hints', { level, text: 'Private teacher level ' + level, diagnosticCode: null }).expect(201);
  }
  const report = conforms(await teacher.call('post', labPath + '/validate').expect(200), 'ValidationReportResponse');
  assert.equal(report.valid, true);
  await teacher.call('post', labPath + '/publish').expect(200);
  await teacher.call('post', ex + '/tests', { input: '', expectedOutput: '', visibility: 'public', weight: 1 }).expect(409);
  const exercises = await student.call('get', labPath + '/exercises').expect(200);
  assert.equal(conforms(exercises, 'ExercisePageResponse').items.length, 3);
  assert.doesNotMatch(exercises.text, /expectedOutput|correctChoiceId|Private teacher/);
  await student.call('get', pred + '/answer-key').expect(403);
  await outsider.call('get', ex + '/public-tests').expect(404);

  const predictionKey = randomUUID();
  const graded = conforms(await student.call('post', pred + '/predictions', { output: '6  \r\n' }, { key: predictionKey }).expect(201), 'PredictionResultResponse');
  assert.equal(graded.submission.correct, true);
  assert.equal(graded.submission.score, 10);
  assert.equal((await student.call('post', pred + '/predictions', { output: '6  \r\n' }, { key: predictionKey })
    .expect(201)).body.data.submission.id, graded.submission.id);
  await student.call('post', pred + '/predictions', { output: '7' }, { key: predictionKey }).expect(409);
  await student.call('post', pred + '/predictions', { output: '7' }, { key: randomUUID() }).expect(409);

  const draft = ex + '/drafts/python';
  const sourceCode = 'n = int(input())\nprint(n)';
  await student.call('get', draft).expect(404);
  const saved = conforms(await student.call('put', draft, { sourceCode, revision: 0 }).expect(200), 'DraftResponse');
  assert.equal(saved.revision, 1);
  await student.call('put', draft, { sourceCode: 'changed', revision: 0 }).expect(409);
  await student.call('put', draft, { sourceCode: '🌍'.repeat(9000), revision: 1 }).expect(422);
  assert.equal((await student.call('get', draft).expect(200)).body.data.sourceCode, sourceCode);

  const executionRequest = { exerciseId: coding.id, sourceCode, language: 'python', customInput: '' };
  const executionKey = randomUUID();
  const pendingExecution = conforms(await student.call('post', '/executions', executionRequest, { key: executionKey }).expect(202), 'ExecutionResponse');
  await student.call('post', '/executions', executionRequest, { key: randomUUID() }).expect(409);
  assert.equal((await student.call('post', '/executions', executionRequest, { key: executionKey }).expect(202)).body.data.job.id, pendingExecution.job.id);
  assert.ok(await processNextJob(db));
  const evaluation = conforms(await student.call('get', '/executions/' + pendingExecution.job.id).expect(200), 'ExecutionResponse');
  assert.equal(evaluation.job.status, 'completed');
  assert.equal(evaluation.attempt.evaluation.outcome, 'wrong_answer');
  await outsider.call('get', '/attempts/' + evaluation.attempt.id).expect(404);

  const attemptId = evaluation.attempt.id;
  const hintRequest = (level) => student.call('post', '/assistance/requests',
    { attemptId, exerciseId: coding.id, requestedLevel: level }, { key: randomUUID() });
  await hintRequest(2).expect(422);
  const levelOne = conforms(await hintRequest(1).expect(202), 'AssistanceJobResponse');
  assert.equal(levelOne.hint.source, 'rule');
  assert.equal((await hintRequest(1).expect(202)).body.data.hint.id, levelOne.hint.id);
  assert.equal((await hintRequest(2).expect(202)).body.data.hint.source, 'teacher');
  assert.equal((await hintRequest(3).expect(202)).body.data.hint.level, 3);
  await hintRequest(4).expect(403);
  await student.call('post', '/assistance/dismiss', { attemptId }).expect(200);
  const updated = await student.call('put', draft, { sourceCode: 'print(8)', revision: 1 }).expect(200);
  assert.equal(updated.body.data.revision, 2);
  const stale = conforms(await student.call('get', ex + '/assistance?attemptId=' + attemptId).expect(200), 'AssistanceStateResponse');
  assert.equal(stale.eligible, false);
  assert.deepEqual(stale.revealedHints, []);
  const initial = conforms(await student.call('post', ex + '/initial-attempt', {
    sourceCode: 'print(8)', language: 'python',
  }, { key: randomUUID() }).expect(201), 'AttemptResponse');
  const cooldown = await student.call('get', ex + '/assistance?attemptId=' + initial.id).expect(200);
  assert.match(cooldown.body.data.reason, /paused/);

  const submitBody = { exerciseId: debug.id, sourceCode, language: 'python' };
  const submission = conforms(await student.call('post', '/submissions', submitBody, { key: randomUUID() }).expect(202), 'SubmissionResponse');
  await processNextJob(db);
  const evaluated = conforms(await student.call('get', '/submissions/' + submission.id).expect(200), 'SubmissionResponse');
  assert.equal(evaluated.status, 'evaluated');
  const debugAttempt = await student.call('get', '/attempts/' + submission.attemptId).expect(200);
  assert.doesNotMatch(debugAttempt.text, new RegExp(secret));
  assert.equal(debugAttempt.body.data.evaluation.totalTests, 2);
  assert.equal(debugAttempt.body.data.evaluation.publicResults.length, 1);

  const failure = await student.call('post', '/executions', executionRequest, { key: randomUUID() }).expect(202);
  await processNextJob(db, () => { throw new Error('Test runner outage'); });
  assert.equal((await student.call('get', '/executions/' + failure.body.data.job.id).expect(200)).body.data.job.status, 'failed');
  const abandoned = await student.call('post', '/executions', executionRequest, { key: randomUUID() }).expect(202);
  await db.executionJob.update({ where: { id: abandoned.body.data.job.id },
    data: { status: 'processing', updatedAt: new Date(Date.now() - 60_000) } });
  await processNextJob(db);
  assert.equal((await student.call('get', '/executions/' + abandoned.body.data.job.id).expect(200)).body.data.job.status, 'timed_out');

  const helpBody = { labId: lab.id, exerciseId: coding.id, message: 'I need help tracing the code.' };
  const help = conforms(await student.call('post', '/help-requests', helpBody, { key: randomUUID() }).expect(201), 'HelpRequestResponse');
  await student.call('post', '/help-requests', helpBody, { key: randomUUID() }).expect(409);
  await outsider.call('get', '/help-requests/' + help.id).expect(404);
  await outsider.call('get', '/events?labId=' + lab.id).expect(404);
  await teacher.call('patch', '/help-requests/' + help.id, { status: 'acknowledged', response: 'Start with the example.' }).expect(200);
  await teacher.call('patch', '/help-requests/' + help.id, { status: 'resolved' }).expect(200);
  const answered = conforms(await student.call('get', '/help-requests/' + help.id).expect(200), 'HelpRequestResponse');
  assert.equal(answered.response, 'Start with the example.');
  assert.equal(answered.status, 'resolved');
  const progress = conforms(await teacher.call('get', labPath + '/progress').expect(200), 'ProgressPageResponse');
  assert.equal(progress.items[0].completedExercises, 1);
  await student.call('post', '/auth/logout').expect(200);
  await student.call('get', '/auth/me').expect(401);

  await outsider.call('post', '/enrollments/join', { code }).expect(201);
  const wrong = conforms(await outsider.call('post', pred + '/predictions', { output: '7' }, {
    key: randomUUID(),
  }).expect(201), 'PredictionResultResponse');
  assert.equal(wrong.submission.correct, false);
  assert.equal(wrong.submission.score, 0);
});
