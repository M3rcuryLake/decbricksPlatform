// Origin-allowlisted CORS + API security headers for Supabase Edge Functions.

const DEFAULT_DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function parseOrigin(raw: string): string | null {
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return null;
  }
}

function buildAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const appUrl = Deno.env.get('APP_URL')?.trim();
  const extra = Deno.env.get('ALLOWED_ORIGINS')?.trim();

  const appOrigin = appUrl ? parseOrigin(appUrl) : null;
  if (appOrigin) allowed.add(appOrigin);

  if (extra) {
    for (const entry of extra.split(',')) {
      const origin = parseOrigin(entry);
      if (origin) allowed.add(origin);
    }
  }

  // Only include localhost dev origins when APP_URL is unset or points to localhost/127.0.0.1.
  const isLocal =
    !appOrigin ||
    appOrigin.startsWith('http://localhost:') ||
    appOrigin.startsWith('http://127.0.0.1:');
  if (isLocal) {
    for (const devOrigin of DEFAULT_DEV_ORIGINS) {
      allowed.add(devOrigin);
    }
  }

  return allowed;
}

const ALLOWED_ORIGINS = buildAllowedOrigins();

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

export function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get('origin')?.trim();
  const base: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    base['Access-Control-Allow-Origin'] = origin;
  }
  return base;
}

export function corsPreflight(req: Request): Response {
  const origin = req.headers.get('origin')?.trim();
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return new Response(null, { status: 403, headers: SECURITY_HEADERS });
  }
  return new Response(null, {
    status: 204,
    headers: { ...SECURITY_HEADERS, ...corsHeadersFor(req) },
  });
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      ...corsHeadersFor(req),
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}
