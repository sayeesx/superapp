/**
 * Pure, deterministic helpers for Cashfree Element / Seamless Checkout UI.
 * Zero native dependencies so all validation, BIN parsing, and UPI app ranking
 * logic can be exhaustively unit-tested under Node/Vitest.
 */

export type CashfreeMethodTab = 'UPI' | 'CARD' | 'NETBANKING';

export interface ParsedCashfreeCardMeta {
  network: 'VISA' | 'MASTERCARD' | 'RUPAY' | 'AMEX' | 'DINERS' | 'UNKNOWN';
  networkLabel: string;
  luhnValid: boolean;
  lastFour: string;
  cardLength: number;
  maxLength: number;
  cvvLength: number;
  bankName: string | null;
  cardType: string | null;
}

export interface InstalledUpiApp {
  appName: string;
  appPackage: string;
  shortLabel: string;
  accentColor: string;
  accentBg: string;
}

export interface NetbankingBankOption {
  code: string;
  name: string;
  shortCode: string;
  accent: string;
  sandboxOnly?: boolean;
}

export const CASHFREE_NETBANKING_BANKS: readonly NetbankingBankOption[] = [
  { code: '3333', name: 'Cashfree Test Bank', shortCode: 'TEST', accent: '#0D8D5C', sandboxOnly: true },
  { code: '3021', name: 'HDFC Bank', shortCode: 'HDFC', accent: '#004C8F' },
  { code: '3022', name: 'ICICI Bank', shortCode: 'ICICI', accent: '#B02A30' },
  { code: '3044', name: 'State Bank of India', shortCode: 'SBI', accent: '#1D4ED8' },
  { code: '3003', name: 'Axis Bank', shortCode: 'AXIS', accent: '#97144D' },
  { code: '3032', name: 'Kotak Mahindra', shortCode: 'KOTAK', accent: '#DC2626' },
];

/** Official public Cashfree Sandbox test inputs (from Cashfree developer docs; never contains secrets). */
export const CASHFREE_SANDBOX_HINTS = {
  upiSuccess: 'testsuccess@gocash',
  upiFailure: 'testfailure@gocash',
  cardVisaDisplay: '4706 1312 1121 2123',
  cardExpiry: '03 / 28',
  cardCvv: '123',
  otp: '111000',
  testBankCode: '3333',
} as const;

export function normalizeCardNetwork(
  rawScheme?: string | null,
): {
  network: ParsedCashfreeCardMeta['network'];
  label: string;
  gradient: readonly [string, string, string];
} {
  const s = (rawScheme || '').trim().toLowerCase();
  if (s.includes('visa')) {
    return { network: 'VISA', label: 'VISA', gradient: ['#0F2557', '#1E3A8A', '#1D4ED8'] };
  }
  if (s.includes('master')) {
    return { network: 'MASTERCARD', label: 'Mastercard', gradient: ['#1F1B24', '#3B1D2A', '#7C2D12'] };
  }
  if (s.includes('rupay')) {
    return { network: 'RUPAY', label: 'RuPay', gradient: ['#0C3B2E', '#0F5C44', '#0D8D5C'] };
  }
  if (s.includes('amex') || s.includes('american')) {
    return { network: 'AMEX', label: 'AMEX', gradient: ['#0C4A6E', '#0369A1', '#0284C7'] };
  }
  if (s.includes('diners')) {
    return { network: 'DINERS', label: 'Diners', gradient: ['#1E293B', '#334155', '#475569'] };
  }
  return { network: 'UNKNOWN', label: 'CARD', gradient: ['#111827', '#1F2937', '#334155'] };
}

export function parseCardListenerPayload(rawJson: string): ParsedCashfreeCardMeta {
  const fallback: ParsedCashfreeCardMeta = {
    network: 'UNKNOWN',
    networkLabel: 'CARD',
    luhnValid: false,
    lastFour: '',
    cardLength: 0,
    maxLength: 16,
    cvvLength: 3,
    bankName: null,
    cardType: null,
  };

  if (!rawJson) return fallback;
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const binInfo =
      parsed['card_bin_info'] && typeof parsed['card_bin_info'] === 'object'
        ? (parsed['card_bin_info'] as Record<string, unknown>)
        : null;
    const validation =
      parsed['input_validation'] && typeof parsed['input_validation'] === 'object'
        ? (parsed['input_validation'] as Record<string, unknown>)
        : null;

    const schemeRaw =
      typeof parsed['card_network'] === 'string'
        ? parsed['card_network']
        : typeof binInfo?.['scheme'] === 'string'
          ? binInfo['scheme']
          : '';
    const norm = normalizeCardNetwork(schemeRaw);

    const cardLength =
      typeof parsed['card_length'] === 'number' && Number.isFinite(parsed['card_length'])
        ? Math.max(0, Math.floor(parsed['card_length']))
        : 0;
    const maxLength =
      typeof validation?.['max_input_length'] === 'number' && validation['max_input_length'] >= 14
        ? validation['max_input_length']
        : norm.network === 'AMEX'
          ? 15
          : norm.network === 'DINERS'
            ? 14
            : 16;
    const cvvLength =
      typeof validation?.['cvv_length'] === 'number' &&
      (validation['cvv_length'] === 3 || validation['cvv_length'] === 4)
        ? validation['cvv_length']
        : norm.network === 'AMEX'
          ? 4
          : 3;

    const lastFourRaw = typeof parsed['last_four_digit'] === 'string' ? parsed['last_four_digit'] : '';
    const lastFour = lastFourRaw.replace(/\D/g, '').slice(-4);
    const luhnValid = parsed['luhn_check_info'] === 'SUCCESS' && cardLength >= 13;

    const bankName =
      typeof binInfo?.['card_bank_name'] === 'string' && binInfo['card_bank_name'].trim().length > 0
        ? binInfo['card_bank_name'].trim()
        : null;
    const cardType =
      typeof binInfo?.['card_type'] === 'string' && binInfo['card_type'].trim().length > 0
        ? binInfo['card_type'].trim()
        : null;

    return {
      network: norm.network,
      networkLabel: norm.label,
      luhnValid,
      lastFour,
      cardLength,
      maxLength,
      cvvLength,
      bankName,
      cardType,
    };
  } catch {
    return fallback;
  }
}

