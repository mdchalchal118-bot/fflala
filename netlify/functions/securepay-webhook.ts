interface NetlifyEventLike {
  httpMethod?: string;
  body?: string | null;
  headers?: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined> | null;
}

interface NetlifyResponseLike {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const DEFAULT_BASE_URL = 'https://pay.securepaybd.xyz';
const ALLOWED_DEFAULT_HOSTS = new Set([
  'pay.securepaybd.xyz',
  'securepaybd.xyz',
  'www.securepaybd.xyz',
]);
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'Content-Type, API-KEY, Authorization, X-Webhook-Secret, X-SecurePay-Secret, X-SecurePay-Signature',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '169.254.169.254'
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function resolveSafeBaseUrl(requested?: unknown): string | null {
  const envBase = (process.env.SECUREPAY_BASE_URL || DEFAULT_BASE_URL).trim();
  const candidate =
    process.env.SECUREPAY_BASE_URL && envBase
      ? envBase
      : typeof requested === 'string' && requested.trim()
      ? requested.trim()
      : DEFAULT_BASE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHost(parsed.hostname)) return null;
    const allowed = new Set(ALLOWED_DEFAULT_HOSTS);
    try {
      const envParsed = new URL(envBase);
      if (envParsed.protocol === 'https:' && !isPrivateOrLocalHost(envParsed.hostname)) {
        allowed.add(envParsed.hostname.toLowerCase());
      }
    } catch {
      // ignore invalid env URL
    }
    if (!allowed.has(parsed.hostname.toLowerCase())) return null;
    if (
      parsed.hostname.toLowerCase() === 'securepaybd.xyz' ||
      parsed.hostname.toLowerCase() === 'www.securepaybd.xyz'
    ) {
      return DEFAULT_BASE_URL;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function getHeader(headers: Record<string, string | undefined> | undefined, name: string): string {
  if (!headers) return '';
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && typeof v === 'string') {
      return v.trim();
    }
  }
  return '';
}

function extractTransactionId(data: Record<string, unknown>): string {
  const nested =
    data.data && typeof data.data === 'object' ? (data.data as Record<string, unknown>) : null;
  const candidates = [
    data.transaction_id,
    data.transactionId,
    data.trx_id,
    data.invoice_id,
    data.invoiceId,
    nested?.transaction_id,
    nested?.transactionId,
    nested?.trx_id,
    nested?.invoice_id,
  ];
  const found = candidates.find((c) => typeof c === 'string' && c.trim().length > 0);
  return typeof found === 'string' ? found.trim().slice(0, 120) : '';
}

function extractOrderCode(data: Record<string, unknown>, fallbackCode?: string): string | undefined {
  const nested =
    data.data && typeof data.data === 'object' ? (data.data as Record<string, unknown>) : null;
  const meta =
    data.metadata && typeof data.metadata === 'object'
      ? (data.metadata as Record<string, unknown>)
      : nested?.metadata && typeof nested.metadata === 'object'
      ? (nested.metadata as Record<string, unknown>)
      : null;
  const candidates = [
    meta?.order_code,
    meta?.orderCode,
    data.order_code,
    data.orderCode,
    data.order_id,
    data.orderId,
    nested?.order_code,
    nested?.orderCode,
    nested?.order_id,
    fallbackCode,
  ];
  const found = candidates.find((c) => typeof c === 'string' && c.trim().length > 0);
  return typeof found === 'string' ? found.trim().toUpperCase().slice(0, 64) : undefined;
}

