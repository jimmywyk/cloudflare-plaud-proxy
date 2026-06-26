import { Env } from './types';

export function getBaseUrl(env: Env): string {
  return env.PLAUD_BASE_URL || 'https://platform-us.plaud.ai/developer/api';
}

export function getAuthScheme(pathname: string): 'bearer' | 'client-headers' {
  if (pathname.startsWith('/api/proxy/files/upload/')) {
    return 'bearer';
  }
  if (pathname.startsWith('/api/proxy/ai/transcriptions')) {
    return 'client-headers';
  }
  return 'client-headers';
}
