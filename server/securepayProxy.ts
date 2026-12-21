export type SecurePayApiMode = 'official';

export interface SecurePayProxyResponse {
  status: number;
  body: Record<string, unknown>;
}

const DEFAULT_BASE_URL = 'https://pay.securepaybd.xyz';
const ALLOWED_DEFAULT_HOSTS = new Set([
  'pay.securepaybd.xyz',
  'securepaybd.xyz',
  'www.securepaybd.xyz',
]);
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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
    process.env.SECUREPAY_BASE_URL && envBase
      ? envBase
      : typeof requestedBaseUrl === 'string' && requestedBaseUrl.trim()
      ? requestedBaseUrl.trim()
      : DEFAULT_BASE_URL;

  try {
    const parsed = new URL(candidateRaw);
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHost(parsed.hostname)) {
      return null;
    }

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
      host.endsWith('.pages.dev') ||
      host.endsWith('.workers.dev') ||
      host === 'localhost' ||
      host === '127.0.0.1';
    return isAllowed ? parsed.toString() : fallbackUrl;
  } catch {
    return fallbackUrl;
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

function getHeaderValue(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? String(v[0] || '').trim() : String(v || '').trim();
    }
  }
  return '';
}

function extractOrderCodeFromPayload(
  data: Record<string, unknown>,
  fallbackCode?: string
): string | undefined {
  const nested =
    data.data && typeof data.data === 'object' ? (data.data as Record<string, unknown>) : null;
  const meta =
    data.metadata && typeof data.metadata === 'object'
      ? (data.metadata as Record<string, unknown>)
      : null;
  const nestedMeta =
    nested?.metadata && typeof nested.metadata === 'object'
      ? (nested.metadata as Record<string, unknown>)
      : null;
  const candidates = [
    meta?.order_code,
    meta?.orderCode,
    nestedMeta?.order_code,
    nestedMeta?.orderCode,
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

function describeNonJsonUpstreamError(params: {
  endpoint: string;
  res: Response;
  rawBody: string;
  actionLabel: string;
}): { error: string; blocker?: string; cfRay?: string } {
  const { endpoint, res, rawBody, actionLabel } = params;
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
      error: `SecurePay BD ${actionLabel} অনুরোধটি ব্লক হয়েছে (HTTP 403 · ${reason}${rayNote} · URL: ${endpoint})। অনুগ্রহ করে SecurePay BD সাপোর্ট/প্যানেলে API endpoint বা ডোমেইন (` + 'fflala.top' + `) হোয়াইটলিস্ট করুন অথবা ম্যানুয়াল Instant Pay ব্যবহার করুন।`,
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
    nested?.payment_url,
    nested?.paymentUrl,
    nested?.checkout_url,
    nested?.redirect_url,
  ];
  return candidates.find(isSafeHttpUrl);
}

function extractTransactionId(data: Record<string, unknown>): string | undefined {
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
          'সার্ভার বা Netlify Environment-এ SECUREPAY_API_KEY সেট করা নেই (HTTP 503)। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।',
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
          'SecurePay BD Base URL সঠিক নয়। অফিসিয়াল URL https://pay.securepaybd.xyz ব্যবহার করুন।',
      },
    };
  }

  const orderCode = String(input.orderCode || '').trim().slice(0, 64);
  const productName = String(input.productName || 'FF LALA HUB Order').trim().slice(0, 120);
  const customerName = String(input.customerName || input.cus_name || 'Player')
    .trim()
    .slice(0, 100);
  const gameUidOrGuildId = String(input.gameUidOrGuildId || '').trim().slice(0, 64);
  const contactInfo = String(input.contactInfo || '').trim().slice(0, 160);
  const cusEmailRaw = String(input.cus_email || input.customerEmail || '').trim();
  const cusEmail = cusEmailRaw.includes('@')
    ? cusEmailRaw.slice(0, 160)
    : contactInfo.includes('@')
    ? contactInfo
    : 'orders@fflala.top';
  const cusPhone = String(
    input.cus_phone || input.customerPhone || (!contactInfo.includes('@') ? contactInfo : '') || ''
  )
    .trim()
    .slice(0, 40);
  const currency = String(input.currency || 'BDT').trim().toUpperCase().slice(0, 10) || 'BDT';
  const amount = Number(input.amount);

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

  const defaultSuccess = `https://fflala.top/track-order?code=${encodeURIComponent(orderCode)}&sp_status=success`;
  const defaultCancel = `https://fflala.top/track-order?code=${encodeURIComponent(orderCode)}&sp_status=cancel`;
  const successUrl = resolveSafeCallbackUrl(
    input.success_url || input.redirectUrl,
    defaultSuccess
  );
  const cancelUrl = resolveSafeCallbackUrl(input.cancel_url || input.cancelUrl, defaultCancel);
  const webhookUrlRaw = input.webhook_url || process.env.SECUREPAY_WEBHOOK_URL;
  const explicitWebhook =
    typeof webhookUrlRaw === 'string' && webhookUrlRaw.trim() && isSafeHttpUrl(webhookUrlRaw)
      ? resolveSafeCallbackUrl(webhookUrlRaw, '')
      : '';
  const webhookUrl = explicitWebhook || deriveDefaultWebhookUrl(successUrl);

  const endpoint = `${baseUrl}/api/create`;
  const payload: Record<string, unknown> = {
    amount,
    currency,
    cus_name: customerName,
    cus_email: cusEmail,
    ...(cusPhone ? { cus_phone: cusPhone } : {}),
    metadata: {
      order_code: orderCode,
      product_name: productName,
      uid_or_guild: gameUidOrGuildId,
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
      const diag = describeNonJsonUpstreamError({
        endpoint,
        res,
        rawBody,
        actionLabel: 'পেমেন্ট তৈরি',
      });
      return {
        status: res.status === 403 ? 403 : res.status === 404 ? 404 : 502,
        body: {
          ok: false,
          upstreamStatus: res.status,
          failedUrl: endpoint,
          blocker: diag.blocker,
          cfRay: diag.cfRay,
          fallbackToManual: true,
          error: diag.error,
        },
      };
    }

    const parsed = (await res.json()) as Record<string, unknown>;
    const paymentUrl = extractPaymentUrl(parsed);
    const officialSuccess =
      parsed.status === 1 || parsed.status === '1' || parsed.status === true;

    if (!res.ok || !officialSuccess || !paymentUrl) {
      const apiMsg =
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim()
          : typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : '';
      return {
        status: res.ok ? 502 : res.status,
        body: {
          ok: false,
          upstreamStatus: res.status,
          failedUrl: endpoint,
          fallbackToManual: true,
          error: apiMsg
            ? `SecurePay BD (${endpoint} · HTTP ${res.status}): ${apiMsg}`
            : `SecurePay BD পেমেন্ট তৈরি হয়নি (${endpoint} · HTTP ${res.status}, status: ${String(parsed.status ?? 'unknown')})।`,
        },
      };
    }

    const transactionId = extractTransactionId(parsed);
    return {
      status: 200,
      body: {
        ok: true,
        status: 1,
        paymentUrl,
        payment_url: paymentUrl,
        transactionId,
        invoiceId: transactionId,
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const msg = err instanceof Error ? err.message : String(err);
    return {
      status: 504,
      body: {
        ok: false,
        failedUrl: endpoint,
        fallbackToManual: true,
        error: isAbort
          ? `SecurePay BD গেটওয়ে টাইমআউট হয়েছে (${endpoint})। অনুগ্রহ করে ম্যানুয়াল Instant Pay ব্যবহার করুন।`
          : `SecurePay BD গেটওয়েতে সংযোগ করা যায়নি (${endpoint} · ${msg})।`,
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
        error: 'Invalid SecurePay BD Base URL. Use https://pay.securepaybd.xyz.',
      },
    };
  }

  const transactionId = String(
    input.transaction_id || input.transactionId || input.invoiceId || ''
  )
    .trim()
    .slice(0, 120);

  if (!transactionId) {
    return {
      status: 400,
      body: { ok: false, error: 'Missing transaction_id.' },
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
      const diag = describeNonJsonUpstreamError({
        endpoint,
        res,
        rawBody,
        actionLabel: 'পেমেন্ট যাচাই',
      });
      return {
        status: res.status === 403 ? 403 : res.status === 404 ? 404 : 502,
        body: {
          ok: false,
          upstreamStatus: res.status,
          failedUrl: endpoint,
          blocker: diag.blocker,
          cfRay: diag.cfRay,
          fallbackToManual: true,
          error: diag.error,
        },
      };
    }

    const parsed = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return {
        status: res.status,
        body: {
          ok: false,
          failedUrl: endpoint,
          fallbackToManual: true,
          error:
            typeof parsed.message === 'string' && parsed.message.trim()
              ? `SecurePay BD (${endpoint} · HTTP ${res.status}): ${parsed.message.trim()}`
              : `SecurePay BD verification failed (HTTP ${res.status}).`,
        },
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
    const resolvedOrderCode = extractOrderCodeFromPayload(
      parsed,
      typeof input.orderCode === 'string' ? input.orderCode : undefined
    );
    const expectedAmount = Number(input.expectedAmount);
    const amountMismatch =
      paid &&
      Number.isFinite(expectedAmount) &&
      expectedAmount > 0 &&
      (amount === undefined || amount + 0.01 < expectedAmount);

    return {
      status: 200,
      body: {
        ok: true,
        paid: paid && !amountMismatch,
        status: statusRaw || 'PENDING',
        transactionId: verifiedTrxId || undefined,
        transaction_id: verifiedTrxId || undefined,
        orderCode: resolvedOrderCode,
        amount,
        currency: currency || 'BDT',
        ...(amountMismatch ? { amountMismatch: true } : {}),
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      status: 504,
      body: {
        ok: false,
        failedUrl: endpoint,
        fallbackToManual: true,
        error: isAbort
          ? `SecurePay BD verify timeout (${endpoint}).`
          : `SecurePay BD verify network error (${endpoint}).`,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function handleSecurePayWebhook(
  input: Record<string, unknown>,
  headers: Record<string, string | string[] | undefined>,
  queryOrderCode?: string
): Promise<SecurePayProxyResponse> {
  const configuredSecret = (process.env.SECUREPAY_WEBHOOK_SECRET || '').trim();
  if (configuredSecret) {
    const authHeader = getHeaderValue(headers, 'authorization');
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const candidates = [
      getHeaderValue(headers, 'x-webhook-secret'),
      getHeaderValue(headers, 'x-securepay-secret'),
      getHeaderValue(headers, 'x-securepay-signature'),
      getHeaderValue(headers, 'x-api-key'),
      bearerToken,
    ].filter(Boolean);
    const matched = candidates.some((c) => timingSafeEqualStr(c, configuredSecret));
    if (!matched) {
      return {
        status: 401,
        body: {
          ok: false,
          received: false,
          verified: false,
          error: 'Unauthorized webhook request.',
        },
      };
    }
  }

  const transactionId = extractTransactionId(input);
  const orderCode = extractOrderCodeFromPayload(input, queryOrderCode);

  if (!transactionId) {
    return {
      status: 400,
      body: {
        ok: false,
        received: true,
        verified: false,
        orderCode,
        error: 'Missing transaction_id in webhook payload.',
      },
    };
  }

  // NEVER trust incoming webhook status alone — always verify server-side with SecurePay BD
  const verifyRes = await handleSecurePayVerify({
    transaction_id: transactionId,
    orderCode,
    baseUrl: input.baseUrl,
  });

  if (verifyRes.status !== 200 || !verifyRes.body.ok) {
    return {
      status: verifyRes.status >= 500 ? 502 : 200,
      body: {
        ok: false,
        received: true,
        verified: false,
        paid: false,
        orderCode,
        transaction_id: transactionId,
        error: verifyRes.body.error || 'Unable to verify webhook transaction with SecurePay BD.',
      },
    };
  }

  const paid = Boolean(verifyRes.body.paid) && String(verifyRes.body.status || '') === 'COMPLETED';
  return {
    status: 200,
    body: {
      ok: true,
      received: true,
      verified: paid,
      paid,
      status: verifyRes.body.status,
      transactionId: verifyRes.body.transactionId,
      transaction_id: verifyRes.body.transaction_id,
      orderCode: (verifyRes.body.orderCode as string | undefined) || orderCode,
      amount: verifyRes.body.amount,
      currency: verifyRes.body.currency,
    },
  };
}

