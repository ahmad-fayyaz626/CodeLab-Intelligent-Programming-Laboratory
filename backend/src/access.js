import { missing, requireThat, uuid } from './http.js';

export function visibleCourse(user) {
  return user.role === 'teacher'
    ? { teacherId: user.id }
    : { archived: false, enrollments: { some: { studentId: user.id } } };
}

export const visibleLab = (user) => ({
  course: visibleCourse(user),
  ...(user.role === 'student' && { status: { in: ['published', 'closed'] } }),
});

export async function courseFor(db, user, id) {
  const course = await db.course.findFirst({ where: { id: uuid(id), ...visibleCourse(user) } });
  missing(course);
  return course;
}

export async function labFor(db, user, id) {
  const lab = await db.lab.findFirst({ where: { id: uuid(id), ...visibleLab(user) } });
  missing(lab);
  return lab;
}

export function requireOpen(lab) {
  requireThat(lab.status === 'published' &&
    (!lab.opensAt || lab.opensAt <= new Date()) &&
    (!lab.closesAt || lab.closesAt > new Date()),
  409, 'LAB_NOT_OPEN', 'This lab is unavailable for new work.');
}

export async function exerciseFor(db, user, id) {
  const exercise = await db.exercise.findFirst({
    where: { id: uuid(id), lab: visibleLab(user) }, include: { lab: true },
  });
  missing(exercise);
  if (user.role === 'student') {
    requireThat(!exercise.lab.opensAt || exercise.lab.opensAt <= new Date(),
      409, 'LAB_NOT_OPEN', 'This lab has not opened yet.');
  }
  return exercise;
}

export const activePolicy = (exercise) => exercise.policy ?? exercise.lab.policy;

export function requirePython(exercise, language, sourceCode) {
  requireThat(language === 'python' && exercise.languages.some((item) => item.language === language),
    422, 'INVALID_LANGUAGE', 'Select the configured Python language.');
  requireThat(Buffer.byteLength(sourceCode) <= 32768, 422, 'VALIDATION_FAILED', 'Source exceeds 32 KiB.');
}

export async function ownedAttempt(db, user, id) {
  const attempt = await db.attempt.findFirst({
    where: {
      id: uuid(id), exercise: { lab: visibleLab(user) },
      ...(user.role === 'student'
        ? { studentId: user.id }
        : { student: { enrollments: { some: {} } } }),
    },
    include: { exercise: { include: { lab: { include: { course: true } } } } },
  });
  missing(attempt);
  if (user.role === 'teacher') {
    missing(await db.enrollment.findUnique({ where: {
      courseId_studentId: { courseId: attempt.exercise.lab.courseId, studentId: attempt.studentId },
    } }));
  }
  return attempt;
}
