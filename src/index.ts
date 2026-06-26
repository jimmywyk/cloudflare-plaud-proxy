import { Env } from './types';
import { authenticate, corsHeaders } from './auth';
import { forwardToPlaud } from './plaud-client';

const PROXY_PREFIX = '/api/proxy';

const ROUTES: { method: string; path: string }[] = [
  { method: 'POST', path: '/api/proxy/files/upload/generate-presigned-urls' },
  { method: 'POST', path: '/api/proxy/files/upload/complete-upload' },
  { method: 'POST', path: '/api/proxy/ai/transcriptions/' },
  { method: 'GET', path: '/api/proxy/ai/transcriptions/:id' },
];

function matchRoute(url: URL): string | null {
  const pathname = url.pathname;

  if (pathname === '/api/health') {
    return pathname;
  }

  if (!pathname.startsWith(PROXY_PREFIX)) {
    return null;
  }

  const transcriptionIdPattern = /^\/api\/proxy\/ai\/transcriptions\/(.+)$/;
  const transcriptionIdMatch = pathname.match(transcriptionIdPattern);
  if (transcriptionIdMatch) {
    return pathname;
  }

  const exactMatch = ROUTES.find((r) => r.path === pathname && r.method !== 'GET');
  if (exactMatch) {
    return pathname;
  }

  return null;
}

function methodAllowed(method: string, pathname: string): boolean {
  if (pathname === '/api/health') {
    return method === 'GET';
  }

  if (pathname.startsWith('/api/proxy/files/upload/')) {
    return method === 'POST';
  }

  if (pathname.startsWith('/api/proxy/ai/transcriptions/')) {
    return method === 'GET' || method === 'POST';
  }

  return false;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method;

    if (method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(),
      });
    }

    const matchedPath = matchRoute(url);
    if (!matchedPath) {
      return new Response(
        JSON.stringify({ error: 'Not found', path: pathname, method }),
        {
          status: 404,
          headers: {
            'content-type': 'application/json',
            ...corsHeaders(),
          },
        },
      );
    }

    if (pathname === '/api/health') {
      return new Response(JSON.stringify({ status: 'ok' }), {
        headers: {
          'content-type': 'application/json',
          ...corsHeaders(),
        },
      });
    }

    const authError = authenticate(request, env);
    if (authError) {
      return authError;
    }

    if (!methodAllowed(method, pathname)) {
      return new Response(
        JSON.stringify({ error: 'Method not allowed', method, path: pathname }),
        {
          status: 405,
          headers: {
            'content-type': 'application/json',
            ...corsHeaders(),
          },
        },
      );
    }

    try {
      return await forwardToPlaud(request, pathname, env);
    } catch (err) {
      return new Response(
        JSON.stringify({
          error: 'Internal error',
          detail: err instanceof Error ? err.message : String(err),
          stack: err instanceof Error ? err.stack : undefined,
        }),
        {
          status: 500,
          headers: {
            'content-type': 'application/json',
            ...corsHeaders(),
          },
        },
      );
    }
  },
};
