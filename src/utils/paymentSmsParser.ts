import type { PaymentSmsProvider } from '../types';

export interface ParsedPaymentSms {
  provider: PaymentSmsProvider;
  trxId: string;
  amount: number;
  senderNumber?: string;
  rawMessage: string;
  receivedAt?: string;
}

/**
 * Normalizes a Transaction ID / reference for reliable comparison.
 * Handles cases where a user pastes either just the TrxID or a short phrase containing "TrxID: XYZ".
 */
export function normalizeTrxId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  const labelMatch = trimmed.match(
    /(?:trx\s*id|txn\s*id|transaction\s*id|txnid|trxid|tid|ref(?:erence)?)[\s:#-]*([a-zA-Z0-9]{6,32})/i
  );
  if (labelMatch?.[1]) {
    return labelMatch[1].toUpperCase();
  }

  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
}

/**
 * Computes a deterministic 64-char hex SHA-256 hash of `TRXID|AMOUNT`
 * so public verification can look up exact TrxID + Amount pairs without exposing SMS records.
 */
export async function computePaymentClaimHash(
  rawTrxId: string,
  amount: number
): Promise<string> {
  const cleanTrx = normalizeTrxId(rawTrxId);
  const normalizedAmount = Number(amount).toFixed(2);
  const payload = `${cleanTrx}|${normalizedAmount}`;

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Fallback pure-JS SHA-256 in case SubtleCrypto is unavailable
  return sha256HexFallback(payload);
}

function sha256HexFallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate += 1) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter += 1;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i += 1) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i += 1) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }

    for (let i = 0; i < 8; i += 1) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i += 1) {
    for (let j = 3; j + 1; j -= 1) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function detectSmsProvider(text: string): PaymentSmsProvider {
  const lower = text.toLowerCase();
  if (lower.includes('bkash')) return 'bKash';
  if (lower.includes('nagad')) return 'Nagad';
  if (lower.includes('rocket') || lower.includes('dbbl')) return 'Rocket';
  return 'Other';
}

/**
 * Parses raw bKash / Nagad / Rocket confirmation SMS messages.
 * Supports pasting one SMS or multiple SMS blocks separated by blank lines or lines starting with "You have received"/"Cash In"/"Money Received".
 */
export function parsePaymentSmsText(rawInput: string): ParsedPaymentSms[] {
  const cleaned = rawInput.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  // Split by blank lines first; if single block has multiple TrxIDs on separate lines, split by lines
  const blocks = cleaned
    .split(/\n{2,}/)
    .flatMap((chunk) => {
      const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length <= 1) return [chunk.trim()];
      const trxLines = lines.filter((l) => /(?:trx|txn|tid|tk|bdt)/i.test(l));
      // If each line looks like a separate complete SMS, parse per line
      if (trxLines.length > 1 && lines.every((l) => /(?:trx|txn|tid)/i.test(l))) {
        return lines;
      }
      return [lines.join(' ')];
    })
    .filter(Boolean);

  const results: ParsedPaymentSms[] = [];

  for (const block of blocks) {
    const trxMatch = block.match(
      /(?:trx\s*id|txn\s*id|transaction\s*id|txnid|trxid|tid)[\s:#.-]*([A-Z0-9]{6,28})/i
    );
    const amountMatch =
      block.match(/(?:received|cash\s*in|payment|amount|tk\.?|bdt)[\s:of]*(?:tk\.?|bdt)?\s*([\d,]+(?:\.\d{1,2})?)/i) ||
      block.match(/(?:tk\.?|bdt)\s*([\d,]+(?:\.\d{1,2})?)/i);

    if (!trxMatch?.[1] || !amountMatch?.[1]) continue;

    const amount = Number(amountMatch[1].replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const senderMatch = block.match(/(?:from|sender|a\/c|account)\s*[:#-]?\s*(01\d{9}|\+8801\d{9})/i);
    const dateMatch = block.match(/(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}(?:\s+\d{1,2}:\d{2}(?:\s*[ap]m)?)?)/i);

    results.push({
      provider: detectSmsProvider(block),
      trxId: trxMatch[1].toUpperCase(),
      amount: Math.round(amount * 100) / 100,
      senderNumber: senderMatch?.[1] || undefined,
      rawMessage: block.slice(0, 500),
      receivedAt: dateMatch?.[1] || undefined,
    });
  }

  return results;
}
