import type React from 'react';
import { Platform, TurboModuleRegistry, type TextInputProps } from 'react-native';
import {
  CFEnvironment,
  CFNB,
  CFNBPayment,
  CFSession,
  CFUPI,
  CFUPIPayment,
  ElementCard,
  UPIMode,
} from 'cashfree-pg-api-contract';

export interface CashfreeCardHandle {
  doPayment: (cardInfo: ElementCard) => void;
  doPaymentWithPaymentSessionId: (cardInfo: ElementCard, cfSession: CFSession) => void;
}

export interface CashfreeCardComponentProps extends TextInputProps {
  cfSession: CFSession;
  cardListener: (response: string) => void;
}

export interface CashfreeErrorLike {
  getStatus?: () => string;
  getMessage?: () => string;
  getCode?: () => string;
  getType?: () => string;
}

export interface CashfreeSdkCallback {
  onVerify: (orderID: string) => void;
  onError: (error: CashfreeErrorLike, orderID: string) => void;
}

interface CashfreeNativeGatewayService {
  makePayment: (payment: CFUPIPayment | CFNBPayment) => void;
  doWebPayment: (session: CFSession) => void;
  getInstalledUpiApps: () => Promise<string>;
  setCallback: (cb: CashfreeSdkCallback) => void;
  removeCallback: () => void;
}

export interface CashfreeNativeSdkExports {
  CFPaymentGatewayService: CashfreeNativeGatewayService;
  CFCard: React.ForwardRefExoticComponent<
    CashfreeCardComponentProps & React.RefAttributes<CashfreeCardHandle>
  >;
}

let cachedSdk: CashfreeNativeSdkExports | null | undefined;

/**
 * Checks whether the native CashfreePgApi TurboModule is compiled into the current runtime.
 * Returns true in the standalone Android/iOS build (sutra-testing.apk / EAS build) and false
 * inside Expo Go or Web — preventing TurboModuleRegistry.getEnforcing crashes on startup.
 */
export function isCashfreeNativeSdkAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    const mod = TurboModuleRegistry.get('CashfreePgApi');
    return mod !== null && mod !== undefined;
  } catch {
    return false;
  }
}

export function getCashfreeNativeSdk(): CashfreeNativeSdkExports | null {
  if (cachedSdk !== undefined) return cachedSdk;
  if (!isCashfreeNativeSdkAvailable()) {
    cachedSdk = null;
    return null;
  }
  try {
    // Lazy require ONLY after confirming CashfreePgApi TurboModule exists in binary
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require('react-native-cashfree-pg-sdk') as CashfreeNativeSdkExports;
    cachedSdk = loaded;
    return cachedSdk;
  } catch {
    cachedSdk = null;
    return null;
  }
}

export function createCashfreeSession(
  paymentSessionId: string,
  orderId: string,
  env: 'SANDBOX' | 'PRODUCTION',
): CFSession {
  return new CFSession(
    paymentSessionId,
    orderId,
    env === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX,
  );
}

export function buildCashfreeElementCard(params: {
  cardHolderName: string;
  expiryMM: string;
  expiryYY: string;
  cvv: string;
  saveCard: boolean;
}): ElementCard {
  return new ElementCard(
    params.cardHolderName,
    params.expiryMM,
    params.expiryYY,
    params.cvv,
    params.saveCard,
  );
}

export async function fetchInstalledUpiAppsNative(): Promise<string> {
  const sdk = getCashfreeNativeSdk();
  if (!sdk || Platform.OS !== 'android') return '[]';
  try {
    return await sdk.CFPaymentGatewayService.getInstalledUpiApps();
  } catch {
    return '[]';
  }
}

export function launchCashfreeUpiIntent(session: CFSession, appPackage: string): void {
  const sdk = getCashfreeNativeSdk();
  if (!sdk) {
    throw new Error('Cashfree native SDK is unavailable in this runtime.');
  }
  const upi = new CFUPI(UPIMode.INTENT, appPackage);
  const payment = new CFUPIPayment(session, upi);
  sdk.CFPaymentGatewayService.makePayment(payment);
}

export function launchCashfreeUpiCollect(session: CFSession, upiVpa: string): void {
  const sdk = getCashfreeNativeSdk();
  if (!sdk) {
    throw new Error('Cashfree native SDK is unavailable in this runtime.');
  }
  const upi = new CFUPI(UPIMode.COLLECT, upiVpa);
  const payment = new CFUPIPayment(session, upi);
  sdk.CFPaymentGatewayService.makePayment(payment);
}

export function launchCashfreeNetbanking(session: CFSession, bankCode: string): void {
  const sdk = getCashfreeNativeSdk();
  if (!sdk) {
    throw new Error('Cashfree native SDK is unavailable in this runtime.');
  }
  const nb = new CFNB(bankCode);
  const payment = new CFNBPayment(session, nb);
  sdk.CFPaymentGatewayService.makePayment(payment);
}

export function launchCashfreeWebFallback(session: CFSession): void {
  const sdk = getCashfreeNativeSdk();
  if (!sdk) {
    throw new Error('Cashfree native SDK is unavailable in this runtime.');
  }
  sdk.CFPaymentGatewayService.doWebPayment(session);
}

export function registerCashfreeCallback(callback: CashfreeSdkCallback): boolean {
  const sdk = getCashfreeNativeSdk();
  if (!sdk) return false;
  sdk.CFPaymentGatewayService.removeCallback();
  sdk.CFPaymentGatewayService.setCallback(callback);
  return true;
}

export function unregisterCashfreeCallback(): void {
  const sdk = getCashfreeNativeSdk();
  if (!sdk) return;
  sdk.CFPaymentGatewayService.removeCallback();
}
