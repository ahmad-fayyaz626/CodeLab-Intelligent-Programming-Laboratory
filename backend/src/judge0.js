import { setTimeout as sleep } from 'node:timers/promises';
import { normalizeOutput } from './output.js';

const outputLimit = 16 * 1024;
const encode = (value) => Buffer.from(value, 'utf8').toString('base64');
const decode = (value) => Buffer.from(value ?? '', 'base64');
const limits = {
  cpu_time_limit: 2,
  cpu_extra_time: 0,
  wall_time_limit: 5,
  memory_limit: 128_000,
  max_file_size: 16,
  max_processes_and_or_threads: 8,
  enable_network: false,
};

const outcomes = {
  3: 'accepted',
  5: 'time_limit',
  6: 'compile_error',
  7: 'runtime_error',
  8: 'output_limit',
  9: 'runtime_error',
  10: 'runtime_error',
  11: 'runtime_error',
  12: 'runtime_error',
  14: 'runtime_error',
};

function durationMs(value) {
  const time = Number(value);
  return Number.isFinite(time) && time >= 0 ? Math.round(time * 1000) : 0;
}

function evaluateExecution(result) {
  const outcome = outcomes[result.status?.id];
  if (!outcome) throw new Error('Judge0 returned an infrastructure failure.');
  const stdout = decode(result.stdout);
  const diagnostic = decode(result.compile_output || result.stderr).subarray(0, outputLimit).toString('utf8');
  return {
    stdout: stdout.subarray(0, outputLimit).toString('utf8'),
    outcome: stdout.length > outputLimit ? 'output_limit' : outcome,
    diagnostic: diagnostic || null,
    durationMs: durationMs(result.time),
  };
}

export async function createJudge0Runner({ url, token, request = fetch }) {
  const base = new URL(url);
  if (!['127.0.0.1', '[::1]'].includes(base.hostname) || base.username || base.password ||
      base.search || base.hash || !['http:', 'https:'].includes(base.protocol)) {
    throw new Error('Use a loopback Judge0 URL, including a local tunnel for a private guest.');
  }

  async function judge0(path, { data, signal } = {}) {
    const headers = { Accept: 'application/json' };
    if (token) headers['X-Auth-Token'] = token;
    if (data) headers['Content-Type'] = 'application/json';
    const response = await request(new URL(path, base), {
      headers, redirect: 'error', method: data ? 'POST' : 'GET',
      body: data ? JSON.stringify(data) : undefined,
      signal: signal ?? AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('Judge0 API returned HTTP ' + response.status + '.');
    return response.json();
  }

  const languages = await judge0('/languages');
  const python = languages.find(({ id, name }) => Number.isInteger(id) && /^Python \(3\./.test(name));
  if (!python) throw new Error('Judge0 has no active Python 3 language.');

  async function runCase(sourceCode, input, signal) {
    const submission = await judge0('/submissions?base64_encoded=true&wait=false', {
      signal,
      data: { language_id: python.id, source_code: encode(sourceCode), stdin: encode(input), ...limits },
    });
    if (typeof submission.token !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(submission.token)) {
      throw new Error('Judge0 did not return a valid submission token.');
    }

    const fields = 'status,stdout,stderr,compile_output,time';
    const path = '/submissions/' + submission.token + '?base64_encoded=true&fields=' + fields;
    for (;;) {
      const result = await judge0(path, { signal });
      if (![1, 2].includes(result.status?.id)) return evaluateExecution(result);
      await sleep(250, undefined, { signal });
    }
  }

  async function runner(attempt, payload) {
    if (attempt.language !== 'python') throw new Error('The Judge0 adapter supports Python only.');
    // Stay inside the worker's 30-second abandoned-job window.
    const signal = AbortSignal.timeout(25_000);

    if (!payload.tests.length) {
      const evaluation = await runCase(attempt.sourceCode, payload.customInput ?? '', signal);
      return { scoreRatio: 0, evaluation: { ...evaluation, passedTests: 0, totalTests: 0, publicResults: [] } };
    }

    const publicResults = [];
    let passedTests = 0;
    let passedWeight = 0;
    let duration = 0;
    let firstFailure = null;
    let publicDiagnostic = null;
    // Judge0 receives the input and source. Expected outputs stay in CodeLab.
    for (const test of payload.tests) {
      const result = await runCase(attempt.sourceCode, test.input, signal);
      duration += result.durationMs;
      const passed = result.outcome === 'accepted' && normalizeOutput(result.stdout) === normalizeOutput(test.expectedOutput);
      if (passed) {
        passedTests += 1;
        passedWeight += test.weight;
      } else if (!firstFailure) {
        firstFailure = result.outcome === 'accepted' ? 'wrong_answer' : result.outcome;
        if (test.visibility === 'public') publicDiagnostic = result.diagnostic;
      }

      if (test.visibility === 'public') {
        publicResults.push({
          testId: test.id, input: test.input, expectedOutput: test.expectedOutput,
          actualOutput: result.stdout, passed,
        });
      }
    }
    const totalWeight = payload.tests.reduce((sum, test) => sum + test.weight, 0);
    return {
      scoreRatio: totalWeight ? passedWeight / totalWeight : 0,
      evaluation: {
        outcome: firstFailure ?? 'accepted', passedTests, totalTests: payload.tests.length,
        stdout: publicResults[0]?.actualOutput ?? '',
        diagnostic: publicDiagnostic ?? (firstFailure ? 'One or more tests failed.' : null),
        publicResults, durationMs: duration,
      },
    };
  }

  return runner;
}
