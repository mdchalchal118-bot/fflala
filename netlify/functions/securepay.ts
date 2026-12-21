import { handler as createHandler } from './securepay-create.ts';
import { handler as verifyHandler } from './securepay-verify.ts';
import { handler as webhookHandler } from './securepay-webhook.ts';
import { handler as healthHandler } from './securepay-health.ts';

interface NetlifyEventLike {
  httpMethod?: string;
  path?: string;
  rawUrl?: string;
  body?: string | null;
  headers?: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
}

export async function handler(event: NetlifyEventLike) {
  const reqPath = String(event.path || event.rawUrl || '').toLowerCase();
  if (event.httpMethod === 'GET' || reqPath.endsWith('/health')) {
    return healthHandler(event);
  }
  if (reqPath.endsWith('/webhook')) {
    return webhookHandler(event);
  }
  if (reqPath.endsWith('/verify')) {
    return verifyHandler(event);
  }
  return createHandler(event);
}
