import {
  handleSecurePayCreate,
  handleSecurePayVerify,
} from '../../server/securepayProxy.ts';

interface NetlifyEventLike {
  httpMethod?: string;
  path?: string;
  rawUrl?: string;
  body?: string | null;
}

interface NetlifyResponseLike {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

export async function handler(event: NetlifyEventLike): Promise<NetlifyResponseLike> {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, error: 'Method not allowed.' }),
    };
  }

  let parsedBody: Record<string, unknown> = {};
  try {
    parsedBody = event.body ? (JSON.parse(event.body) as Record<string, unknown>) : {};
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, fallbackToManual: true, error: 'Invalid JSON payload.' }),
    };
  }

  const reqPath = String(event.path || event.rawUrl || '').toLowerCase();
  const result = reqPath.endsWith('/verify')
    ? await handleSecurePayVerify(parsedBody)
    : await handleSecurePayCreate(parsedBody);

  return {
    statusCode: result.status,
    headers: JSON_HEADERS,
    body: JSON.stringify(result.body),
  };
}
