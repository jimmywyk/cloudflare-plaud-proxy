export interface Env {
  PROXY_API_KEY: string;
  PLAUD_CLIENT_ID: string;
  PLAUD_API_KEY: string;
  PLAUD_USER_ACCESS_TOKEN: string;
  PLAUD_BASE_URL: string;
}

export interface RouteMatch {
  proxyPath: string;
  targetPath: string;
  method: string;
}

export type AuthScheme = 'bearer' | 'client-headers';
