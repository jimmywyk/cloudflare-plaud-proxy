import { Env } from './types';

const AUTH_HEADER = 'x-api-key';

export function authenticate(request: Request, env: Env): Response | null {
  const apiKey = request.headers.get(AUTH_HEADER);

  if (!apiKey || apiKey !== env.PROXY_API_KEY) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized — invalid or missing X-API-Key header' }),
      {
        status: 401,
        headers: {
          'content-type': 'application/json',
          ...corsHeaders(),
        },
      },
    );
  }

  return null;
}

export function corsHeaders(): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'access-control-allow-headers': 'Content-Type, X-API-Key, Authorization',
    'access-control-max-age': '86400',
  };
}
