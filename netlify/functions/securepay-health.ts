interface NetlifyEventLike {
  httpMethod?: string;
}

interface NetlifyResponseLike {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function handler(event: NetlifyEventLike): Promise<NetlifyResponseLike> {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }
  const configured = Boolean((process.env.SECUREPAY_API_KEY || '').trim());
  const webhookSecretConfigured = Boolean((process.env.SECUREPAY_WEBHOOK_SECRET || '').trim());
  const baseUrl = (process.env.SECUREPAY_BASE_URL || 'https://pay.securepaybd.xyz')
    .trim()
    .replace(/\/+$/, '');

  return {
    statusCode: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify({
      ok: true,
      service: 'securepay-proxy',
      runtime: 'netlify-function',
      configured,
      webhookSecretConfigured,
      baseUrl,
      endpoints: {
        create: `${baseUrl}/api/create`,
        verify: `${baseUrl}/api/verify`,
        webhook: '/api/payments/securepay/webhook',
      },
    }),
  };
}
