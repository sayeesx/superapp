import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatExpiryInput,
  getBanksForEnvironment,
  parseCardListenerPayload,
  parseInstalledUpiApps,
  validateCardHolderName,
  validateCvv,
  validateExpiryMMYY,
  validateUpiVpa,
} from '../cashfreeCheckoutHelpers';

const MOBILE_ROOT = resolve(__dirname, '../../..');

describe('cashfreeCheckoutHelpers — Element SDK parsing & validation', () => {
  it('parses Cashfree <CFCard> cardListener payloads for Visa, Amex, and malformed inputs', () => {
    const visa = parseCardListenerPayload(
      JSON.stringify({
        card_network: 'visa',
        luhn_check_info: 'SUCCESS',
        last_four_digit: '2123',
        card_length: 16,
        card_bin_info: { card_bank_name: 'HDFC BANK', card_type: 'DEBIT' },
        input_validation: { max_input_length: 16, cvv_length: 3 },
      }),
    );
    expect(visa.network).toBe('VISA');
    expect(visa.luhnValid).toBe(true);
    expect(visa.lastFour).toBe('2123');
    expect(visa.cvvLength).toBe(3);
    expect(visa.bankName).toBe('HDFC BANK');

    const amex = parseCardListenerPayload(
      JSON.stringify({
        card_network: 'amex',
        luhn_check_info: 'SUCCESS',
        last_four_digit: '1004',
        card_length: 15,
        input_validation: { max_input_length: 15, cvv_length: 4 },
      }),
    );
    expect(amex.network).toBe('AMEX');
    expect(amex.maxLength).toBe(15);
    expect(amex.cvvLength).toBe(4);
    expect(amex.luhnValid).toBe(true);

    const shortFail = parseCardListenerPayload(
      JSON.stringify({ luhn_check_info: 'FAIL', card_length: 6 }),
    );
    expect(shortFail.luhnValid).toBe(false);

    const broken = parseCardListenerPayload('{not-json');
    expect(broken.network).toBe('UNKNOWN');
    expect(broken.luhnValid).toBe(false);
  });

  it('ranks and deduplicates installed Android UPI apps cleanly', () => {
    const raw = JSON.stringify([
      { appName: 'Random Bank UPI', appPackage: 'com.random.upi' },
      { appName: 'PhonePe', appPackage: 'com.phonepe.app' },
      { appName: 'Google Pay', appPackage: 'com.google.android.apps.nbu.paisa.user' },
      { appName: 'PhonePe Dup', appPackage: 'com.phonepe.app' },
      { appName: 'Paytm', appPackage: 'net.one97.paytm' },
    ]);
    const apps = parseInstalledUpiApps(raw);
    expect(apps).toHaveLength(4);
    expect(apps[0]?.shortLabel).toBe('GPay');
    expect(apps[1]?.shortLabel).toBe('PhonePe');
    expect(apps[2]?.shortLabel).toBe('Paytm');
    expect(apps[3]?.appPackage).toBe('com.random.upi');
    expect(parseInstalledUpiApps('bad')).toEqual([]);
  });

  it('formats and validates expiry MM/YY, UPI VPA, holder name, and CVV', () => {
    expect(formatExpiryInput('3')).toEqual({ display: '03', mm: '03', yy: '' });
    expect(formatExpiryInput('0328')).toEqual({ display: '03/28', mm: '03', yy: '28' });

    const fixedNow = new Date('2026-12-18T12:00:00Z');
    expect(validateExpiryMMYY('12', '26', fixedNow).valid).toBe(true);
    expect(validateExpiryMMYY('03', '28', fixedNow).valid).toBe(true);
    expect(validateExpiryMMYY('11', '26', fixedNow).valid).toBe(false);
    expect(validateExpiryMMYY('13', '28', fixedNow).valid).toBe(false);

    expect(validateUpiVpa('testsuccess@gocash').valid).toBe(true);
    expect(validateUpiVpa('Arjun.Menon@okHDFCbank').normalized).toBe('arjun.menon@okhdfcbank');
    expect(validateUpiVpa('invalid-vpa').valid).toBe(false);

    expect(validateCardHolderName('Arjun Menon').valid).toBe(true);
    expect(validateCardHolderName('A').valid).toBe(false);

    expect(validateCvv('123', 3).valid).toBe(true);
    expect(validateCvv('12', 3).valid).toBe(false);
    expect(validateCvv('1234', 4).valid).toBe(true);
  });

  it('shows Cashfree Test Bank 3333 only in SANDBOX and hides it in PRODUCTION', () => {
    const sbx = getBanksForEnvironment('SANDBOX');
    const prod = getBanksForEnvironment('PRODUCTION');
    expect(sbx.some((b) => b.code === '3333')).toBe(true);
    expect(prod.some((b) => b.code === '3333')).toBe(false);
    expect(prod.some((b) => b.code === '3021')).toBe(true);
  });
});

describe('Cashfree mobile security & UI guardrails', () => {
  function walkTs(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.expo' || entry.name === 'android') continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walkTs(full, out);
      else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.spec.ts')) out.push(full);
    }
    return out;
  }

  it('contains zero Cashfree secrets, zero client-side sandbox-authorize bypasses, and zero static native SDK crashes', () => {
    const files = walkTs(MOBILE_ROOT);
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      expect(src, `${file} must NEVER contain Cashfree secret key`).not.toMatch(/cfsk_/i);
      expect(src, `${file} must NEVER contain Duffel API token`).not.toMatch(/duffel_(test|live)_/i);
      expect(src, `${file} must NEVER contain TMDB JWT bearer token`).not.toMatch(/eyJhbGciOiJIUzI1NiJ9\.[a-zA-Z0-9_-]+\./);
      expect(src, `${file} must NEVER contain x-client-secret`).not.toContain('x-client-secret');
      expect(src, `${file} must NEVER contain hardcoded Cashfree sandbox App ID`).not.toMatch(
        /\bTEST[0-9a-f]{16,}\b/i,
      );
      expect(src, `${file} must not call legacy sandbox-authorize`).not.toContain('sandbox-authorize');
      expect(src, `${file} must not statically import react-native-cashfree-pg-sdk`).not.toMatch(
        /^\s*import\s+.*from\s+['"]react-native-cashfree-pg-sdk['"]/m,
      );
    }

    const bridgeSrc = readFileSync(resolve(MOBILE_ROOT, 'src/lib/cashfreeBridge.ts'), 'utf8');
    expect(bridgeSrc).toContain("TurboModuleRegistry.get('CashfreePgApi')");
  });

  it('enforces zero drop shadows in SutraCashfreeCheckoutModal and KochiMetroScreen', () => {
    for (const rel of [
      'src/components/SutraCashfreeCheckoutModal.tsx',
      'src/screens/KochiMetroScreen.tsx',
    ]) {
      const src = readFileSync(resolve(MOBILE_ROOT, rel), 'utf8');
      expect(src, `${rel} shadowOpacity`).not.toMatch(/shadowOpacity\s*:/);
      expect(src, `${rel} shadowRadius`).not.toMatch(/shadowRadius\s*:/);
      expect(src, `${rel} shadowOffset`).not.toMatch(/shadowOffset\s*:/);
      expect(src, `${rel} boxShadow`).not.toMatch(/boxShadow\s*:/);
      expect(src, `${rel} textShadow`).not.toMatch(/textShadow/);
      expect(src.match(/elevation\s*:\s*[1-9]/), `${rel} elevation`).toBeNull();
    }
  });
});
