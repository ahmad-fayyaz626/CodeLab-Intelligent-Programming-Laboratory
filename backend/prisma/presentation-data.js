const sampleIds = {
  draftLab: 'c0000000-0000-4000-8000-000000000001',
  mayaHelp: 'c0000000-0000-4000-8000-000000000002',
  alexHelp: 'c0000000-0000-4000-8000-000000000003',
};

export async function seedPresentationData(tx, { users, courseId, labId, policy, codingId, debuggingId, predictionId }) {
  for (const student of [users.student, users.maya, users.jordan]) {
    const identity = { courseId, studentId: student.id };
    await tx.enrollment.upsert({
      where: { courseId_studentId: identity },
      create: identity,
      update: {},
    });
  }

  const draft = { studentId: users.student.id, exerciseId: codingId, language: 'python' };
  await tx.draft.upsert({
    where: { studentId_exerciseId_language: draft },
    create: { ...draft, sourceCode: 'n = int(input())\nprint(n)\n' },
    update: {},
  });

  const prediction = await tx.exercise.findUniqueOrThrow({ where: { id: predictionId } });
  // Give the monitor a graded example while leaving Alex's prediction available for the live demo.
  const identity = { exerciseId: predictionId, studentId: users.maya.id, kind: 'prediction' };
  if (!await tx.attempt.findFirst({ where: identity, select: { id: true } })) {
    await tx.attempt.create({
      data: {
        ...identity,
        submission: { create: { status: 'evaluated', correct: true, score: prediction.marks } },
      },
    });
  }

  const requests = [
    {
      id: sampleIds.mayaHelp,
      labId,
      exerciseId: codingId,
      studentId: users.maya.id,
      message: 'My program reads the number correctly. How can I check the expression that doubles it?',
      status: 'open',
    },
    {
      id: sampleIds.alexHelp,
      labId,
      exerciseId: debuggingId,
      studentId: users.student.id,
      message: 'I keep getting the previous number when I run the counter.',
      status: 'resolved',
      response: 'Try the public input 8 and compare the result with 9. Then look at the operator on the last line.',
    },
  ];
  for (const request of requests) {
    await tx.helpRequest.upsert({ where: { id: request.id }, create: request, update: {} });
  }

  await tx.lab.upsert({
    where: { id: sampleIds.draftLab },
    update: {},
    create: {
      id: sampleIds.draftLab,
      courseId,
      title: 'Python Loop Practice',
      instructions: 'Trace a loop before running it. This draft is ready to validate and publish.',
      learningObjectives: ['Track accumulator values'],
      policy: { ...policy, maxLevel: 2 },
      exercises: {
        create: {
          title: 'Count even numbers',
          description: 'Count how many numbers satisfy the condition.',
          type: 'comprehension',
          position: 0,
          marks: 5,
          languages: [],
          examples: [],
          question: {
            kind: 'output',
            prompt: 'What does this program print?',
            language: 'python',
            choices: [],
            code: 'count = 0\nfor n in range(1, 6):\n    if n % 2 == 0:\n        count += 1\nprint(count)',
          },
          answerKey: {
            expectedOutput: '2',
            correctChoiceId: null,
            explanation: 'The loop encounters two even numbers, 2 and 4.',
          },
        },
      },
    },
  });
}
