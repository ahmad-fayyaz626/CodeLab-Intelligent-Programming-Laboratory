import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';
import { z } from 'zod';

export const contract = YAML.parse(readFileSync(new URL('../../openapi.yaml', import.meta.url), 'utf8'));

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

export function requireThat(condition, status, code, message) {
  if (!condition) throw new ApiError(status, code, message);
}

export const missing = (condition) =>
  requireThat(condition, 404, 'RESOURCE_NOT_FOUND', 'This resource could not be found.');
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
export const ack = (res) => ok(res, { message: 'Done.' });

function validator(schema) {
  if (schema.$ref) return validator(contract.components.schemas[schema.$ref.split('/').at(-1)]);
  if (schema.anyOf) return z.union(schema.anyOf.map(validator));
  if (schema.enum) return z.enum(schema.enum);
  switch (schema.type) {
    case 'null': return z.null();
    case 'boolean': return z.boolean();
    case 'integer':
    case 'number': {
      let number = z.number().finite();
      if (schema.type === 'integer') number = number.int();
      if (schema.minimum !== undefined) number = number.min(schema.minimum);
      if (schema.maximum !== undefined) number = number.max(schema.maximum);
      if (schema.exclusiveMinimum !== undefined) number = number.gt(schema.exclusiveMinimum);
      return number;
    }
    case 'array': return z.array(validator(schema.items));
    case 'object': {
      const fields = Object.entries(schema.properties).map(([field, definition]) => {
        const value = validator(definition);
        return [field, schema.required?.includes(field) ? value : value.optional()];
      });
      return z.object(Object.fromEntries(fields)).strict();
    }
    case 'string': {
      let value = z.string();
      if (schema.format === 'uuid') value = value.uuid();
      if (schema.format === 'email') value = value.email();
      if (schema.format === 'date-time') value = value.datetime({ offset: true });
      if (schema.minLength !== undefined) value = value.min(schema.minLength);
      if (schema.maxLength !== undefined) value = value.max(schema.maxLength);
      if (schema.pattern) value = value.regex(new RegExp(schema.pattern));
      return value;
    }
    default: throw new Error('Unsupported request schema');
  }
}

export function parse(schema, value) {
  const result = validator({ $ref: schema }).safeParse(value);
  requireThat(result.success, 400, 'INVALID_REQUEST', 'Check the supplied fields.');
  return result.data;
}

export function body(schema) {
  return (req, _res, next) => {
    req.body = parse(schema, req.body);
    next();
  };
}

export function uuid(value) {
  missing(z.string().uuid().safeParse(value).success);
  return value;
}

export function pagination(req) {
  const params = z.object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  }).safeParse(req.query);
  requireThat(params.success, 400, 'INVALID_REQUEST', 'Invalid pagination.');
  const { page, pageSize } = params.data;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export async function list(req, model, query, map = (row) => row) {
  const { skip, take, page, pageSize } = pagination(req);
  const [rows, total] = await Promise.all([
    model.findMany({ ...query, skip, take }),
    model.count({ where: query.where }),
  ]);
  return { items: rows.map(map), page, pageSize, total };
}

export const newest = [{ createdAt: 'desc' }, { id: 'desc' }];

export function errorResponse(error, req, res, next) {
  if (res.headersSent) return next(error);
  const requestId = req.id || randomUUID();
  if (error.type === 'entity.parse.failed') {
    error = new ApiError(400, 'INVALID_JSON', 'Send valid JSON.');
  } else if (error.type === 'entity.too.large') {
    error = new ApiError(400, 'INVALID_REQUEST', 'Request is too large.');
  }
  if (!(error instanceof ApiError)) {
    console.error({ requestId, error: error.name, code: error.code });
    error = new ApiError(500, 'INTERNAL_ERROR', 'The request could not be completed.');
  }
  res.status(error.status).json({
    success: false,
    error: { code: error.code, message: error.message, requestId, details: error.details },
  });
}
