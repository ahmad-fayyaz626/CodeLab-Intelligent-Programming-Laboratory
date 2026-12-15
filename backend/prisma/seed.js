import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { seedPresentationData } from './presentation-data.js';

const db = new PrismaClient();
const password = process.env.CODELAB_DEMO_PASSWORD;
if (process.env.CODELAB_DEMO !== '1' || !password || password.length < 12) {
  throw new Error('Set CODELAB_DEMO=1 and a demo password of at least 12 characters.');
}

const courseId = 'b0000000-0000-4000-8000-000000000001';
const labId = 'b0000000-0000-4000-8000-000000000002';
const policy = { mode: 'progressive', maxLevel: 4, suggestAfterFailures: 3, maxGenerations: 0 };
const definitions = [
  {
    id: 'a0000000-0000-4000-8000-000000000001', title: 'Double the input', type: 'coding',
    description: 'Read one integer from standard input and print twice its value. Print a single number.',
    languages: [{ language: 'python', starterCode: 'n = int(input())\n# Print twice the value of n.\n' }],
    example: { input: '4', output: '8' },
    tests: [['4', '8', 'public'], ['-2', '-4', 'hidden']],
    hints: ['Find the expression that produces the value you print.', 'Multiplication by two is equivalent to adding a number to itself.',
      'Apply the multiplication to the integer you read, then print that result.', 'Change the output line to print(n * 2).'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002', title: 'Fix the counter', type: 'debugging',
    description: 'The program should print the next integer after the input. Find and repair the incorrect arithmetic.',
    languages: [{ language: 'python', starterCode: 'n = int(input())\nprint(n - 1)\n' }],
    example: { input: '8', output: '9' },
    tests: [['8', '9', 'public'], ['-1', '0', 'hidden']],
    hints: ['Inspect the last line of the program.', 'The next integer is one greater than the current integer.',
      'Compare the direction of the change in the example with the operator in the code.', 'Change the output line to print(n + 1).'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003', title: 'Trace the loop', type: 'comprehension',
    description: 'Follow the value of total on each iteration and predict the number printed.',
    languages: [], tests: [], hints: [],
    question: { kind: 'output', prompt: 'What does this program print?', language: 'python', choices: [],
      code: 'total = 0\nfor number in range(1, 4):\n    total += number\nprint(total)' },
    answerKey: { expectedOutput: '6', correctChoiceId: null, explanation: 'range(1, 4) produces 1, 2, and 3. Their sum is 6.' },
  },
];

try {
  const passwordHash = await argon2.hash(password);
  const accounts = [
    ['admin', 'Morgan Lee', 'admin', 'approved'],
    ['teacher', 'Priya Shah', 'teacher', 'approved'],
    ['student', 'Alex Rivera', 'student', 'approved'],
    ['applicant', 'Sam Abbas', 'teacher', 'pending'],
    ['applicant2', 'Noor Ahmed', 'teacher', 'pending'],
    ['maya', 'Maya Chen', 'student', 'approved'],
    ['jordan', 'Jordan Wilson', 'student', 'approved'],
  ];
  const users = {};
  for (const [account, name, role, status] of accounts) {
    const email = account + '@codelab.test';
    users[account] = await db.user.upsert({
      where: { email }, create: { email, name, role, status, passwordHash }, update: { passwordHash },
    });
  }
  await db.$transaction(async (tx) => {
    await tx.course.upsert({
      where: { id: courseId }, update: {},
      create: { id: courseId, title: 'Programming Fundamentals', description: 'Practice reasoning about simple Python programs.',
        teacherId: users.teacher.id, joinCode: 'PYTHON-DEMO' },
    });
    await tx.lab.upsert({
      where: { id: labId }, update: {},
      create: {
        id: labId, courseId, title: 'Python Foundations', instructions: 'Read each problem, try it independently, and use guidance when you need it.',
        learningObjectives: ['Read console input', 'Trace a loop', 'Debug basic arithmetic'],
        status: 'published', policy,
      },
    });
    for (const [position, item] of definitions.entries()) {
      const { example, tests, hints, ...exercise } = item;
      await tx.exercise.upsert({
        where: { id: exercise.id }, update: {},
        create: {
          ...exercise, labId, position, marks: 10, examples: example ? [example] : [],
          tests: { create: tests.map(([input, expectedOutput, visibility]) => ({ input, expectedOutput, visibility, weight: 1 })) },
          hints: { create: hints.map((text, index) => ({ text, level: index + 1, diagnosticCode: null })) },
        },
      });
    }
    const [coding, debugging, prediction] = definitions;
    await seedPresentationData(tx, {
      users, courseId, labId, policy, codingId: coding.id, debuggingId: debugging.id, predictionId: prediction.id,
    });
  });
  console.log('Demo approvals, courses, drafts, student progress and help requests are ready. Join code: PYTHON-DEMO');
} finally {
  await db.$disconnect();
}
