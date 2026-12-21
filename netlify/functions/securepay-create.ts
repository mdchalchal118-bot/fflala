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

function resolveSafeCallbackUrl(rawUrl: unknown, fallback: string): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    const host = parsed.hostname.toLowerCase();
    const ok =
      host === 'fflala.top' ||
      host === 'www.fflala.top' ||
      host.endsWith('.netlify.app') ||
      host.endsWith('.pages.dev') ||
      host.endsWith('.workers.dev') ||
      host === 'localhost' ||
      host === '127.0.0.1';
    return ok ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

function deriveDefaultWebhookUrl(successUrl: string): string {
  try {
    const parsed = new URL(successUrl);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' || host === 'localhost' || host === '127.0.0.1') {
      return '';
    }
    return `${parsed.origin}/api/payments/securepay/webhook`;
  } catch {
    return '';
  }
}

function isSafeHttpUrl(val: unknown): val is string {
  if (typeof val !== 'string' || !val.trim()) return false;
  try {
    const parsed = new URL(val.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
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
      error: `SecurePay BD পেমেন্ট অনুরোধটি ব্লক হয়েছে (HTTP 403 · ${reason}${rayNote} · URL: ${endpoint})। অনুগ্রহ করে SecurePay BD সাপোর্ট/প্যানেলে ডোমেইন (fflala.top) বা সার্ভার IP হোয়াইটলিস্ট করুন অথবা ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
    };
  }

  if (res.status === 404) {
    return {
      blocker: 'Endpoint Not Found',
      error: `SecurePay BD API এন্ডপয়েন্ট পাওয়া যায়নি (HTTP 404 · URL: ${endpoint})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
    };
  }

  const label = htmlTitle || contentType || 'non-JSON response';
  return {
    blocker: blocker || label,
    cfRay: cfRay || undefined,
    error: `SecurePay BD থেকে JSON-এর বদলে অন্য রেসপন্স এসেছে (HTTP ${res.status} · ${label} · URL: ${endpoint})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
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
      body: JSON.stringify({
        ok: false,
        fallbackToManual: true,
        error: 'Invalid JSON request payload.',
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
        fallbackToManual: true,
        error:
          'Netlify Environment-এ SECUREPAY_API_KEY সেট করা নেই (HTTP 503)। Netlify → Site Settings → Environment Variables-এ SECUREPAY_API_KEY যোগ করে রিডিপ্লয় করুন।',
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
        error:
          'SecurePay BD Base URL সঠিক নয়। অনুগ্রহ করে https://pay.securepaybd.xyz ব্যবহার করুন।',
      }),
    };
  }

  const orderCode = String(input.orderCode || '').trim().slice(0, 64);
  const productName = String(input.productName || 'FF LALA HUB Order').trim().slice(0, 120);
  const cusName = String(input.customerName || input.cus_name || 'Player').trim().slice(0, 100);
  const uidOrGuild = String(input.gameUidOrGuildId || '').trim().slice(0, 64);
  const contactInfo = String(input.contactInfo || '').trim().slice(0, 160);
  const cusEmailRaw = String(input.cus_email || '').trim();
  const cusEmail = cusEmailRaw.includes('@')
    ? cusEmailRaw.slice(0, 160)
    : contactInfo.includes('@')
    ? contactInfo
    : 'orders@fflala.top';
  const cusPhone = String(input.cus_phone || (!contactInfo.includes('@') ? contactInfo : '') || '')
    .trim()
    .slice(0, 40);
  const currency = String(input.currency || 'BDT').trim().toUpperCase().slice(0, 10) || 'BDT';
  const amount = Number(input.amount);

  if (!orderCode || !Number.isFinite(amount) || amount <= 0) {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        fallbackToManual: false,
        error: 'সঠিক অর্ডার কোড এবং পেমেন্ট পরিমাণ (BDT) পাওয়া যায়নি।',
      }),
    };
  }

  const defaultSuccess = `https://fflala.top/track-order?code=${encodeURIComponent(orderCode)}&sp_status=success`;
  const defaultCancel = `https://fflala.top/track-order?code=${encodeURIComponent(orderCode)}&sp_status=cancel`;
  const successUrl = resolveSafeCallbackUrl(input.success_url || input.redirectUrl, defaultSuccess);
  const cancelUrl = resolveSafeCallbackUrl(input.cancel_url || input.cancelUrl, defaultCancel);
  const webhookRaw = input.webhook_url || process.env.SECUREPAY_WEBHOOK_URL;
  const explicitWebhook =
    typeof webhookRaw === 'string' && webhookRaw.trim() && isSafeHttpUrl(webhookRaw)
      ? resolveSafeCallbackUrl(webhookRaw, '')
      : '';
  const webhookUrl = explicitWebhook || deriveDefaultWebhookUrl(successUrl);

  const endpoint = `${baseUrl}/api/create`;
  const payload: Record<string, unknown> = {
    amount,
    currency,
    cus_name: cusName,
    cus_email: cusEmail,
    ...(cusPhone ? { cus_phone: cusPhone } : {}),
    metadata: {
      order_code: orderCode,
      product_name: productName,
      uid_or_guild: uidOrGuild,
      brand: 'FF LALA HUB',
      domain: 'fflala.top',
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
    ...(webhookUrl ? { webhook_url: webhookUrl } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildSecurePayHeaders(apiKey),
      body: JSON.stringify(payload),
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
    const nested =
      parsed.data && typeof parsed.data === 'object'
        ? (parsed.data as Record<string, unknown>)
        : null;
    const paymentUrl = [
      parsed.payment_url,
      parsed.paymentUrl,
      parsed.checkout_url,
      parsed.redirect_url,
      nested?.payment_url,
      nested?.paymentUrl,
    ].find(isSafeHttpUrl);

    const statusOk =
      parsed.status === 1 || parsed.status === '1' || parsed.status === true;

    if (!res.ok || !statusOk || !paymentUrl) {
      const apiMsg =
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim()
          : typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : '';
      return {
        statusCode: res.ok ? 502 : res.status,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          ok: false,
          upstreamStatus: res.status,
          failedUrl: endpoint,
          fallbackToManual: true,
          error: apiMsg
            ? `SecurePay BD (HTTP ${res.status}): ${apiMsg}`
            : `SecurePay BD পেমেন্ট তৈরি হয়নি (HTTP ${res.status}, status: ${String(parsed.status ?? 'unknown')})।`,
        }),
      };
    }

    const transactionId = [
      parsed.transaction_id,
      parsed.transactionId,
      parsed.invoice_id,
      nested?.transaction_id,
      nested?.transactionId,
    ].find((c) => typeof c === 'string' && c.trim().length > 0);

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: true,
        status: 1,
        paymentUrl,
        payment_url: paymentUrl,
        transactionId: typeof transactionId === 'string' ? transactionId.trim() : undefined,
        invoiceId: typeof transactionId === 'string' ? transactionId.trim() : undefined,
      }),
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const msg = err instanceof Error ? err.message : String(err);
    return {
      statusCode: 504,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        ok: false,
        failedUrl: endpoint,
        fallbackToManual: true,
        error: isAbort
          ? 'SecurePay BD গেটওয়ে টাইমআউট হয়েছে (12s)।'
          : `SecurePay BD গেটওয়েতে সংযোগ ব্যর্থ: ${msg}`,
      }),
    };
  } finally {
    clearTimeout(timer);
  }
}
