import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
import { startWorker } from './worker.js';
import { createJudge0Runner } from './judge0.js';

const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173';
const port = Number(process.env.PORT ?? 3001);
const db = new PrismaClient();
const runner = process.env.JUDGE0_URL
  ? await createJudge0Runner({ url: process.env.JUDGE0_URL, token: process.env.JUDGE0_TOKEN })
  : undefined;
await db.$connect();
const stopWorker = startWorker(db, runner);
const server = createApp(db, { origin, executionAvailable: Boolean(runner) }).listen(port, '127.0.0.1', () => {
  console.log('CodeLab API listening on 127.0.0.1:' + port);
});

function shutdown() {
  stopWorker();
  server.close(async () => {
    await db.$disconnect();
  });
  server.closeAllConnections();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
