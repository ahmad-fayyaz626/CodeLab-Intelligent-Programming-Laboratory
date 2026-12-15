const omit = (row, ...names) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !names.includes(key)));

export const userView = ({ id, name, email, role, status, createdAt }) =>
  ({ id, name, email, role, status, createdAt });
export const studentView = ({ id, name }) => ({ id, name });
export const courseView = ({ id, teacherId, title, description, archived, createdAt }) =>
  ({ id, teacherId, title, description, archived, createdAt });
export const labView = ({ id, courseId, title, instructions, learningObjectives, opensAt, closesAt, policy, status, createdAt }) =>
  ({ id, courseId, title, instructions, learningObjectives, opensAt, closesAt, policy, status, createdAt });
export const exerciseView = ({ id, labId, title, description, type, position, marks, revision, languages, examples, policy, question }) =>
  ({ id, labId, title, description, type, position, marks, revision, languages, examples, policy, question });
export const enrollmentView = ({ id, courseId, student, joinedAt }) =>
  ({ id, courseId, student: studentView(student), joinedAt });
export const publicTestView = ({ id, input, expectedOutput }) => ({ id, input, expectedOutput });
export const testView = (row) => omit(row, 'exerciseId');
export const teacherHintView = (row) => omit(row, 'exerciseId');
export const draftView = (row) => omit(row, 'studentId');
export const attemptView = ({ id, exerciseId, studentId, language, sourceCode, kind, evaluation, createdAt }) =>
  ({ id, exerciseId, studentId, language, sourceCode, kind, evaluation, createdAt });
export const jobView = ({ id, attemptId, status, failureCode, createdAt, updatedAt }) =>
  ({ id, attemptId, status, failureCode, createdAt, updatedAt });
export const submissionView = ({ id, attemptId, attempt, status, correct, score, createdAt }) =>
  ({ id, attemptId, exerciseId: attempt.exerciseId, status, correct, score, createdAt });
export const helpView = ({ id, labId, exerciseId, student, message, status, response, createdAt, updatedAt }) =>
  ({ id, labId, exerciseId, student: studentView(student), message, status, response, createdAt, updatedAt });
