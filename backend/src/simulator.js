import { normalizeOutput } from './output.js';

const examples = Object.freeze({
  'a0000000-0000-4000-8000-000000000001': {
    source: 'n = int(input())\nprint(n * 2)',
    outputs: { '4': '8', '-2': '-4' },
  },
  'a0000000-0000-4000-8000-000000000002': {
    source: 'n = int(input())\nprint(n + 1)',
    outputs: { '8': '9', '-1': '0' },
  },
});

export function simulate(attempt, payload) {
  const example = examples[attempt.exerciseId];
  const outputs = example?.source === normalizeOutput(attempt.sourceCode) ? example.outputs : {};
  const simulatedOutput = (input) => {
    const key = normalizeOutput(input);
    return Object.hasOwn(outputs, key) ? outputs[key] : undefined;
  };
  const checked = payload.tests.map((test) => {
    const output = simulatedOutput(test.input);
    return { test, output, passed: output !== undefined && normalizeOutput(test.expectedOutput) === output };
  });
  const publicResults = checked.filter(({ test }) => test.visibility === 'public')
    .map(({ test, output, passed }) => ({
      testId: test.id, input: test.input, expectedOutput: test.expectedOutput,
      actualOutput: output ?? '', passed,
    }));
  const totalTests = checked.length;
  const passedTests = checked.filter(({ passed }) => passed).length;
  const custom = payload.customInput === null ? undefined : simulatedOutput(payload.customInput);
  const recognized = totalTests ? checked.every(({ output }) => output !== undefined) : custom !== undefined;
  const accepted = totalTests ? passedTests === totalTests : recognized;
  const weight = checked.reduce((sum, { test }) => sum + test.weight, 0);
  const passedWeight = checked.reduce((sum, { test, passed }) => sum + (passed ? test.weight : 0), 0);
  return {
    scoreRatio: weight ? passedWeight / weight : 0,
    evaluation: {
      outcome: accepted ? 'accepted' : 'wrong_answer',
      passedTests, totalTests, stdout: custom ?? publicResults[0]?.actualOutput ?? '',
      diagnostic: recognized ? 'Simulated result for a recognized demonstration sample.'
        : 'The simulator has no recorded result for this source and input.',
      publicResults, durationMs: 0,
    },
  };
}
