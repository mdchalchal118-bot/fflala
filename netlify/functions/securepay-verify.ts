interface NetlifyEventLike {
  httpMethod?: string;
  body?: string | null;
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
  'Access-Control-Allow-Headers': 'Content-Type, API-KEY',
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

function buildSecurePayHeaders(apiKey: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
    'User-Agent': BROWSER_USER_AGENT,
    Origin: 'https://fflala.top',
    Referer: 'https://fflala.top/',
    'Cache-Control': 'no-cache',
    'API-KEY': apiKey,
  };
}

function extractHtmlTitle(html: string): string {
  const match = /<title[^>]*>([^<]{1,120})<\/title>/i.exec(html);
  if (!match) return '';
  return match[1].replace(/\s+/g, ' ').trim().slice(0, 80);
}

function describeNonJsonUpstreamError(
  endpoint: string,
  res: Response,
  rawBody: string
): { error: string; blocker?: string; cfRay?: string } {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const cfRay = (res.headers.get('cf-ray') || '').trim();
  const lowerBody = rawBody.toLowerCase();
  const htmlTitle = extractHtmlTitle(rawBody);

  let blocker = '';
  if (
    lowerBody.includes('just a moment') ||
    lowerBody.includes('cf-browser-verification') ||
    lowerBody.includes('attention required') ||
    lowerBody.includes('cloudflare') ||
    cfRay
  ) {
    blocker = 'Cloudflare / WAF Security Block';
  } else if (lowerBody.includes('imunify360')) {
    blocker = 'Imunify360 WAF Block';
  } else if (lowerBody.includes('mod_security') || lowerBody.includes('modsecurity')) {
    blocker = 'ModSecurity WAF Block';
  } else if (lowerBody.includes('access denied') || lowerBody.includes('forbidden')) {
    blocker = 'Server Access Denied / Forbidden';
  }

  if (res.status === 403) {
    const reason = blocker || htmlTitle || 'Access blocked by gateway firewall/WAF';
    const rayNote = cfRay ? ` · Ray: ${cfRay}` : '';
    return {
      blocker: reason,
      cfRay: cfRay || undefined,
      error: `SecurePay BD পেমেন্ট যাচাই ব্লক হয়েছে (HTTP 403 · ${reason}${rayNote} · URL: ${endpoint})।`,
    };
  }

  if (res.status === 404) {
    return {
      blocker: 'Endpoint Not Found',
      error: `SecurePay BD ভেরিফাই এন্ডপয়েন্ট পাওয়া যায়নি (HTTP 404): ${endpoint}`,
    };
  }

  const label = htmlTitle || contentType || 'non-JSON response';
  return {
    blocker: blocker || label,
    cfRay: cfRay || undefined,
    error: `SecurePay BD ভেরিফাই থেকে JSON-এর বদলে অন্য রেসপন্স এসেছে (HTTP ${res.status} · ${label} · URL: ${endpoint})`,
  };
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
        fallbackToManual: true,
        error: `Method ${event.httpMethod || 'UNKNOWN'} not allowed. Use POST.`,
      }),
    };
  }

  let input: Record<string, unknown> = {};
  try {
    input = event.body ? (JSON.parse(event.body) as Record<string, unknown>) : {};
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, fallbackToManual: true, error: 'Invalid JSON payload.' }),
    };
  }

  const apiKey = (process.env.SECUREPAY_API_KEY || '').trim();
  if (!apiKey) {
    return {
      statusCode: 503,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        fallbackToManual: true,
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
        fallbackToManual: true,
        error: 'Invalid SecurePay BD Base URL.',
      }),
    };
  }

  const transactionId = String(
    input.transaction_id || input.transactionId || input.invoiceId || ''
  )
    .trim()
    .slice(0, 120);

  if (!transactionId) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: false, error: 'Missing transaction_id.' }),
    };
  }

  const endpoint = `${baseUrl}/api/verify`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildSecurePayHeaders(apiKey),
      body: JSON.stringify({ transaction_id: transactionId }),
      signal: controller.signal,
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      res.status === 404 ||
      contentType.includes('text/html') ||
      !contentType.includes('application/json')
    ) {
      const rawBody = await res.text().catch(() => '');
      const diag = describeNonJsonUpstreamError(endpoint, res, rawBody);
      return {
        statusCode: res.status === 403 ? 403 : res.status === 404 ? 404 : 502,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          upstreamStatus: res.status,
          failedUrl: endpoint,
          blocker: diag.blocker,
          cfRay: diag.cfRay,
          fallbackToManual: true,
          error: diag.error,
        }),
      };
    }

    const parsed = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return {
        statusCode: res.status,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          upstreamStatus: res.status,
          failedUrl: endpoint,
          fallbackToManual: true,
          error:
            typeof parsed.message === 'string' && parsed.message.trim()
              ? `SecurePay BD (HTTP ${res.status}): ${parsed.message.trim()}`
              : `SecurePay BD verification failed (HTTP ${res.status}).`,
        }),
      };
    }

    const nested =
      parsed.data && typeof parsed.data === 'object'
        ? (parsed.data as Record<string, unknown>)
        : null;
    const statusRaw = String(parsed.status || nested?.status || '').trim().toUpperCase();
    const paid = statusRaw === 'COMPLETED';
    const verifiedTrxId = String(
      parsed.transaction_id ||
        parsed.transactionId ||
        nested?.transaction_id ||
        nested?.transactionId ||
        transactionId
    ).trim();
    const verifiedAmount = Number(parsed.amount ?? nested?.amount ?? 0);
    const amount = Number.isFinite(verifiedAmount) && verifiedAmount > 0 ? verifiedAmount : undefined;
    const currency = String(parsed.currency || nested?.currency || 'BDT')
      .trim()
      .toUpperCase()
      .slice(0, 10);
    const meta =
      parsed.metadata && typeof parsed.metadata === 'object'
        ? (parsed.metadata as Record<string, unknown>)
        : nested?.metadata && typeof nested.metadata === 'object'
        ? (nested.metadata as Record<string, unknown>)
        : null;
    const rawOrderCode = [
      meta?.order_code,
      meta?.orderCode,
      parsed.order_code,
      parsed.orderCode,
      nested?.order_code,
      nested?.orderCode,
      input.orderCode,
    ].find((c) => typeof c === 'string' && c.trim().length > 0);
    const orderCode =
      typeof rawOrderCode === 'string' ? rawOrderCode.trim().toUpperCase().slice(0, 64) : undefined;
    const expectedAmount = Number(input.expectedAmount);
    const amountMismatch =
      paid &&
      Number.isFinite(expectedAmount) &&
      expectedAmount > 0 &&
      (amount === undefined || amount + 0.01 < expectedAmount);

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: true,
        paid: paid && !amountMismatch,
        status: statusRaw || 'PENDING',
        transactionId: verifiedTrxId || undefined,
        transaction_id: verifiedTrxId || undefined,
        orderCode,
        amount,
        currency: currency || 'BDT',
        ...(amountMismatch ? { amountMismatch: true } : {}),
      }),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      statusCode: 504,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        failedUrl: endpoint,
        fallbackToManual: true,
        error: isAbort ? 'SecurePay BD verify timeout.' : 'SecurePay BD verify network error.',
      }),
    };
  } finally {
    clearTimeout(timer);
  }
}
