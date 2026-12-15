import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createJudge0Runner } from '../src/judge0.js';

const encode = (value) => Buffer.from(value, 'utf8').toString('base64');
const decode = (value) => Buffer.from(value, 'base64').toString('utf8');
const attempt = { language: 'python', sourceCode: 'print(int(input()) * 2)' };

function service(answers) {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    if (url.pathname === '/languages') return Response.json([{ id: 116, name: 'Python (3.12)' }]);
    if (options.method === 'POST') return Response.json({ token: 'fixture-token' }, { status: 201 });
    const answer = answers.shift();
    assert.ok(answer, 'A scripted response was expected.');
    return Response.json(answer);
  };
  return { url: 'http://127.0.0.1:2358', request, calls };
}

test('discovers Python, disables network and decodes real output', async () => {
  const api = service([{ status: { id: 2 } }, { status: { id: 3 }, stdout: encode('10\n'), time: '0.02' }]);
  const run = await createJudge0Runner({ ...api, token: 'test-auth' });
  const result = await run(attempt, { tests: [], customInput: '5\n' });
  const submission = api.calls.find(({ options }) => options.method === 'POST');
  const body = JSON.parse(submission.options.body);
  assert.equal(submission.options.headers['X-Auth-Token'], 'test-auth');
  assert.equal(body.language_id, 116);
  assert.equal(body.enable_network, false);
  assert.equal(body.cpu_time_limit, 2);
  assert.equal(body.max_file_size, 16);
  assert.equal(decode(body.source_code), attempt.sourceCode);
  assert.equal(decode(body.stdin), '5\n');
  assert.equal(result.evaluation.stdout, '10\n');
  assert.equal(result.evaluation.durationMs, 20);
});

test('grades weighted tests locally and redacts hidden case output', async () => {
  const api = service([
    { status: { id: 3 }, stdout: encode('8\n') },
    { status: { id: 11 }, stderr: encode('secret hidden traceback'), stdout: encode('hidden output') },
  ]);
  const run = await createJudge0Runner(api);
  const result = await run(attempt, { tests: [
    { id: 'public', input: '4', expectedOutput: '8', visibility: 'public', weight: 1 },
    { id: 'hidden', input: 'secret input', expectedOutput: 'secret answer', visibility: 'hidden', weight: 3 },
  ] });
  assert.equal(result.scoreRatio, 0.25);
  assert.equal(result.evaluation.outcome, 'runtime_error');
  assert.equal(result.evaluation.passedTests, 1);
  assert.deepEqual(result.evaluation.publicResults.map(({ testId }) => testId), ['public']);
  assert.doesNotMatch(JSON.stringify(result), /secret|hidden output/);
  for (const { options } of api.calls.filter(({ options }) => options.method === 'POST')) {
    assert.equal(Object.hasOwn(JSON.parse(options.body), 'expected_output'), false);
  }
});

test('reports Judge0 infrastructure errors and rejects public endpoints', async () => {
  const api = service([{ status: { id: 13 }, message: 'Sandbox initialization failed' }]);
  const run = await createJudge0Runner(api);
  await assert.rejects(run(attempt, { tests: [], customInput: '5' }), /infrastructure failure/);
  await assert.rejects(createJudge0Runner({ ...api, url: 'https://public.test' }), /loopback/);
});
