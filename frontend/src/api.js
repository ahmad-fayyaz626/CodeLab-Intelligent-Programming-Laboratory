let csrfToken;

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    Object.assign(this, { code, status });
  }
}

async function request(path, { method = 'GET', body, key, token } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (key) headers.set('Idempotency-Key', key);
  if (token) headers.set('X-CSRF-Token', token);
  const response = await fetch('/api/v1' + path, {
    method, headers, credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new ApiError(result?.error?.message ?? 'CodeLab could not reach the service.',
      result?.error?.code, response.status);
  }
  return result.data;
}

export async function api(path, options = {}) {
  const needsToken = options.method && options.method !== 'GET' && !['/auth/login', '/auth/register'].includes(path);
  if (needsToken && !csrfToken) csrfToken = (await request('/auth/csrf')).csrfToken;
  const data = await request(path, { ...options, token: needsToken ? csrfToken : undefined });
  if (['/auth/login', '/auth/logout'].includes(path)) csrfToken = undefined;
  return data;
}

export const get = (path) => api(path);
export const post = (path, body, key) => api(path, { method: 'POST', body, key });
export const put = (path, body) => api(path, { method: 'PUT', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });

export async function all(path) {
  const separator = path.includes('?') ? '&' : '?';
  const items = [];
  for (let page = 1; ; page += 1) {
    const result = await get(path + separator + 'pageSize=100&page=' + page);
    items.push(...result.items);
    if (!result.items.length || items.length >= result.total) return items;
  }
}
