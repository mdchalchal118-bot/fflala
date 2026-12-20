interface CloudflareEnv {
  SECUREPAY_API_KEY?: string;
  SECUREPAY_BASE_URL?: string;
}

interface CloudflarePagesContext {
  request: Request;
  env: CloudflareEnv;
}

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export async function onRequestGet(context: CloudflarePagesContext): Promise<Response> {
  const configured = Boolean((context.env.SECUREPAY_API_KEY || '').trim());
  const baseUrl = (context.env.SECUREPAY_BASE_URL || 'https://pay.securepaybd.xyz')
    .trim()
    .replace(/\/+$/, '');

  return new Response(
    JSON.stringify({
      ok: true,
      service: 'securepay-proxy',
      runtime: 'cloudflare-pages',
      configured,
      baseUrl,
      endpoints: {
        create: `${baseUrl}/api/create`,
        verify: `${baseUrl}/api/verify`,
      },
    }),
    { status: 200, headers: JSON_HEADERS }
  );
}

export async function onRequest(context: CloudflarePagesContext): Promise<Response> {
  if (context.request.method === 'OPTIONS') return onRequestOptions();
  if (context.request.method === 'GET') return onRequestGet(context);
  return new Response(
    JSON.stringify({
      ok: false,
      error: `Method ${context.request.method} not allowed. Use GET.`,
    }),
    { status: 405, headers: JSON_HEADERS }
  );
}
