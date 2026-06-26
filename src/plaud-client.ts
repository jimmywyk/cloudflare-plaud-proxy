import { Env, AuthScheme } from './types';
import { getBaseUrl, getAuthScheme } from './config';

function buildTargetUrl(proxyPath: string, env: Env): string {
  const base = getBaseUrl(env).replace(/\/+$/, '');
  const targetPath = proxyPath.replace(/^\/api\/proxy/, '/open/partner');
  return `${base}${targetPath}`;
}

function buildRequestHeaders(
  request: Request,
  scheme: AuthScheme,
  env: Env,
): Record<string, string> {
  const headers: Record<string, string> = {};
  const ignoredHeaders = new Set([
    'x-api-key',
    'host',
    'cf-ray',
    'cf-connecting-ip',
    'cf-worker',
    'x-forwarded-proto',
    'x-forwarded-for',
    'x-real-ip',
  ]);

  for (const [key, value] of request.headers.entries()) {
    if (!ignoredHeaders.has(key.toLowerCase())) {
      headers[key] = value;
    }
  }

  if (scheme === 'bearer') {
    headers['Authorization'] = `Bearer ${env.PLAUD_USER_ACCESS_TOKEN}`;
    delete headers['x-client-id'];
    delete headers['x-client-api-key'];
  } else if (scheme === 'client-headers') {
    headers['X-Client-Id'] = env.PLAUD_CLIENT_ID;
    headers['X-Client-Api-Key'] = env.PLAUD_API_KEY;
  }

  return headers;
}

function pickMethod(request: Request): string {
  return request.method;
}

function relayResponseHeaders(plaudResponse: Response): Record<string, string> {
  const headers: Record<string, string> = {};
  const allowedHeaders = [
    'content-type',
    'content-length',
    'etag',
    'cache-control',
    'x-request-id',
    'x-amz-request-id',
    'x-amz-id-2',
  ];

  for (const [key, value] of plaudResponse.headers.entries()) {
    if (allowedHeaders.includes(key.toLowerCase())) {
      headers[key] = value;
    }
  }

  return headers;
}

export async function forwardToPlaud(
  request: Request,
  proxyPath: string,
  env: Env,
): Promise<Response> {
  const targetUrl = buildTargetUrl(proxyPath, env);
  const scheme = getAuthScheme(proxyPath);
  const method = pickMethod(request);
  const headers = buildRequestHeaders(request, scheme, env);

  try {
    const upstream = await fetch(targetUrl, { method, headers });

    const responseHeaders: Record<string, string> = {
      ...relayResponseHeaders(upstream),
      'access-control-allow-origin': '*',
    };

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'Upstream request failed',
        detail: err instanceof Error ? err.message : String(err),
        name: err instanceof Error ? err.name : typeof err,
      }),
      {
        status: 502,
        headers: {
          'content-type': 'application/json',
          'access-control-allow-origin': '*',
        },
      },
    );
  }
}
