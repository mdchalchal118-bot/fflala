export type SecurePayApiMode = 'v1' | 'checkout_v2';

export interface SecurePayProxyResponse {
  status: number;
  body: Record<string, unknown>;
}

const DEFAULT_BASE_URL = 'https://securepaybd.xyz';
const ALLOWED_DEFAULT_HOSTS = new Set(['securepaybd.xyz', 'www.securepaybd.xyz']);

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

export function resolveSafeGatewayBaseUrl(requestedBaseUrl?: unknown): string | null {
  const envBase = (process.env.SECUREPAY_BASE_URL || DEFAULT_BASE_URL).trim();
  const candidateRaw =
    typeof requestedBaseUrl === 'string' && requestedBaseUrl.trim()
      ? requestedBaseUrl.trim()
      : envBase;

  try {
    const parsed = new URL(candidateRaw);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLocalHost(parsed.hostname)) return null;

    const allowedHosts = new Set(ALLOWED_DEFAULT_HOSTS);
    try {
      const envParsed = new URL(envBase);
      if (envParsed.protocol === 'https:' && !isPrivateOrLocalHost(envParsed.hostname)) {
        allowedHosts.add(envParsed.hostname.toLowerCase());
      }
    } catch {
      // ignore invalid env override
    }

    if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolveSafeCallbackUrl(rawUrl: unknown, fallbackUrl: string): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallbackUrl;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallbackUrl;
    const host = parsed.hostname.toLowerCase();
    const isAllowed =
      host === 'fflala.top' ||
      host === 'www.fflala.top' ||
      host.endsWith('.netlify.app') ||
      host === 'localhost' ||
      host === '127.0.0.1';
    return isAllowed ? parsed.toString() : fallbackUrl;
  } catch {
    return fallbackUrl;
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

function extractPaymentUrl(data: Record<string, unknown>): string | undefined {
  const nested =
    data.data && typeof data.data === 'object' ? (data.data as Record<string, unknown>) : null;
  const candidates = [
    data.payment_url,
    data.paymentUrl,
    data.checkout_url,
    data.redirect_url,
    data.url,
    nested?.payment_url,
    nested?.paymentUrl,
    nested?.checkout_url,
    nested?.redirect_url,
    nested?.url,
  ];
  return candidates.find(isSafeHttpUrl);
}

function extractInvoiceId(data: Record<string, unknown>): string | undefined {
  const nested =
    data.data && typeof data.data === 'object' ? (data.data as Record<string, unknown>) : null;
  const candidates = [
    data.invoice_id,
    data.invoiceId,
    data.payment_id,
    data.paymentId,
    data.session_id,
    nested?.invoice_id,
    nested?.invoiceId,
    nested?.payment_id,
  ];
  const found = candidates.find((c) => typeof c === 'string' && c.trim().length > 0);
  return typeof found === 'string' ? found.trim() : undefined;
}

export async function handleSecurePayCreate(
  input: Record<string, unknown>
): Promise<SecurePayProxyResponse> {
  const apiKey = (process.env.SECUREPAY_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        fallbackToManual: true,
        error:
          'সার্ভারে SecurePay BD API Key এখনো কনফিগার করা হয়নি। অনুগ্রহ করে ম্যানুয়াল Instant Pay দিয়ে অর্ডার করুন।',
      },
    };
  }

  const baseUrl = resolveSafeGatewayBaseUrl(input.baseUrl);
  if (!baseUrl) {
    return {
      status: 400,
      body: {
        ok: false,
        fallbackToManual: true,
        error:
          'SecurePay BD Gateway URL অনুমোদিত নয় বা সঠিক নয়। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।',
      },
    };
  }

  const orderCode = String(input.orderCode || '').trim().slice(0, 64);
  const productName = String(input.productName || 'FF LALA HUB Order').trim().slice(0, 120);
  const customerName = String(input.customerName || 'Player').trim().slice(0, 100);
  const gameUidOrGuildId = String(input.gameUidOrGuildId || '').trim().slice(0, 64);
  const contactInfo = String(input.contactInfo || '').trim().slice(0, 160);
  const currency = String(input.currency || 'BDT').trim().toUpperCase().slice(0, 10) || 'BDT';
  const amount = Number(input.amount);
  const apiMode: SecurePayApiMode =
    input.apiMode === 'checkout_v2' ? 'checkout_v2' : 'v1';

  if (!orderCode || !Number.isFinite(amount) || amount <= 0) {
    return {
      status: 400,
      body: {
        ok: false,
        fallbackToManual: false,
        error: 'সঠিক অর্ডার কোড এবং পেমেন্ট পরিমাণ (BDT) পাওয়া যায়নি।',
      },
    };
  }

  const defaultReturn = `https://fflala.top/track-order?code=${encodeURIComponent(orderCode)}&sp_status=success`;
  const defaultCancel = `https://fflala.top/track-order?code=${encodeURIComponent(orderCode)}&sp_status=cancel`;
  const redirectUrl = resolveSafeCallbackUrl(input.redirectUrl, defaultReturn);
  const cancelUrl = resolveSafeCallbackUrl(input.cancelUrl, defaultCancel);

  const endpoint =
    apiMode === 'checkout_v2'
      ? `${baseUrl}/api/checkout-v2`
      : `${baseUrl}/api/v1/payment/create`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (apiMode === 'checkout_v2') {
    headers['RT-UDDOKTAPAY-API-KEY'] = apiKey;
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }

  const payload =
    apiMode === 'checkout_v2'
      ? {
          full_name: customerName,
          email: contactInfo.includes('@') ? contactInfo : 'orders@fflala.top',
          amount: String(amount),
          metadata: {
            order_code: orderCode,
            product_name: productName,
            uid_or_guild: gameUidOrGuildId,
            brand: 'FF LALA HUB',
            domain: 'fflala.top',
            currency,
          },
          redirect_url: redirectUrl,
          cancel_url: cancelUrl,
          return_type: 'GET',
        }
      : {
          api_key: apiKey,
          amount,
          currency,
          order_id: orderCode,
          customer_name: customerName,
          customer_email: contactInfo.includes('@') ? contactInfo : 'orders@fflala.top',
          description: `${productName} (UID/Guild: ${gameUidOrGuildId || 'N/A'})`,
          site_name: 'FF LALA HUB',
          domain: 'fflala.top',
          success_url: redirectUrl,
          cancel_url: cancelUrl,
          metadata: {
            order_code: orderCode,
            product_name: productName,
            uid_or_guild: gameUidOrGuildId,
          },
        };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const rawText = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return {
        status: 502,
        body: {
          ok: false,
          fallbackToManual: true,
          error:
            'SecurePay BD থেকে সঠিক রেসপন্স পাওয়া যায়নি। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।',
        },
      };
    }

    const paymentUrl = extractPaymentUrl(parsed);
    if (!res.ok || !paymentUrl) {
      return {
        status: res.ok ? 502 : res.status,
        body: {
          ok: false,
          fallbackToManual: true,
          error:
            typeof parsed.message === 'string' && parsed.message.trim()
              ? parsed.message.trim()
              : 'SecurePay BD পেমেন্ট সেশন তৈরি করা যায়নি। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।',
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        paymentUrl,
        invoiceId: extractInvoiceId(parsed),
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 504,
      body: {
        ok: false,
        fallbackToManual: true,
        error: isAbort
          ? 'SecurePay BD গেটওয়ে টাইমআউট হয়েছে। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।'
          : 'SecurePay BD গেটওয়েতে সংযোগ করা যায়নি। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleSecurePayVerify(
  input: Record<string, unknown>
): Promise<SecurePayProxyResponse> {
  const apiKey = (process.env.SECUREPAY_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        fallbackToManual: true,
        error: 'SecurePay BD API Key is not configured on the server.',
      },
    };
  }

  const baseUrl = resolveSafeGatewayBaseUrl(input.baseUrl);
  if (!baseUrl) {
    return {
      status: 400,
      body: {
        ok: false,
        fallbackToManual: true,
        error: 'Invalid SecurePay BD gateway URL.',
      },
    };
  }

  const invoiceId = String(input.invoiceId || '').trim().slice(0, 120);
  const orderCode = String(input.orderCode || '').trim().slice(0, 64);
  const apiMode: SecurePayApiMode =
    input.apiMode === 'checkout_v2' ? 'checkout_v2' : 'v1';

  if (!invoiceId && !orderCode) {
    return {
      status: 400,
      body: { ok: false, error: 'Missing invoiceId or orderCode.' },
    };
  }

  const endpoint =
    apiMode === 'checkout_v2'
      ? `${baseUrl}/api/verify-payment`
      : `${baseUrl}/api/v1/payment/verify`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (apiMode === 'checkout_v2') {
    headers['RT-UDDOKTAPAY-API-KEY'] = apiKey;
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }

  const payload =
    apiMode === 'checkout_v2'
      ? { invoice_id: invoiceId || orderCode }
      : { invoice_id: invoiceId, order_id: orderCode };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const parsed = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        status: res.status,
        body: {
          ok: false,
          error:
            typeof parsed.message === 'string'
              ? parsed.message
              : 'SecurePay BD verification failed.',
        },
      };
    }

    const nested =
      parsed.data && typeof parsed.data === 'object'
        ? (parsed.data as Record<string, unknown>)
        : null;
    const statusRaw = String(parsed.status || nested?.status || '').toUpperCase();
    const paid =
      statusRaw === 'COMPLETED' || statusRaw === 'PAID' || statusRaw === 'SUCCESS';
    const trxId = String(
      parsed.transaction_id || nested?.transaction_id || parsed.trx_id || ''
    ).trim();
    const amount = Number(parsed.amount ?? nested?.amount ?? 0);

    return {
      status: 200,
      body: {
        ok: true,
        paid,
        status: statusRaw || 'UNKNOWN',
        transactionId: trxId || undefined,
        amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
      },
    };
  } catch {
    return {
      status: 504,
      body: { ok: false, fallbackToManual: true, error: 'SecurePay BD verify timeout.' },
    };
  } finally {
    clearTimeout(timer);
  }
}