export async function handler(event: NetlifyEventLike): Promise<NetlifyResponseLike> {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        received: false,
        error: `Method ${event.httpMethod || 'UNKNOWN'} not allowed. Use POST.`,
      }),
    };
  }

  const configuredSecret = (process.env.SECUREPAY_WEBHOOK_SECRET || '').trim();
  if (configuredSecret) {
    const authHeader = getHeader(event.headers, 'authorization');
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const candidates = [
      getHeader(event.headers, 'x-webhook-secret'),
      getHeader(event.headers, 'x-securepay-secret'),
      getHeader(event.headers, 'x-securepay-signature'),
      getHeader(event.headers, 'x-api-key'),
      bearer,
    ].filter(Boolean);
    if (!candidates.some((c) => timingSafeEqualStr(c, configuredSecret))) {
      return {
        statusCode: 401,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          received: false,
          verified: false,
          error: 'Unauthorized webhook request.',
        }),
      };
    }
  }

  let input: Record<string, unknown> = {};
  try {
    input = event.body ? (JSON.parse(event.body) as Record<string, unknown>) : {};
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        received: true,
        verified: false,
        error: 'Invalid JSON webhook payload.',
      }),
    };
  }

  const queryCode =
    event.queryStringParameters?.code || event.queryStringParameters?.order_code || undefined;
  const transactionId = extractTransactionId(input);
  const orderCode = extractOrderCode(input, queryCode);

  if (!transactionId) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        received: true,
        verified: false,
        orderCode,
        error: 'Missing transaction_id in webhook payload.',
      }),
    };
  }

  const apiKey = (process.env.SECUREPAY_API_KEY || '').trim();
  if (!apiKey) {
    return {
      statusCode: 503,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        received: true,
        verified: false,
        orderCode,
        transaction_id: transactionId,
        error: 'SECUREPAY_API_KEY is not configured in Netlify Environment Variables.',
      }),
    };
  }

  const baseUrl = resolveSafeBaseUrl(input.baseUrl);
  if (!baseUrl) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        received: true,
        verified: false,
        error: 'Invalid SecurePay BD Base URL.',
      }),
    };
  }

  // Always verify server-side with SecurePay BD — never trust incoming webhook status alone
  const endpoint = `${baseUrl}/api/verify`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
        'User-Agent': BROWSER_USER_AGENT,
        Origin: 'https://fflala.top',
        Referer: 'https://fflala.top/',
        'Cache-Control': 'no-cache',
        'API-KEY': apiKey,
      },
      body: JSON.stringify({ transaction_id: transactionId }),
      signal: controller.signal,
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        statusCode: res.status >= 500 ? 502 : 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          received: true,
          verified: false,
          paid: false,
          upstreamStatus: res.status,
          orderCode,
          transaction_id: transactionId,
          error: `Non-JSON verification response from SecurePay BD (HTTP ${res.status}).`,
        }),
      };
    }

    const parsed = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return {
        statusCode: res.status >= 500 ? 502 : 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          received: true,
          verified: false,
          paid: false,
          upstreamStatus: res.status,
          orderCode,
          transaction_id: transactionId,
          error:
            typeof parsed.message === 'string' && parsed.message.trim()
              ? parsed.message.trim()
              : `Verification failed (HTTP ${res.status}).`,
        }),
      };
    }

    const nested =
      parsed.data && typeof parsed.data === 'object'
        ? (parsed.data as Record<string, unknown>)
        : null;
    const statusRaw = String(parsed.status || nested?.status || '').trim().toUpperCase();
    const paid = statusRaw === 'COMPLETED';
    const verifiedTrxId = extractTransactionId(parsed) || transactionId;
    const verifiedOrderCode = extractOrderCode(parsed, orderCode);
    const verifiedAmount = Number(parsed.amount ?? nested?.amount ?? 0);
    const amount = Number.isFinite(verifiedAmount) && verifiedAmount > 0 ? verifiedAmount : undefined;
    const currency = String(parsed.currency || nested?.currency || 'BDT')
      .trim()
      .toUpperCase()
      .slice(0, 10);

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: true,
        received: true,
        verified: paid,
        paid,
        status: statusRaw || 'PENDING',
        transactionId: verifiedTrxId,
        transaction_id: verifiedTrxId,
        orderCode: verifiedOrderCode,
        amount,
        currency: currency || 'BDT',
      }),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      statusCode: 502,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        received: true,
        verified: false,
        paid: false,
        orderCode,
        transaction_id: transactionId,
        error: isAbort ? 'SecurePay BD verify timeout.' : 'SecurePay BD verify network error.',
      }),
    };
  } finally {
    clearTimeout(timer);
  }
}