const KNOWN_UPI_APP_PRIORITY: Array<{
  match: RegExp;
  shortLabel: string;
  accentColor: string;
  accentBg: string;
  rank: number;
}> = [
  { match: /paisa|gpay|google/i, shortLabel: 'GPay', accentColor: '#1A73E8', accentBg: '#EFF6FF', rank: 1 },
  { match: /phonepe/i, shortLabel: 'PhonePe', accentColor: '#5F259F', accentBg: '#F5F3FF', rank: 2 },
  { match: /paytm/i, shortLabel: 'Paytm', accentColor: '#00BAF2', accentBg: '#ECFEFF', rank: 3 },
  { match: /bhim|upi/i, shortLabel: 'BHIM', accentColor: '#0F766E', accentBg: '#F0FDFA', rank: 4 },
  { match: /cred/i, shortLabel: 'CRED', accentColor: '#111827', accentBg: '#F1F5F9', rank: 5 },
  { match: /amazon/i, shortLabel: 'Amazon Pay', accentColor: '#C2410C', accentBg: '#FFF7ED', rank: 6 },
];

export function parseInstalledUpiApps(rawJson: string): InstalledUpiApp[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const ranked: Array<{ app: InstalledUpiApp; rank: number }> = [];

    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const appName = typeof obj['appName'] === 'string' ? obj['appName'].trim() : '';
      const appPackage =
        typeof obj['appPackage'] === 'string'
          ? obj['appPackage'].trim()
          : typeof obj['id'] === 'string'
            ? obj['id'].trim()
            : '';
      if (!appName || !appPackage || seen.has(appPackage)) continue;
      seen.add(appPackage);

      const matched = KNOWN_UPI_APP_PRIORITY.find(
        (rule) => rule.match.test(appPackage) || rule.match.test(appName),
      );
      ranked.push({
        rank: matched?.rank ?? 50,
        app: {
          appName,
          appPackage,
          shortLabel: matched?.shortLabel ?? appName.slice(0, 12),
          accentColor: matched?.accentColor ?? '#0F172A',
          accentBg: matched?.accentBg ?? '#F8FAFC',
        },
      });
    }

    ranked.sort((a, b) => a.rank - b.rank || a.app.appName.localeCompare(b.app.appName));
    return ranked.map((r) => r.app);
  } catch {
    return [];
  }
}

export function formatExpiryInput(raw: string): { display: string; mm: string; yy: string } {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return { display: '', mm: '', yy: '' };
  let mm = digits.slice(0, 2);
  if (digits.length === 1 && Number(digits[0]) > 1) {
    mm = `0${digits[0]}`;
  }
  const yy = digits.length > 2 ? digits.slice(2, 4) : '';
  const display = yy.length > 0 ? `${mm}/${yy}` : mm;
  return { display, mm, yy };
}

export function validateExpiryMMYY(
  mm: string,
  yy: string,
  now: Date = new Date(),
): { valid: boolean; error?: string } {
  if (!/^\d{2}$/.test(mm) || !/^\d{2}$/.test(yy)) {
    return { valid: false, error: 'Enter expiry as MM/YY' };
  }
  const month = Number(mm);
  if (month < 1 || month > 12) {
    return { valid: false, error: 'Month must be 01–12' };
  }
  const fullYear = 2000 + Number(yy);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (fullYear < currentYear || (fullYear === currentYear && month < currentMonth)) {
    return { valid: false, error: 'Card has expired' };
  }
  return { valid: true };
}

export function validateUpiVpa(vpa: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = vpa.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Enter your UPI ID (e.g. name@okaxis)' };
  }
  if (!/^[a-z0-9._-]{2,64}@[a-z]{2,32}$/.test(normalized)) {
    return { valid: false, normalized, error: 'Enter a valid UPI ID (e.g. arjun@okhdfcbank)' };
  }
  return { valid: true, normalized };
}

export function validateCardHolderName(name: string): { valid: boolean; trimmed: string; error?: string } {
  const trimmed = name.trim();
  if (trimmed.length < 2 || !/^[a-zA-Z][a-zA-Z\s.'-]{1,60}$/.test(trimmed)) {
    return { valid: false, trimmed, error: 'Enter cardholder name as on card' };
  }
  return { valid: true, trimmed };
}

export function validateCvv(cvv: string, requiredLength = 3): { valid: boolean; error?: string } {
  const digits = cvv.replace(/\D/g, '');
  if (digits.length !== requiredLength) {
    return { valid: false, error: `Enter ${requiredLength}-digit CVV` };
  }
  return { valid: true };
}

export function getBanksForEnvironment(env: 'SANDBOX' | 'PRODUCTION'): NetbankingBankOption[] {
  if (env === 'PRODUCTION') {
    return CASHFREE_NETBANKING_BANKS.filter((b) => !b.sandboxOnly);
  }
  return [...CASHFREE_NETBANKING_BANKS];
}
