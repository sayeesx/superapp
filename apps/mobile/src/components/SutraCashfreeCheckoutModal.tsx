import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Reanimated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import type { CFSession } from 'cashfree-pg-api-contract';
import { mobileApiRequest } from '../lib/api';
import {
  buildCashfreeElementCard,
  createCashfreeSession,
  fetchInstalledUpiAppsNative,
  getCashfreeNativeSdk,
  isCashfreeNativeSdkAvailable,
  launchCashfreeNetbanking,
  launchCashfreeUpiCollect,
  launchCashfreeUpiIntent,
  launchCashfreeWebFallback,
  registerCashfreeCallback,
  unregisterCashfreeCallback,
  type CashfreeCardHandle,
} from '../lib/cashfreeBridge';
import {
  CASHFREE_SANDBOX_HINTS,
  formatExpiryInput,
  getBanksForEnvironment,
  normalizeCardNetwork,
  parseCardListenerPayload,
  parseInstalledUpiApps,
  validateCardHolderName,
  validateCvv,
  validateExpiryMMYY,
  validateUpiVpa,
  type CashfreeMethodTab,
  type InstalledUpiApp,
  type ParsedCashfreeCardMeta,
} from '../lib/cashfreeCheckoutHelpers';
import { triggerImpactHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../lib/haptics';
import { useReducedMotion } from '../lib/useReducedMotion';
import { useResponsive } from '../lib/responsive';
import { useSessionStore } from '../store/session.store';

export interface CashfreeCheckoutSummaryLine {
  label: string;
  amountMinor: number;
}

export interface CashfreeCheckoutOrderRequest {
  /** Short title shown in the checkout header (e.g. "IndiGo 6E-412 • COK → BLR") */
  title: string;
  /** Subtitle (e.g. "Non-stop • Seat 14A • 1 Traveller") */
  subtitle: string;
  /** Provider/merchant display name */
  providerName: string;
  /** Category accent color for subtle theming */
  accentColor?: string;
  /** Expected total in minor units (paise) shown before server booking confirms exact total */
  previewAmountMinor: number;
  currency?: string;
  fareLines?: CashfreeCheckoutSummaryLine[];
  /**
   * Async factory called once the user is authenticated to create the server Booking
   * (server computes authoritative amountMinor — never trusts client price).
   */
  createServerBooking: () => Promise<{
    bookingId: string;
    clientReference: string;
    amountMinor: number;
    currency?: string;
  }>;
}

export interface CashfreeCheckoutVerifiedResult {
  bookingId: string;
  clientReference: string;
  bookingStatus: string;
  paymentStatus: string;
  pnrOrVoucherCode?: string | null;
  gatewayOrderRef: string;
  gatewayPaymentRef?: string | null;
  amountMinor: number;
  currency: string;
  refundId?: string;
  message?: string;
}

interface PaymentIntentApiResponse {
  idempotentReplay: boolean;
  paymentId: string;
  bookingId: string;
  gateway: string;
  gatewayMode: 'SANDBOX' | 'PRODUCTION' | string;
  cashfreeEnv?: 'SANDBOX' | 'PRODUCTION';
  paymentSessionId?: string;
  cfOrderId?: string;
  gatewayOrderRef: string;
  amountMinor: number;
  currency: string;
  status: string;
  notice?: string;
}

interface VerifyPaymentApiResponse {
  verified: boolean;
  idempotentReplay?: boolean;
  paymentStatus: string;
  bookingStatus: string;
  bookingId: string;
  clientReference?: string;
  providerBookingRef?: string | null;
  pnrOrVoucherCode?: string | null;
  gatewayPaymentRef?: string | null;
  refundId?: string;
  message?: string;
}

type CheckoutPhase =
  | 'NEED_AUTH'
  | 'PREPARING'
  | 'READY'
  | 'AUTHORIZING'
  | 'VERIFYING'
  | 'RECONCILING'
  | 'ERROR';

const METHOD_TABS: readonly { key: CashfreeMethodTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'UPI', label: 'UPI', icon: 'flash-outline' },
  { key: 'CARD', label: 'Card', icon: 'card-outline' },
  { key: 'NETBANKING', label: 'Netbanking', icon: 'business-outline' },
];

