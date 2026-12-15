import { digest, requireThat } from './http.js';

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

export async function lock(tx, scope) {
  // A transaction-scoped PostgreSQL lock also coordinates separate app processes.
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${scope}, 0))`;
}

export async function once(db, req, operation, run) {
  const key = req.get('idempotency-key');
  requireThat(key && key.length >= 8 && key.length <= 128, 400, 'INVALID_REQUEST', 'A valid Idempotency-Key is required.');
  const studentId = req.user.id;
  const identity = { studentId, operation, key };
  const fingerprint = digest(JSON.stringify(canonical({ body: req.body, params: req.params })));
  return db.$transaction(async (tx) => {
    await lock(tx, 'student:' + studentId);
    const previous = await tx.idempotency.findUnique({ where: { studentId_operation_key: identity } });
    if (previous) {
      requireThat(previous.fingerprint === fingerprint, 409, 'IDEMPOTENCY_CONFLICT', 'This key was used with different data.');
      return previous.response;
    }
    const response = JSON.parse(JSON.stringify(await run(tx)));
    await tx.idempotency.create({ data: { ...identity, fingerprint, response } });
    return response;
  }, { timeout: 10000 });
}
