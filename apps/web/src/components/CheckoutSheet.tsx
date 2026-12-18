'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { formatInrFromMinor } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { BookingStatusBadge, FareBreakdownPanel, IntegrationModeBadge } from './DesignPrimitives';

interface CheckoutSheetProps {
  quote: QuoteItemView | null;
  onClose: () => void;
  extraPayload?: {
    selectedSeats?: string[];
    deliveryAddress?: string;
    cartItems?: Array<{
      itemId: string;
      name: string;
      quantity: number;
      unitPriceMinor: number;
      customization?: string;
    }>;
  };
}

export function CheckoutSheet({ quote, onClose, extraPayload }: CheckoutSheetProps) {
  const { user, openAuthModal, pushToast } = useApp();

  const [step, setStep] = useState<'review' | 'payment' | 'result'>('review');
  const [revalidating, setRevalidating] = useState(false);
  const [revalError, setRevalError] = useState<string | null>(null);
  const [revalInfo, setRevalInfo] = useState<{
    valid: boolean;
    priceChanged: boolean;
    currentAmountMinor: number;
    fareBreakdown: Array<{ code: string; label: string; amountMinor: number }>;
    message: string;
  } | null>(null);

  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('+919876543210');
  const [contactEmail, setContactEmail] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState(extraPayload?.deliveryAddress || '');
  const [selectedSeats, setSelectedSeats] = useState<string[]>(extraPayload?.selectedSeats || []);
  const [simulateOutcome, setSimulateOutcome] = useState<'SUCCESS' | 'TIMEOUT' | 'FAILURE_AFTER_PAYMENT'>('SUCCESS');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>('UPI');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [createdBooking, setCreatedBooking] = useState<{
    id: string;
    clientReference: string;
    amountMinor: number;
    status: string;
  } | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<{
    paymentId: string;
    gatewayOrderRef: string;
    amountMinor: number;
    razorpayKeyId: string;
  } | null>(null);
  const [finalResult, setFinalResult] = useState<{
    bookingId: string;
    clientReference: string;
    bookingStatus: string;
    paymentStatus: string;
    providerBookingRef?: string;
    pnrOrVoucherCode?: string;
    refundId?: string;
    message?: string;
  } | null>(null);

  useEffect(() => {
    if (!quote) return;
    setStep('review');
    setRevalError(null);
    setErrorMsg(null);
    setCreatedBooking(null);
    setPaymentIntent(null);
    setFinalResult(null);
    setSelectedSeats(
      extraPayload?.selectedSeats?.length
        ? extraPayload.selectedSeats
        : Array.isArray(quote.metadata?.['availableSeats'])
          ? [String((quote.metadata['availableSeats'] as string[])[0])]
          : [],
    );
    setDeliveryAddress(extraPayload?.deliveryAddress || user?.savedLocations?.[0]?.addressLine || '');
    if (user) {
      setContactName(user.displayName);
      setContactPhone(user.phoneE164);
      setContactEmail(user.email || '');
    }

    // Automatic server-side quote revalidation on open
    setRevalidating(true);
    apiRequest<{
      valid: boolean;
      expired?: boolean;
      priceChanged: boolean;
      currentAmountMinor: number;
      fareBreakdown: Array<{ code: string; label: string; amountMinor: number }>;
      message: string;
    }>(`/quotes/${quote.id}/revalidate`, { method: 'POST' })
      .then((res) => {
        setRevalInfo(res);
        if (!res.valid) setRevalError(res.message || 'Quote expired. Please search again.');
      })
      .catch((err) => {
        setRevalError(err instanceof Error ? err.message : 'Unable to revalidate quote');
      })
      .finally(() => setRevalidating(false));
  }, [quote, user, extraPayload]);

  if (!quote) return null;

  const availableSeats = (quote.metadata?.['availableSeats'] as string[] | undefined) || [];
  const effectiveAmount = extraPayload?.cartItems?.length
    ? (() => {
        const sub = extraPayload.cartItems.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);
        return sub + 3500 + Math.round(sub * 0.05);
      })()
    : revalInfo?.currentAmountMinor ?? quote.amountMinor;

  const effectiveBreakdown = extraPayload?.cartItems?.length
    ? (() => {
        const sub = extraPayload.cartItems.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);
        return [
          { code: 'CART', label: `Items (${extraPayload.cartItems.reduce((s, i) => s + i.quantity, 0)})`, amountMinor: sub },
          { code: 'DEL', label: 'Delivery fee', amountMinor: 3500 },
          { code: 'GST', label: 'GST (5%)', amountMinor: Math.round(sub * 0.05) },
        ];
      })()
    : revalInfo?.fareBreakdown ?? quote.fareBreakdown;

  async function handleProceedToPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!quote) return;
    if (!user) {
      openAuthModal();
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const idemKey = `web-${quote.id.slice(0, 8)}-${Date.now()}`;
      const bookingRes = await apiRequest<{
        booking: { id: string; clientReference: string; amountMinor: number; status: string };
      }>('/bookings', {
        method: 'POST',
        idempotencyKey: idemKey,
        body: {
          quoteId: quote.id,
          contactName,
          contactPhone,
          contactEmail: contactEmail || undefined,
          selectedSeats: selectedSeats.length ? selectedSeats : undefined,
          deliveryAddress: deliveryAddress || undefined,
          cartItems: extraPayload?.cartItems,
          simulateProviderOutcome: simulateOutcome,
        },
      });
      setCreatedBooking(bookingRes.booking);

      const intent = await apiRequest<{
        paymentId: string;
        gatewayOrderRef: string;
        amountMinor: number;
        razorpayKeyId: string;
      }>(`/bookings/${bookingRes.booking.id}/payment-intent`, {
        method: 'POST',
        idempotencyKey: `pay-${bookingRes.booking.id}`,
        body: { gateway: 'razorpay' },
      });
      setPaymentIntent(intent);
      setStep('payment');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.error.message : 'Unable to create booking. Please retry.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteSandboxPayment(outcome: 'CAPTURED' | 'FAILED') {
    if (!paymentIntent) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const authPayload = await apiRequest<{
        paymentId: string;
        gatewayOrderRef: string;
        gatewayPaymentRef: string;
        gatewaySignature: string;
        simulateGatewayStatus: 'CAPTURED' | 'FAILED';
      }>(`/payments/${paymentIntent.paymentId}/sandbox-authorize`, {
        method: 'POST',
        body: { outcome },
      });

      const verified = await apiRequest<{
        bookingId: string;
        clientReference: string;
        bookingStatus: string;
        paymentStatus: string;
        providerBookingRef?: string;
        pnrOrVoucherCode?: string;
        refundId?: string;
        message?: string;
      }>('/payments/verify', {
        method: 'POST',
        body: authPayload,
      });

      setFinalResult(verified);
      setStep('result');
      if (verified.bookingStatus === 'CONFIRMED') {
        pushToast('Booking confirmed!', 'success', `Ref ${verified.clientReference}`);
      } else if (verified.bookingStatus === 'REFUND_PENDING') {
        pushToast('Auto-refund initiated', 'info', 'Provider failed after payment — refund started.');
      } else if (verified.bookingStatus === 'PENDING_RECONCILIATION') {
        pushToast('Reconciliation queued', 'info', 'Confirming your reservation asynchronously.');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.error.message : 'Payment verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/50 backdrop-blur-[2px] p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.2 }}
          role="dialog"
          aria-modal="true"
          aria-label="Booking checkout"
          className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface border border-line shadow-elevated"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface/95 backdrop-blur px-5 py-4">
            <div>
              <div className="flex items-center gap-2">
                <IntegrationModeBadge mode={quote.mode} />
                <span className="text-xs font-medium text-ink-muted">{quote.providerName}</span>
              </div>
              <h2 className="font-display text-lg font-bold text-ink mt-1">{quote.title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted text-ink-secondary"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-5">
            {step === 'review' && (
              <form onSubmit={handleProceedToPayment} className="space-y-4">
                {revalidating && (
                  <div className="flex items-center gap-2 rounded-xl bg-[#EDF3FC] px-3.5 py-2.5 text-xs font-medium text-[#1F3D75]">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Revalidating live availability & server-side fare...
                  </div>
                )}

                {revalInfo?.priceChanged && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#F3CF92] bg-[#FEF5E6] p-3 text-xs text-[#8C4E04]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{revalInfo.message} Updated server fare is shown below.</span>
                  </div>
                )}

                {revalError && (
                  <div className="rounded-xl border border-[#F7B7B7] bg-[#FDECEC] p-3 text-xs font-medium text-[#9E1F1F]">
                    {revalError}
                  </div>
                )}

                <FareBreakdownPanel
                  items={effectiveBreakdown}
                  totalMinor={effectiveAmount}
                  currency={quote.currency}
                  fareType={quote.fareType}
                  cancellationPolicy={quote.cancellationPolicy}
                  fulfilmentOwner={quote.fulfilmentOwner}
                />

                {availableSeats.length > 0 && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                      Select seat(s)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableSeats.map((seat) => {
                        const active = selectedSeats.includes(seat);
                        return (
                          <button
                            key={seat}
                            type="button"
                            onClick={() =>
                              setSelectedSeats((prev) =>
                                prev.includes(seat)
                                  ? prev.length > 1
                                    ? prev.filter((s) => s !== seat)
                                    : prev
                                  : [...prev, seat],
                              )
                            }
                            className={`min-h-[40px] min-w-[44px] rounded-xl border px-3 text-xs font-bold tabular-nums transition-colors ${
                              active
                                ? 'border-brand-600 bg-brand-600 text-white'
                                : 'border-line bg-surface text-ink hover:bg-muted'
                            }`}
                          >
                            {seat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-ink-secondary mb-1">
                      Full name
                    </label>
                    <input
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Arjun Menon"
                      className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3.5 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-ink-secondary mb-1">
                      Mobile (+91)
                    </label>
                    <input
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+919876543210"
                      className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3.5 text-sm text-ink tabular-nums"
                    />
                  </div>
                </div>

                {extraPayload?.cartItems && (
                  <div>
                    <label className="block text-xs font-semibold text-ink-secondary mb-1">
                      Delivery address
                    </label>
                    <input
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Panampilly Nagar, Kochi"
                      className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3.5 text-sm text-ink"
                    />
                  </div>
                )}

                {quote.mode === 'SANDBOX' && (
                  <div className="rounded-xl border border-line bg-muted/50 p-3.5 space-y-2">
                    <div className="text-xs font-semibold text-ink">
                      Sandbox Reliability Test Mode (Investor Review)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      {[
                        { id: 'SUCCESS', label: 'Normal Confirm' },
                        { id: 'TIMEOUT', label: 'Provider Timeout' },
                        { id: 'FAILURE_AFTER_PAYMENT', label: 'Fail + Auto Refund' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSimulateOutcome(opt.id as typeof simulateOutcome)}
                          className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                            simulateOutcome === opt.id
                              ? 'border-brand-600 bg-brand-50 text-brand-700'
                              : 'border-line bg-surface text-ink-secondary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div role="alert" className="rounded-xl bg-[#FDECEC] border border-[#F7B7B7] p-3 text-xs text-[#9E1F1F]">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || revalidating || Boolean(revalError)}
                  className="w-full min-h-[48px] rounded-xl bg-brand-600 text-white font-semibold text-sm hover:bg-brand-700 disabled:opacity-50 transition-colors"
                >
                  {!user
                    ? 'Sign in to continue booking'
                    : submitting
                      ? 'Creating idempotent booking...'
                      : `Continue to test payment • ${formatInrFromMinor(effectiveAmount)}`}
                </button>
              </form>
            )}

            {step === 'payment' && paymentIntent && createdBooking && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#B7CEF2] bg-[#EDF3FC] p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#1F3D75]">
                      Razorpay Sandbox Checkout
                    </span>
                    <span className="text-xs font-mono text-[#1F3D75]">{paymentIntent.gatewayOrderRef}</span>
                  </div>
                  <div className="font-display text-2xl font-bold text-ink tabular-nums">
                    {formatInrFromMinor(paymentIntent.amountMinor)}
                  </div>
                  <p className="text-xs text-ink-secondary">
                    Booking Ref: <strong>{createdBooking.clientReference}</strong> • Verified server-to-server via HMAC-SHA256. Sutra never stores raw card or UPI credentials.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                    Choose test payment rail
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'UPI', label: 'UPI Test', icon: <Smartphone className="w-4 h-4" /> },
                      { id: 'CARD', label: 'Test Card', icon: <CreditCard className="w-4 h-4" /> },
                      { id: 'NETBANKING', label: 'Netbanking', icon: <Lock className="w-4 h-4" /> },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                        className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-semibold ${
                          paymentMethod === m.id
                            ? 'border-brand-600 bg-brand-50 text-brand-700'
                            : 'border-line bg-surface text-ink-secondary'
                        }`}
                      >
                        {m.icon}
                        <span>{m.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {errorMsg && (
                  <div role="alert" className="rounded-xl bg-[#FDECEC] border border-[#F7B7B7] p-3 text-xs text-[#9E1F1F]">
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleCompleteSandboxPayment('CAPTURED')}
                    className="flex-1 min-h-[48px] rounded-xl bg-[#147A53] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50"
                  >
                    {submitting ? 'Verifying signature & provider...' : `Authorise ${paymentMethod} Test Payment`}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleCompleteSandboxPayment('FAILED')}
                    className="min-h-[48px] rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink-secondary hover:bg-muted"
                  >
                    Simulate Decline
                  </button>
                </div>
              </div>
            )}

            {step === 'result' && finalResult && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-line bg-muted/40 p-5 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface border border-line">
                    {finalResult.bookingStatus === 'CONFIRMED' ? (
                      <CheckCircle2 className="w-7 h-7 text-[#147A53]" />
                    ) : (
                      <AlertTriangle className="w-7 h-7 text-[#B96B08]" />
                    )}
                  </div>
                  <div className="flex justify-center">
                    <BookingStatusBadge status={finalResult.bookingStatus} />
                  </div>
                  <h3 className="font-display text-xl font-bold text-ink">
                    {finalResult.bookingStatus === 'CONFIRMED'
                      ? 'Provider Confirmation Verified'
                      : finalResult.bookingStatus === 'REFUND_PENDING'
                        ? 'Provider Failed — Full Refund Initiated'
                        : finalResult.bookingStatus === 'PENDING_RECONCILIATION'
                          ? 'Payment Verified — Reconciling with Provider'
                          : 'Payment Declined'}
                  </h3>
                  <p className="text-sm text-ink-secondary">
                    {finalResult.message ||
                      `Your ${quote.mode.toLowerCase()} booking has been recorded with full state history.`}
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-2 text-left text-xs">
                    <div className="rounded-xl bg-surface border border-line p-3">
                      <div className="text-ink-muted">Booking Ref</div>
                      <div className="font-mono font-bold text-ink mt-0.5">{finalResult.clientReference}</div>
                    </div>
                    <div className="rounded-xl bg-surface border border-line p-3">
                      <div className="text-ink-muted">PNR / Voucher</div>
                      <div className="font-mono font-bold text-ink mt-0.5">
                        {finalResult.pnrOrVoucherCode || 'Pending / N/A'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Link
                    href={`/bookings/${finalResult.bookingId}`}
                    onClick={onClose}
                    className="flex-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    View Ticket & Timeline
                  </Link>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[48px] rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink hover:bg-muted"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