const EMPTY_CARD_META: ParsedCashfreeCardMeta = {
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

/**
 * Custom zero-shadow Sutra Payment Checkout Sheet powered by Cashfree Element / Seamless SDK
 * (`react-native-cashfree-pg-sdk@3.1.1` TurboModule + server-side Cashfree PG API v2025-01-01).
 *
 * Security invariants:
 * - Zero Cashfree secrets in client bundle; orders & verification happen strictly server-side.
 * - Native `<CFCard>` handles card PAN directly (zero raw PAN stored in React state).
 * - Never confirms booking on client SDK `onVerify` alone — always queries `/v1/payments/verify`.
 */
export function SutraCashfreeCheckoutModal({
  visible,
  order,
  onClose,
  onSuccess,
}: {
  visible: boolean;
  order: CashfreeCheckoutOrderRequest | null;
  onClose: () => void;
  onSuccess: (result: CashfreeCheckoutVerifiedResult) => void;
}) {
  const insets = useSafeAreaInsets();
  const { gutter, rf } = useResponsive();
  const reduceMotion = useReducedMotion();
  const { user, setSession } = useSessionStore();

  const accentColor = order?.accentColor || '#0D8D5C';
  const nativeSdkAvailable = useMemo(() => isCashfreeNativeSdkAvailable(), []);
  const nativeSdk = useMemo(() => getCashfreeNativeSdk(), []);

  // Lifecycle & server session state
  const [phase, setPhase] = useState<CheckoutPhase>('PREPARING');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [fareExpanded, setFareExpanded] = useState(false);

  const [bookingRef, setBookingRef] = useState<{
    bookingId: string;
    clientReference: string;
    amountMinor: number;
    currency: string;
  } | null>(null);
  const [intent, setIntent] = useState<PaymentIntentApiResponse | null>(null);
  const [cfSession, setCfSession] = useState<CFSession | null>(null);
  const [reconcileResult, setReconcileResult] = useState<CashfreeCheckoutVerifiedResult | null>(null);

  // Payment method state
  const [methodTab, setMethodTab] = useState<CashfreeMethodTab>('UPI');
  const [installedUpiApps, setInstalledUpiApps] = useState<InstalledUpiApp[]>([]);
  const [upiVpa, setUpiVpa] = useState('');
  const [upiError, setUpiError] = useState<string | null>(null);

  // Native CFCard Element state (NEVER holds raw card PAN — only safe BIN/Luhn/last4 metadata)
  const cfCardRef = useRef<CashfreeCardHandle | null>(null);
  const [cardMeta, setCardMeta] = useState<ParsedCashfreeCardMeta>(EMPTY_CARD_META);
  const [cardHolder, setCardHolder] = useState('');
  const [expiryDisplay, setExpiryDisplay] = useState('');
  const [expiryMM, setExpiryMM] = useState('');
  const [expiryYY, setExpiryYY] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [saveCard, setSaveCard] = useState(false);
  const [cardFieldError, setCardFieldError] = useState<string | null>(null);
  const [showSandboxHelper, setShowSandboxHelper] = useState(false);

  // Netbanking state
  const [selectedBankCode, setSelectedBankCode] = useState<string>('3333');

  // Quick inline OTP sign-in state (when unauthenticated user taps Pay)
  const [quickPhone, setQuickPhone] = useState('+919876543210');
  const [quickOtpSent, setQuickOtpSent] = useState(false);
  const [quickOtp, setQuickOtp] = useState('123456');
  const [quickAuthBusy, setQuickAuthBusy] = useState(false);

  // Segmented switcher animation (zero dependency array on useAnimatedStyle!)
  const [segWidth, setSegWidth] = useState(0);
  const tabIndexSV = useSharedValue(0);
  const segWidthSV = useSharedValue(0);

  // Refs for latest callback data (prevents stale closures inside Cashfree native event listeners)
  const intentRef = useRef<PaymentIntentApiResponse | null>(null);
  const bookingRefCurrent = useRef(bookingRef);
  const onSuccessRef = useRef(onSuccess);
  const initStartedRef = useRef(false);
  intentRef.current = intent;
  bookingRefCurrent.current = bookingRef;
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    segWidthSV.value = segWidth;
  }, [segWidth, segWidthSV]);

  useEffect(() => {
    const idx = METHOD_TABS.findIndex((t) => t.key === methodTab);
    if (reduceMotion) {
      cancelAnimation(tabIndexSV);
      tabIndexSV.value = idx;
      return;
    }
    tabIndexSV.value = withSpring(idx, { damping: 24, stiffness: 320, mass: 0.7 });
    return () => {
      cancelAnimation(tabIndexSV);
    };
  }, [methodTab, reduceMotion, tabIndexSV]);

  const tabIndicatorStyle = useAnimatedStyle(() => {
    const itemW = segWidthSV.value > 0 ? (segWidthSV.value - 8) / 3 : 0;
    return {
      width: itemW,
      transform: [{ translateX: tabIndexSV.value * itemW }],
    };
  });

  const cashfreeEnv: 'SANDBOX' | 'PRODUCTION' =
    intent?.cashfreeEnv === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';
  const banks = useMemo(() => getBanksForEnvironment(cashfreeEnv), [cashfreeEnv]);
  const cardNetworkTheme = useMemo(
    () => normalizeCardNetwork(cardMeta.network),
    [cardMeta.network],
  );

  // Reset form when modal closes
  useEffect(() => {
    if (!visible) {
      unregisterCashfreeCallback();
      initStartedRef.current = false;
      setPhase('PREPARING');
      setErrorMsg(null);
      setStatusNote(null);
      setFareExpanded(false);
      setBookingRef(null);
      setIntent(null);
      setCfSession(null);
      setReconcileResult(null);
      setCardMeta(EMPTY_CARD_META);
      setExpiryDisplay('');
      setExpiryMM('');
      setExpiryYY('');
      setCardCvv('');
      setCardFieldError(null);
      setUpiError(null);
      setShowSandboxHelper(false);
      setQuickOtpSent(false);
    } else {
      setCardHolder(user?.displayName || '');
    }
  }, [visible, user?.displayName]);

  // Discover installed UPI apps natively on Android
  useEffect(() => {
    if (!visible || !nativeSdkAvailable) return;
    let active = true;
    fetchInstalledUpiAppsNative()
      .then((raw) => {
        if (active) setInstalledUpiApps(parseInstalledUpiApps(raw));
      })
      .catch(() => {
        if (active) setInstalledUpiApps([]);
      });
    return () => {
      active = false;
    };
  }, [visible, nativeSdkAvailable]);

  // Initialize server Booking + Cashfree Order Session
  const prepareCashfreeOrder = useCallback(
    async (existingBooking?: {
      bookingId: string;
      clientReference: string;
      amountMinor: number;
      currency: string;
    }) => {
      if (!order) return;
      if (!useSessionStore.getState().user) {
        setPhase('NEED_AUTH');
        return;
      }

      setPhase('PREPARING');
      setErrorMsg(null);
      setStatusNote('Creating encrypted Cashfree payment session…');

      try {
        const b = existingBooking ?? (await order.createServerBooking());
        const normalizedBooking = {
          bookingId: b.bookingId,
          clientReference: b.clientReference,
          amountMinor: b.amountMinor,
          currency: b.currency || order.currency || 'INR',
        };
        setBookingRef(normalizedBooking);

        const intentRes = await mobileApiRequest<PaymentIntentApiResponse>(
          `/bookings/${normalizedBooking.bookingId}/payment-intent`,
          {
            method: 'POST',
            idempotencyKey: `cf-${normalizedBooking.bookingId}-${Date.now()}`,
            body: { gateway: 'cashfree' },
          },
        );

        if (!intentRes.paymentSessionId) {
          throw new Error('Cashfree did not return a payment_session_id. Verify server credentials.');
        }

        const env: 'SANDBOX' | 'PRODUCTION' =
          intentRes.cashfreeEnv === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';
        const session = createCashfreeSession(
          intentRes.paymentSessionId,
          intentRes.gatewayOrderRef,
          env,
        );

        setIntent(intentRes);
        setCfSession(session);
        setSelectedBankCode(env === 'SANDBOX' ? '3333' : '3021');
        setStatusNote(null);
        setPhase('READY');
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to initialize Cashfree payment order. Check API connectivity.',
        );
        setPhase('ERROR');
      }
    },
    [order],
  );

  // Verify payment strictly server-to-server against Cashfree PG API via Sutra backend
  const verifyPaymentOnServer = useCallback(
    async (orderIdFromCallback?: string) => {
      const activeIntent = intentRef.current;
      const activeBooking = bookingRefCurrent.current;
      if (!activeIntent || !activeBooking) {
        setErrorMsg('Payment session expired. Please retry.');
        setPhase('ERROR');
        return;
      }

      setPhase('VERIFYING');
      setErrorMsg(null);
      setStatusNote('Confirming payment status with Cashfree & provider…');

      try {
        const verified = await mobileApiRequest<VerifyPaymentApiResponse>('/payments/verify', {
          method: 'POST',
          body: {
            paymentId: activeIntent.paymentId,
            gateway: 'cashfree',
            gatewayOrderRef: orderIdFromCallback || activeIntent.gatewayOrderRef,
          },
        });

        const resultPayload: CashfreeCheckoutVerifiedResult = {
          bookingId: verified.bookingId || activeBooking.bookingId,
          clientReference: verified.clientReference || activeBooking.clientReference,
          bookingStatus: verified.bookingStatus,
          paymentStatus: verified.paymentStatus,
          pnrOrVoucherCode: verified.pnrOrVoucherCode,
          gatewayOrderRef: activeIntent.gatewayOrderRef,
          gatewayPaymentRef: verified.gatewayPaymentRef,
          amountMinor: activeBooking.amountMinor,
          currency: activeBooking.currency,
          refundId: verified.refundId,
          message: verified.message,
        };

        if (verified.verified && verified.bookingStatus === 'CONFIRMED') {
          triggerSuccessHaptic();
          onSuccessRef.current(resultPayload);
          return;
        }

        if (
          verified.bookingStatus === 'PENDING_RECONCILIATION' ||
          verified.bookingStatus === 'REFUND_PENDING'
        ) {
          setReconcileResult(resultPayload);
          setPhase('RECONCILING');
          return;
        }

        // Payment failed / dropped / still unpaid at Cashfree
        const failedAtGateway = verified.paymentStatus === 'FAILED';
        setErrorMsg(
          verified.message ||
            'Payment was not completed at Cashfree. No money was captured — you can retry safely.',
        );
        if (failedAtGateway) {
          // Refresh with a fresh Cashfree order session so user can immediately retry
          void prepareCashfreeOrder(activeBooking);
        } else {
          setPhase('READY');
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to verify payment with server. Check your connection and retry.',
        );
        setPhase('ERROR');
      }
    },
    [prepareCashfreeOrder],
  );

  // Register exactly ONE Cashfree native SDK callback while modal is visible
  useEffect(() => {
    if (!visible || !nativeSdkAvailable) return;
    registerCashfreeCallback({
      onVerify: (orderID: string) => {
        void verifyPaymentOnServer(orderID);
      },
      onError: (err, _orderID) => {
        const msg = err?.getMessage?.() || 'Payment was cancelled or declined.';
        setErrorMsg(msg);
        setStatusNote(null);
        setPhase('READY');
      },
    });
    return () => {
      unregisterCashfreeCallback();
    };
  }, [visible, nativeSdkAvailable, verifyPaymentOnServer]);

  // Trigger order initialization once when modal opens and user is signed in
  useEffect(() => {
    if (!visible || !order) return;
    if (!user) {
      setPhase('NEED_AUTH');
      return;
    }
    if (!initStartedRef.current) {
      initStartedRef.current = true;
      void prepareCashfreeOrder();
    }
  }, [visible, order, user, prepareCashfreeOrder]);

  // Inline quick OTP sign-in inside checkout
  async function handleQuickSignIn() {
    setQuickAuthBusy(true);
    setErrorMsg(null);
    try {
      if (!quickOtpSent) {
        await mobileApiRequest('/auth/otp/request', {
          method: 'POST',
          body: { phoneE164: quickPhone.trim() },
        });
        setQuickOtpSent(true);
        return;
      }
      const res = await mobileApiRequest<{
        accessToken: string;
        user: { id: string; phoneE164: string; displayName: string; role: string };
      }>('/auth/otp/verify', {
        method: 'POST',
        body: { phoneE164: quickPhone.trim(), otpCode: quickOtp.trim() },
      });
      setSession(res.accessToken, res.user);
      setCardHolder(res.user.displayName);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed. Check phone number & API.');
    } finally {
      setQuickAuthBusy(false);
    }
  }

  const handleCardListener = useCallback((rawResponse: string) => {
    setCardMeta(parseCardListenerPayload(rawResponse));
    setCardFieldError(null);
  }, []);

  function handleExpiryChange(text: string) {
    const formatted = formatExpiryInput(text);
    setExpiryDisplay(formatted.display);
    setExpiryMM(formatted.mm);
    setExpiryYY(formatted.yy);
    setCardFieldError(null);
  }

  function handlePayWithUpiApp(app: InstalledUpiApp) {
    if (!cfSession) return;
    triggerImpactHaptic('medium');
    setErrorMsg(null);
    setUpiError(null);
    try {
      setPhase('AUTHORIZING');
      setStatusNote(`Opening ${app.appName} via Cashfree UPI Intent…`);
      launchCashfreeUpiIntent(cfSession, app.appPackage);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to launch UPI app.');
      setPhase('READY');
    }
  }

  function handlePayWithUpiVpa() {
    if (!cfSession) return;
    const check = validateUpiVpa(upiVpa);
    if (!check.valid) {
      setUpiError(check.error || 'Invalid UPI ID');
      return;
    }
    if (!nativeSdkAvailable) {
      setErrorMsg(
        'Cashfree native Element SDK requires the standalone Android APK (sutra-testing.apk), not Expo Go.',
      );
      return;
    }
    triggerImpactHaptic('medium');
    setUpiError(null);
    setErrorMsg(null);
    try {
      setPhase('AUTHORIZING');
      setStatusNote(`Sending Cashfree UPI collect request to ${check.normalized}…`);
      launchCashfreeUpiCollect(cfSession, check.normalized);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start UPI payment.');
      setPhase('READY');
    }
  }

  function handlePayWithCardElement() {
    if (!cfSession) return;
    if (!nativeSdkAvailable || !cfCardRef.current) {
      setCardFieldError(
        'Native Cashfree <CFCard> element requires the standalone Android APK (sutra-testing.apk).',
      );
      return;
    }
    if (!cardMeta.luhnValid) {
      setCardFieldError('Enter a valid card number');
      return;
    }
    const holderCheck = validateCardHolderName(cardHolder);
    if (!holderCheck.valid) {
      setCardFieldError(holderCheck.error || 'Enter cardholder name');
      return;
    }
    const expCheck = validateExpiryMMYY(expiryMM, expiryYY);
    if (!expCheck.valid) {
      setCardFieldError(expCheck.error || 'Invalid expiry');
      return;
    }
    const cvvCheck = validateCvv(cardCvv, cardMeta.cvvLength);
    if (!cvvCheck.valid) {
      setCardFieldError(cvvCheck.error || 'Invalid CVV');
      return;
    }

    triggerImpactHaptic('medium');
    setCardFieldError(null);
    setErrorMsg(null);
    try {
      const elementCard = buildCashfreeElementCard({
        cardHolderName: holderCheck.trimmed,
        expiryMM,
        expiryYY,
        cvv: cardCvv.replace(/\D/g, ''),
        saveCard,
      });
      setPhase('AUTHORIZING');
      setStatusNote('Authenticating securely with your issuing bank (3DS / OTP)…');
      cfCardRef.current.doPaymentWithPaymentSessionId(elementCard, cfSession);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Card authorization failed to start.');
      setPhase('READY');
    }
  }

  function handlePayWithNetbanking() {
    if (!cfSession) return;
    if (!nativeSdkAvailable) {
      setErrorMsg(
        'Cashfree native Netbanking Element requires the standalone Android APK (sutra-testing.apk).',
      );
      return;
    }
    triggerImpactHaptic('medium');
    setErrorMsg(null);
    const chosen = banks.find((b) => b.code === selectedBankCode) || banks[0]!;
    try {
      setPhase('AUTHORIZING');
      setStatusNote(`Connecting to ${chosen.name} via Cashfree…`);
      launchCashfreeNetbanking(cfSession, chosen.code);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open Netbanking flow.');
      setPhase('READY');
    }
  }

  function handleWebCheckoutFallback() {
    if (!cfSession || !nativeSdkAvailable) return;
    triggerImpactHaptic('light');
    setErrorMsg(null);
    try {
      setPhase('AUTHORIZING');
      setStatusNote('Opening Cashfree Checkout…');
      launchCashfreeWebFallback(cfSession);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to launch checkout.');
      setPhase('READY');
    }
  }

  if (!order) return null;

  const payableMinor = bookingRef?.amountMinor ?? order.previewAmountMinor;
  const currency = bookingRef?.currency ?? order.currency ?? 'INR';
  const formattedTotal = formatInrFromMinor(payableMinor, currency);
  const CFCardComponent = nativeSdk?.CFCard;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={phase === 'VERIFYING' ? undefined : onClose}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Crisp Minimal Header */}
        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top, 12) + 4, paddingHorizontal: gutter },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close checkout"
            disabled={phase === 'VERIFYING'}
            onPress={() => {
              triggerSelectionHaptic();
              onClose();
            }}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color="#0F172A" />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { fontSize: rf(15.5) }]}>Sutra Pay</Text>
            <View style={styles.shieldRow}>
              <Ionicons name="lock-closed" size={11} color="#0D8D5C" />
              <Text style={styles.shieldText}>
                Cashfree PCI-DSS {cashfreeEnv === 'SANDBOX' ? '• Sandbox' : '• Secured'}
              </Text>
            </View>
          </View>

          <View style={styles.headerAmountPill}>
            <Text style={[styles.headerAmountText, { fontSize: rf(14) }]}>{formattedTotal}</Text>
          </View>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: gutter, paddingBottom: Math.max(insets.bottom, 20) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Compact Collapsible Order Summary */}
          <View style={styles.summaryCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle order breakdown"
              onPress={() => {
                triggerSelectionHaptic();
                setFareExpanded((v) => !v);
              }}
              style={styles.summaryTopRow}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.summaryTitle, { fontSize: rf(14) }]} numberOfLines={1}>
                  {order.title}
                </Text>
                <Text style={styles.summarySub} numberOfLines={1}>
                  {order.subtitle}
                </Text>
              </View>
              <View style={styles.summaryRight}>
                <Text style={[styles.summaryAmount, { fontSize: rf(15.5) }]}>{formattedTotal}</Text>
                <Ionicons
                  name={fareExpanded ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color="#64748B"
                />
              </View>
            </Pressable>

            {fareExpanded && (
              <View style={styles.fareBreakWrap}>
                <View style={styles.fareDivider} />
                {(order.fareLines && order.fareLines.length > 0
                  ? order.fareLines
                  : [{ label: order.providerName, amountMinor: payableMinor }]
                ).map((line) => (
                  <View key={line.label} style={styles.fareLineRow}>
                    <Text style={styles.fareLineLabel}>{line.label}</Text>
                    <Text style={styles.fareLineVal}>
                      {formatInrFromMinor(line.amountMinor, currency)}
                    </Text>
                  </View>
                ))}
                {intent?.gatewayOrderRef && (
                  <View style={styles.fareLineRow}>
                    <Text style={styles.fareLineMeta}>Cashfree Order</Text>
                    <Text style={styles.fareLineMono}>{intent.gatewayOrderRef}</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Error Banner */}
          {errorMsg && (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Ionicons name="alert-circle-outline" size={18} color="#991B1B" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* Phase: Quick OTP Sign-In when guest taps Pay */}
          {phase === 'NEED_AUTH' && (
            <View style={styles.stateCard}>
              <View style={styles.stateIconCircle}>
                <Ionicons name="person-outline" size={22} color={accentColor} />
              </View>
              <Text style={[styles.stateTitle, { fontSize: rf(16) }]}>
                Sign in to complete payment
              </Text>
              <Text style={styles.stateBody}>
                Your verified booking receipt & digital pass will be saved to your Sutra Passbook.
              </Text>

              <View style={styles.authFieldStack}>
                <Text style={styles.fieldLabel}>Mobile Number (+91)</Text>
                <TextInput
                  value={quickPhone}
                  onChangeText={setQuickPhone}
                  keyboardType="phone-pad"
                  placeholder="+919876543210"
                  placeholderTextColor="#94A3B8"
                  style={styles.cleanInput}
                />
                {quickOtpSent && (
                  <>
                    <Text style={styles.fieldLabel}>6-Digit Verification OTP</Text>
                    <TextInput
                      value={quickOtp}
                      onChangeText={setQuickOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="123456"
                      placeholderTextColor="#94A3B8"
                      style={styles.cleanInput}
                    />
                  </>
                )}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={quickOtpSent ? 'Verify OTP and continue to payment' : 'Send OTP'}
                disabled={quickAuthBusy}
                onPress={() => void handleQuickSignIn()}
                style={[styles.primaryPayBtn, { backgroundColor: accentColor }]}
              >
                {quickAuthBusy ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.primaryPayText}>
                    {quickOtpSent ? 'Verify & Continue to Pay' : 'Send Verification OTP'}
                  </Text>
                )}
              </Pressable>
            </View>
          )}

          {/* Phase: Preparing Cashfree Order / Verifying Server-Side */}
          {(phase === 'PREPARING' || phase === 'VERIFYING') && (
            <View style={styles.stateCard}>
              <ActivityIndicator size="large" color={accentColor} />
              <Text style={[styles.stateTitle, { fontSize: rf(16) }]}>
                {phase === 'PREPARING' ? 'Setting up Cashfree Checkout' : 'Verifying Payment'}
              </Text>
              <Text style={styles.stateBody}>
                {statusNote ||
                  (phase === 'PREPARING'
                    ? 'Locking server-authoritative fare and creating Cashfree session…'
                    : 'Confirming settlement server-to-server with Cashfree…')}
              </Text>
            </View>
          )}

          {/* Phase: Authorizing externally (3DS OTP / UPI app / Netbanking) */}
          {phase === 'AUTHORIZING' && (
            <View style={styles.stateCard}>
              <ActivityIndicator size="large" color={accentColor} />
              <Text style={[styles.stateTitle, { fontSize: rf(16) }]}>
                Complete Authorization
              </Text>
              <Text style={styles.stateBody}>
                {statusNote || 'Finish authenticating in your bank or UPI app.'}
              </Text>
              <View style={styles.authActionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Switch payment method"
                  onPress={() => {
                    setPhase('READY');
                    setStatusNote(null);
                  }}
                  style={styles.secondaryActionBtn}
                >
                  <Text style={styles.secondaryActionText}>Change Method</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Check payment status"
                  onPress={() => void verifyPaymentOnServer()}
                  style={[styles.primaryInlineBtn, { backgroundColor: accentColor }]}
                >
                  <Text style={styles.primaryInlineText}>Verify Status</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Phase: Honest Reconciliation / Auto-Refund Status */}
          {phase === 'RECONCILING' && reconcileResult && (
            <View style={styles.stateCard}>
              <View style={[styles.stateIconCircle, { backgroundColor: '#EFF6FF' }]}>
                <Ionicons name="shield-checkmark-outline" size={24} color="#1D4ED8" />
              </View>
              <Text style={[styles.stateTitle, { fontSize: rf(16) }]}>
                {reconcileResult.bookingStatus === 'REFUND_PENDING'
                  ? 'Automatic Refund Initiated'
                  : 'Confirming with Provider'}
              </Text>
              <Text style={styles.stateBody}>
                {reconcileResult.message ||
                  'Your Cashfree payment was verified. We are finalizing confirmation with the provider.'}
              </Text>
              <Text style={styles.monoMeta}>
                Ref: {reconcileResult.clientReference}
                {reconcileResult.refundId ? ` • Refund: ${reconcileResult.refundId.slice(0, 8)}` : ''}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close checkout"
                onPress={onClose}
                style={[styles.primaryPayBtn, { backgroundColor: '#0F172A' }]}
              >
                <Text style={styles.primaryPayText}>View in Passbook</Text>
              </Pressable>
            </View>
          )}

          {/* Phase: Fatal / Network Error with Retry */}
          {phase === 'ERROR' && (
            <View style={styles.stateCard}>
              <View style={[styles.stateIconCircle, { backgroundColor: '#FEF2F2' }]}>
                <Ionicons name="wifi-outline" size={22} color="#B91C1C" />
              </View>
              <Text style={[styles.stateTitle, { fontSize: rf(16) }]}>
                Could not reach checkout
              </Text>
              <Text style={styles.stateBody}>
                {errorMsg || 'Please check your connection and try again.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry payment setup"
                onPress={() => void prepareCashfreeOrder(bookingRef || undefined)}
                style={[styles.primaryPayBtn, { backgroundColor: accentColor }]}
              >
                <Text style={styles.primaryPayText}>Retry Cashfree Session</Text>
              </Pressable>
            </View>
          )}

          {/* Phase: READY — Custom Modern Cashfree Element UI */}
          {phase === 'READY' && cfSession && (
            <>
              {!nativeSdkAvailable && (
                <View style={styles.runtimeNotice}>
                  <Ionicons name="information-circle-outline" size={17} color="#1E40AF" />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.runtimeNoticeTitle}>
                      Cashfree Order Active ({intent?.gatewayOrderRef})
                    </Text>
                    <Text style={styles.runtimeNoticeBody}>
                      Native Cashfree Element SDK (`react-native-cashfree-pg-sdk`) runs inside the
                      standalone Android APK (`sutra-testing.apk`). Expo Go previews this custom UI
                      safely without native binary crashes.
                    </Text>
                  </View>
                </View>
              )}

              {/* Smooth Animated Method Switcher */}
              <View
                style={styles.segmentTrack}
                onLayout={(e) => setSegWidth(e.nativeEvent.layout.width)}
              >
                {segWidth > 0 && (
                  <Reanimated.View
                    pointerEvents="none"
                    style={[styles.segmentPill, tabIndicatorStyle]}
                  />
                )}
                {METHOD_TABS.map((t) => {
                  const active = methodTab === t.key;
                  return (
                    <Pressable
                      key={t.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setMethodTab(t.key);
                        setErrorMsg(null);
                      }}
                      style={styles.segmentBtn}
                    >
                      <Ionicons
                        name={t.icon}
                        size={16}
                        color={active ? '#0F172A' : '#64748B'}
                      />
                      <Text
                        style={[
                          styles.segmentLabel,
                          active && styles.segmentLabelActive,
                        ]}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* TAB 1: UPI INTENT + COLLECT */}
              {methodTab === 'UPI' && (
                <View style={styles.methodPanel}>
                  {installedUpiApps.length > 0 && (
                    <View style={styles.sectionBlock}>
                      <Text style={styles.sectionEyebrow}>PAY INSTANTLY WITH INSTALLED UPI APPS</Text>
                      <View style={styles.upiAppsGrid}>
                        {installedUpiApps.slice(0, 6).map((app) => (
                          <Pressable
                            key={app.appPackage}
                            accessibilityRole="button"
                            accessibilityLabel={`Pay with ${app.appName}`}
                            onPress={() => handlePayWithUpiApp(app)}
                            style={({ pressed }) => [
                              styles.upiAppChip,
                              { backgroundColor: app.accentBg },
                              pressed && styles.pressedScale,
                            ]}
                          >
                            <View
                              style={[
                                styles.upiAppBadge,
                                { backgroundColor: app.accentColor },
                              ]}
                            >
                              <Text style={styles.upiAppMonogram}>
                                {app.shortLabel.slice(0, 2).toUpperCase()}
                              </Text>
                            </View>
                            <Text style={styles.upiAppLabel} numberOfLines={1}>
                              {app.shortLabel}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  )}

                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionEyebrow}>PAY VIA UPI ID / VPA</Text>
                    <View style={[styles.inputShell, upiError ? styles.inputShellError : null]}>
                      <MaterialCommunityIcons name="at" size={18} color="#64748B" />
                      <TextInput
                        value={upiVpa}
                        onChangeText={(txt) => {
                          setUpiVpa(txt);
                          setUpiError(null);
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        placeholder="username@okhdfcbank"
                        placeholderTextColor="#94A3B8"
                        style={styles.inputFlex}
                      />
                      {upiVpa.length > 0 && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Clear UPI ID"
                          onPress={() => setUpiVpa('')}
                          hitSlop={8}
                        >
                          <Ionicons name="close-circle" size={17} color="#94A3B8" />
                        </Pressable>
                      )}
                    </View>
                    {upiError && <Text style={styles.inlineError}>{upiError}</Text>}

                    {cashfreeEnv === 'SANDBOX' && (
                      <View style={styles.sandboxChipRow}>
                        <Text style={styles.sandboxLabel}>Sandbox quick-fill:</Text>
                        <Pressable
                          onPress={() => {
                            triggerSelectionHaptic();
                            setUpiVpa(CASHFREE_SANDBOX_HINTS.upiSuccess);
                            setUpiError(null);
                          }}
                          style={styles.sandboxChip}
                        >
                          <Text style={styles.sandboxChipText}>{CASHFREE_SANDBOX_HINTS.upiSuccess}</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            triggerSelectionHaptic();
                            setUpiVpa(CASHFREE_SANDBOX_HINTS.upiFailure);
                            setUpiError(null);
                          }}
                          style={styles.sandboxChip}
                        >
                          <Text style={styles.sandboxChipText}>decline test</Text>
                        </Pressable>
                      </View>
                    )}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Pay ${formattedTotal} with UPI`}
                      onPress={handlePayWithUpiVpa}
                      style={({ pressed }) => [
                        styles.primaryPayBtn,
                        { backgroundColor: accentColor },
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Ionicons name="flash" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryPayText}>Pay {formattedTotal} via UPI</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* TAB 2: NATIVE MASKED CASHFREE <CFCard> ELEMENT */}
              {methodTab === 'CARD' && (
                <View style={styles.methodPanel}>
                  {/* Interactive Masked Virtual Card Preview (zero raw PAN stored) */}
                  <LinearGradient
                    colors={cardNetworkTheme.gradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.virtualCard}
                  >
                    <View style={styles.virtualCardTop}>
                      <View style={styles.cardChipGlyph} />
                      <View style={styles.networkBadge}>
                        <Text style={styles.networkBadgeText}>{cardMeta.networkLabel}</Text>
                      </View>
                    </View>

                    <Text style={styles.virtualCardDigits}>
                      {cardMeta.lastFour
                        ? `••••  ••••  ••••  ${cardMeta.lastFour}`
                        : '••••  ••••  ••••  ••••'}
                    </Text>

                    <View style={styles.virtualCardBottom}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.virtualCardMicro}>CARDHOLDER</Text>
                        <Text style={styles.virtualCardVal} numberOfLines={1}>
                          {(cardHolder.trim() || 'YOUR NAME').toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.virtualCardMicro}>VALID THRU</Text>
                        <Text style={styles.virtualCardVal}>
                          {expiryDisplay || 'MM/YY'}
                        </Text>
                      </View>
                    </View>
                  </LinearGradient>

                  {/* Cashfree Secure Card Number Element (<CFCard>) */}
                  <View style={styles.sectionBlock}>
                    <View style={styles.labelRow}>
                      <Text style={styles.fieldLabel}>Card Number</Text>
                      {cardMeta.bankName && (
                        <Text style={styles.bankHintText} numberOfLines={1}>
                          {cardMeta.bankName}
                        </Text>
                      )}
                    </View>
                    <View
                      style={[
                        styles.inputShell,
                        cardMeta.luhnValid && styles.inputShellValid,
                        cardFieldError ? styles.inputShellError : null,
                      ]}
                    >
                      <Ionicons name="card-outline" size={18} color="#475569" />
                      {CFCardComponent ? (
                        <CFCardComponent
                          ref={cfCardRef}
                          cfSession={cfSession}
                          cardListener={handleCardListener}
                          placeholder="0000 0000 0000 0000"
                          placeholderTextColor="#94A3B8"
                          maxLength={cardMeta.maxLength + 3}
                          style={styles.inputFlex}
                        />
                      ) : (
                        <TextInput
                          editable={false}
                          placeholder="Secured by Cashfree <CFCard> in APK"
                          placeholderTextColor="#94A3B8"
                          style={styles.inputFlex}
                        />
                      )}
                      {cardMeta.luhnValid ? (
                        <Ionicons name="checkmark-circle" size={19} color="#0D8D5C" />
                      ) : (
                        <Ionicons name="lock-closed-outline" size={15} color="#94A3B8" />
                      )}
                    </View>

                    {/* Expiry + Masked Secure CVV */}
                    <View style={styles.twoColRow}>
                      <View style={{ flex: 1, gap: 5 }}>
                        <Text style={styles.fieldLabel}>Expiry (MM/YY)</Text>
                        <View style={styles.inputShell}>
                          <TextInput
                            value={expiryDisplay}
                            onChangeText={handleExpiryChange}
                            keyboardType="number-pad"
                            maxLength={5}
                            placeholder="MM/YY"
                            placeholderTextColor="#94A3B8"
                            style={styles.inputFlex}
                          />
                        </View>
                      </View>

                      <View style={{ flex: 1, gap: 5 }}>
                        <Text style={styles.fieldLabel}>
                          CVV ({cardMeta.cvvLength} digits)
                        </Text>
                        <View style={styles.inputShell}>
                          <TextInput
                            value={cardCvv}
                            onChangeText={(t) => {
                              setCardCvv(t.replace(/\D/g, '').slice(0, cardMeta.cvvLength));
                              setCardFieldError(null);
                            }}
                            keyboardType="number-pad"
                            secureTextEntry
                            maxLength={cardMeta.cvvLength}
                            placeholder={cardMeta.cvvLength === 4 ? '••••' : '•••'}
                            placeholderTextColor="#94A3B8"
                            style={styles.inputFlex}
                          />
                          <Ionicons name="eye-off-outline" size={15} color="#94A3B8" />
                        </View>
                      </View>
                    </View>

                    {/* Cardholder Name */}
                    <View style={{ gap: 5 }}>
                      <Text style={styles.fieldLabel}>Name on Card</Text>
                      <View style={styles.inputShell}>
                        <TextInput
                          value={cardHolder}
                          onChangeText={(t) => {
                            setCardHolder(t);
                            setCardFieldError(null);
                          }}
                          autoCapitalize="words"
                          placeholder="Full name as printed on card"
                          placeholderTextColor="#94A3B8"
                          style={styles.inputFlex}
                        />
                      </View>
                    </View>

                    {/* RBI Tokenization Consent Toggle */}
                    <View style={styles.saveCardRow}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.saveCardTitle}>Save card securely</Text>
                        <Text style={styles.saveCardSub}>
                          Tokenized via Cashfree per RBI card-on-file guidelines.
                        </Text>
                      </View>
                      <Switch
                        value={saveCard}
                        onValueChange={setSaveCard}
                        trackColor={{ false: '#E2E8F0', true: '#A7F3D0' }}
                        thumbColor={saveCard ? '#0D8D5C' : '#FFFFFF'}
                      />
                    </View>

                    {cardFieldError && <Text style={styles.inlineError}>{cardFieldError}</Text>}

                    {/* Sandbox Test Card Reference (only shown in SANDBOX) */}
                    {cashfreeEnv === 'SANDBOX' && (
                      <View style={styles.sandboxAccordion}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setShowSandboxHelper((v) => !v)}
                          style={styles.sandboxAccHeader}
                        >
                          <Text style={styles.sandboxAccTitle}>
                            Cashfree Sandbox test card details
                          </Text>
                          <Ionicons
                            name={showSandboxHelper ? 'chevron-up' : 'chevron-down'}
                            size={15}
                            color="#475569"
                          />
                        </Pressable>
                        {showSandboxHelper && (
                          <View style={styles.sandboxAccBody}>
                            <Text style={styles.sandboxDetailLine}>
                              Visa Test Card: {CASHFREE_SANDBOX_HINTS.cardVisaDisplay}
                            </Text>
                            <Text style={styles.sandboxDetailLine}>
                              Expiry: {CASHFREE_SANDBOX_HINTS.cardExpiry} • CVV:{' '}
                              {CASHFREE_SANDBOX_HINTS.cardCvv} • Bank OTP:{' '}
                              {CASHFREE_SANDBOX_HINTS.otp}
                            </Text>
                            <Pressable
                              onPress={() => {
                                setExpiryDisplay('03/28');
                                setExpiryMM('03');
                                setExpiryYY('28');
                                setCardCvv('123');
                                if (!cardHolder.trim()) setCardHolder('Test User');
                              }}
                              style={styles.sandboxFillBtn}
                            >
                              <Text style={styles.sandboxFillBtnText}>
                                Fill Expiry & CVV
                              </Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    )}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Pay ${formattedTotal} securely with card`}
                      onPress={handlePayWithCardElement}
                      style={({ pressed }) => [
                        styles.primaryPayBtn,
                        { backgroundColor: accentColor },
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Ionicons name="shield-checkmark" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryPayText}>Pay {formattedTotal} Securely</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {/* TAB 3: SEAMLESS NETBANKING ELEMENT */}
              {methodTab === 'NETBANKING' && (
                <View style={styles.methodPanel}>
                  <Text style={styles.sectionEyebrow}>SELECT YOUR BANK</Text>
                  <View style={styles.bankGrid}>
                    {banks.map((bank) => {
                      const selected = selectedBankCode === bank.code;
                      return (
                        <Pressable
                          key={bank.code}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          onPress={() => {
                            triggerSelectionHaptic();
                            setSelectedBankCode(bank.code);
                          }}
                          style={({ pressed }) => [
                            styles.bankTile,
                            selected && styles.bankTileSelected,
                            pressed && styles.pressedScale,
                          ]}
                        >
                          <View style={[styles.bankMono, { backgroundColor: bank.accent }]}>
                            <Text style={styles.bankMonoText}>{bank.shortCode.slice(0, 4)}</Text>
                          </View>
                          <Text style={styles.bankName} numberOfLines={1}>
                            {bank.name}
                          </Text>
                          <View style={[styles.radioRing, selected && styles.radioRingSelected]}>
                            {selected && <View style={styles.radioDot} />}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Pay ${formattedTotal} via Netbanking`}
                    onPress={handlePayWithNetbanking}
                    style={({ pressed }) => [
                      styles.primaryPayBtn,
                      { backgroundColor: accentColor },
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <Ionicons name="business" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryPayText}>
                      Pay {formattedTotal} via Netbanking
                    </Text>
                  </Pressable>
                </View>
              )}

              {/* Optional All-Methods Web Checkout Fallback */}
              {nativeSdkAvailable && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pay via Wallets or Pay Later on Cashfree Checkout"
                  onPress={handleWebCheckoutFallback}
                  style={styles.moreMethodsRow}
                >
                  <Text style={styles.moreMethodsText}>
                    Wallets, EMI or Pay Later via Cashfree Checkout
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#64748B" />
                </Pressable>
              )}

              {/* Minimal Security Footer */}
              <View style={styles.trustFooter}>
                <Ionicons name="shield-checkmark-outline" size={14} color="#64748B" />
                <Text style={styles.trustFooterText}>
                  Sutra never stores card numbers, CVV or UPI PIN. Powered by Cashfree Elements.
                </Text>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF3',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    alignItems: 'center',
    gap: 2,
  },
  headerTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  shieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shieldText: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: '#64748B',
  },
  headerAmountPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  headerAmountText: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 14,
    gap: 14,
  },

  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E6ECF2',
    padding: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  summaryTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
  },
  summarySub: {
    fontSize: 12,
    fontFamily: 'Manrope_500Medium',
    color: '#64748B',
  },
  summaryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  summaryAmount: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  fareBreakWrap: {
    marginTop: 10,
    gap: 7,
  },
  fareDivider: {
    height: 1,
    backgroundColor: '#EEF2F6',
    marginBottom: 2,
  },
  fareLineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fareLineLabel: {
    fontSize: 12.5,
    fontFamily: 'Manrope_500Medium',
    color: '#475569',
  },
  fareLineVal: {
    fontSize: 12.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  fareLineMeta: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: '#94A3B8',
  },
  fareLineMono: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: '#64748B',
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: '#991B1B',
    lineHeight: 17,
  },

  runtimeNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  runtimeNoticeTitle: {
    fontSize: 12,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#1E3A8A',
  },
  runtimeNoticeBody: {
    fontSize: 11.5,
    fontFamily: 'Manrope_500Medium',
    color: '#1E40AF',
    lineHeight: 16,
  },

  stateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E6ECF2',
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  stateIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#0F172A',
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 12.5,
    fontFamily: 'Manrope_500Medium',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  monoMeta: {
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
  },
  authFieldStack: {
    width: '100%',
    gap: 6,
    marginTop: 4,
  },
  cleanInput: {
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DCE4EE',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 13,
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: '#0F172A',
  },
  authActionRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 6,
  },
  secondaryActionBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryActionText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
  },
  primaryInlineBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryInlineText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
  },

  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: '#E9EEF5',
    borderRadius: 15,
    padding: 4,
    position: 'relative',
  },
  segmentPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    zIndex: 1,
  },
  segmentLabel: {
    fontSize: 13,
    fontFamily: 'Manrope_700Bold',
    color: '#64748B',
  },
  segmentLabelActive: {
    color: '#0F172A',
  },

  methodPanel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E6ECF2',
    padding: 16,
    gap: 16,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#64748B',
    letterSpacing: 0.7,
  },
  upiAppsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  upiAppChip: {
    width: '31%',
    minHeight: 70,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E6ECF2',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 10,
    gap: 6,
  },
  upiAppBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upiAppMonogram: {
    fontSize: 11,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
  },
  upiAppLabel: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
  },

  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
    color: '#334155',
  },
  bankHintText: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: '#0D8D5C',
    maxWidth: '58%',
  },
  inputShell: {
    minHeight: 48,
    borderRadius: 13,
    borderWidth: 1.2,
    borderColor: '#DCE4EE',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  inputShellValid: {
    borderColor: '#10B981',
    backgroundColor: '#FFFFFF',
  },
  inputShellError: {
    borderColor: '#EF4444',
    backgroundColor: '#FFF5F5',
  },
  inputFlex: {
    flex: 1,
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
    paddingVertical: 10,
  },
  inlineError: {
    fontSize: 12,
    fontFamily: 'Manrope_600SemiBold',
    color: '#DC2626',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },

  virtualCard: {
    borderRadius: 18,
    padding: 16,
    minHeight: 146,
    justifyContent: 'space-between',
  },
  virtualCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardChipGlyph: {
    width: 32,
    height: 23,
    borderRadius: 5,
    backgroundColor: 'rgba(253, 224, 71, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  networkBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  networkBadgeText: {
    fontSize: 11,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
    letterSpacing: 0.7,
  },
  virtualCardDigits: {
    fontSize: 18,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
    letterSpacing: 1.4,
    fontVariant: ['tabular-nums'],
    marginVertical: 10,
  },
  virtualCardBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  virtualCardMicro: {
    fontSize: 9,
    fontFamily: 'Manrope_700Bold',
    color: 'rgba(255,255,255,0.62)',
    letterSpacing: 0.8,
  },
  virtualCardVal: {
    fontSize: 12.5,
    fontFamily: 'Manrope_700Bold',
    color: '#FFFFFF',
    marginTop: 2,
  },

  saveCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  saveCardTitle: {
    fontSize: 13,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
  },
  saveCardSub: {
    fontSize: 11,
    fontFamily: 'Manrope_500Medium',
    color: '#64748B',
    marginTop: 1,
  },

  sandboxChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  sandboxLabel: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: '#64748B',
  },
  sandboxChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sandboxChipText: {
    fontSize: 11,
    fontFamily: 'Manrope_700Bold',
    color: '#334155',
  },
  sandboxAccordion: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  sandboxAccHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sandboxAccTitle: {
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
    color: '#475569',
  },
  sandboxAccBody: {
    paddingHorizontal: 12,
    paddingBottom: 11,
    gap: 5,
  },
  sandboxDetailLine: {
    fontSize: 11.5,
    fontFamily: 'Manrope_600SemiBold',
    color: '#334155',
  },
  sandboxFillBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: '#E2E8F0',
  },
  sandboxFillBtnText: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
  },

  bankGrid: {
    gap: 8,
  },
  bankTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: '#E6ECF2',
    backgroundColor: '#F8FAFC',
  },
  bankTileSelected: {
    borderColor: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  bankMono: {
    width: 38,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankMonoText: {
    fontSize: 9.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  bankName: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: 'Manrope_700Bold',
    color: '#0F172A',
  },
  radioRing: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    borderWidth: 1.8,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioRingSelected: {
    borderColor: '#0F172A',
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#0F172A',
  },

  primaryPayBtn: {
    minHeight: 52,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  primaryPayText: {
    fontSize: 15,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
  },
  pressedScale: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },

  moreMethodsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E6ECF2',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  moreMethodsText: {
    fontSize: 12.5,
    fontFamily: 'Manrope_700Bold',
    color: '#334155',
  },
  trustFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 2,
  },
  trustFooterText: {
    fontSize: 11,
    fontFamily: 'Manrope_500Medium',
    color: '#64748B',
    textAlign: 'center',
  },
});
