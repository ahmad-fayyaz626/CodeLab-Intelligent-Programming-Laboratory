import { simulate } from './simulator.js';
import { lock } from './transactions.js';

const abandonmentMs = 30_000;

export async function processNextJob(db, runner = simulate) {
  const job = await db.$transaction(async (tx) => {
    await lock(tx, 'execution-worker');
    const stale = await tx.executionJob.findMany({
      where: { status: 'processing', updatedAt: { lt: new Date(Date.now() - abandonmentMs) } },
    });
    for (const item of stale) {
      await tx.executionJob.update({ where: { id: item.id }, data: {
        status: 'timed_out', failureCode: 'WORKER_TIMEOUT',
      } });
      await tx.submission.updateMany({ where: { attemptId: item.attemptId }, data: { status: 'failed' } });
    }
    if (await tx.executionJob.count({ where: { status: 'processing' } }) >= 2) return null;
    const next = await tx.executionJob.findFirst({
      where: { status: 'queued' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (!next) return null;
    return tx.executionJob.update({
      where: { id: next.id }, data: { status: 'processing' },
      include: { attempt: { include: { exercise: true } } },
    });
  });
  if (!job) return false;

  let result;
  try {
    result = await runner(job.attempt, job.payload);
  } catch {
    result = null;
  }
  await db.$transaction(async (tx) => {
    const terminal = result
      ? { status: 'completed', failureCode: null }
      : { status: 'failed', failureCode: 'EXECUTION_UNAVAILABLE' };
    const { count } = await tx.executionJob.updateMany({
      where: { id: job.id, status: 'processing' }, data: terminal,
    });
    if (!count) return;
    if (result) {
      await tx.attempt.update({ where: { id: job.attemptId }, data: { evaluation: result.evaluation } });
    }
    await tx.submission.updateMany({
      where: { attemptId: job.attemptId },
      data: result ? {
        status: 'evaluated', correct: result.evaluation.outcome === 'accepted',
        score: Math.round(job.attempt.exercise.marks * result.scoreRatio * 100) / 100,
      } : { status: 'failed' },
    });
  });
  return true;
}

export function startWorker(db, runner = simulate) {
  let busy = false;
  const interval = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await processNextJob(db, runner);
    } catch (error) {
      console.error('Execution worker database failure', error.code ?? error.name);
    } finally {
      busy = false;
    }
  }, 400);
  interval.unref();
  return () => clearInterval(interval);
}
