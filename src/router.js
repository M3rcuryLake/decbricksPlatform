import { sendJson } from './lib/http.js';

/**
 * Tiny method + path router with summ param segments. I know nothing about.
 * Routes are matched in order, so register static paths before parameterized ones.
 */
export function createRouter(routes) {
  const compiled = routes.map((route) => ({ ...route, ...compile(route.pattern) }));

  return async function route(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost');

    for (const entry of compiled) {
      if (entry.method !== req.method) continue;
      const match = entry.regex.exec(url.pathname);
      if (!match) continue;

      const params = {};
      entry.keys.forEach((key, index) => {
        const raw = match[index + 1];
        try {
          params[key] = decodeURIComponent(raw);
        } catch {
          params[key] = raw;
        }
      });
      return entry.handler(req, res, { params, url });
    }

    sendJson(res, 404, { error: { code: 'not_found', message: 'Route not found.' } });
  };
}

function compile(pattern) {
  const keys = [];
  const normalized = pattern.replace(/\/+$/, '') || '/';
  if (normalized === '/') return { regex: /^\/$/, keys };

  const source = normalized
    .slice(1)
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        keys.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');

  return { regex: new RegExp(`^/${source}$`), keys };
}
