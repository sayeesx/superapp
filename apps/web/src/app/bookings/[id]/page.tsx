'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { formatInrFromMinor } from '@sutra/design-system';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  HelpCircle,
  ShieldCheck,
  Ticket,
  XCircle,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import {
  BookingStatusBadge,
  ErrorState,
  FareBreakdownPanel,
  IntegrationModeBadge,
  SkeletonCard,
} from '@/components/DesignPrimitives';

interface BookingDetail {
  id: string;
  clientReference: string;
  providerBookingRef: string | null;
  pnrOrVoucherCode: string | null;
  status: string;
  amountMinor: number;
  currency: string;
  providerName: string;
  categoryName: string;
  title: string;
  subtitle: string;
  sourceMode: string;
  fareBreakdown: Array<{ code: string; label: string; amountMinor: number }>;
  cancellationPolicy: string;
  fulfilmentOwner: string;
  ticketDetails: Record<string, unknown> | null;
  payments: Array<{
    id: string;
    gateway: string;
    gatewayOrderRef: string;
    gatewayPaymentRef: string | null;
    amountMinor: number;
    status: string;
    verifiedAt: string | null;
  }>;
  refunds: Array<{
    id: string;
    amountMinor: number;
    status: string;
    reasonCode: string;
    createdAt: string;
  }>;
  events: Array<{
    id: string;
    eventType: string;
    fromStatus: string | null;
    toStatus: string;
    actorType: string;
    source: string;
    createdAt: string;
  }>;
}

export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const { pushToast } = useApp();
  const [cancelling, setCancelling] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportDesc, setSupportDesc] = useState('');
  const [supportBusy, setSupportBusy] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['booking-detail', params.id],
    queryFn: () => apiRequest<BookingDetail>(`/bookings/${params.id}`),
  });

  async function handleCancel() {
    if (!data) return;
    setCancelling(true);
    try {
      const res = await apiRequest<{ message: string }>(`/bookings/${data.id}/cancel`, {
        method: 'POST',
        body: { reasonCode: 'CHANGE_OF_PLANS' },
      });
      pushToast('Booking cancelled', 'success', res.message);
      await refetch();
    } catch (err) {
      pushToast(
        'Cancellation failed',
        'error',
        err instanceof ApiClientError ? err.error.message : 'Unable to cancel',
      );
    } finally {
      setCancelling(false);
    }
  }

  async function handleSupportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSupportBusy(true);
    try {
      await apiRequest('/support-cases', {
        method: 'POST',
        body: {
          bookingId: data.id,
          category: 'BOOKING_ISSUE',
          subject: supportSubject,
          description: supportDesc,
        },
      });
      pushToast('Support case opened', 'success', 'Visible in your Profile and Admin Operations Console.');
      setSupportOpen(false);
      setSupportSubject('');
      setSupportDesc('');
    } catch (err) {
      pushToast(
        'Unable to create support case',
        'error',
        err instanceof ApiClientError ? err.error.message : 'Please check inputs',
      );
    } finally {
      setSupportBusy(false);
    }
  }

  if (isLoading) return <SkeletonCard />;
  if (error || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Booking not found'}
        onRetry={() => refetch()}
      />
    );
  }

  const canCancel = data.status === 'CONFIRMED' || data.status === 'PENDING_RECONCILIATION';

  return (
    <div className="space-y-6">
      <Link
        href="/bookings"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Booking Vault
      </Link>

      {/* Ticket / Voucher Hero */}
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <BookingStatusBadge status={data.status} />
              <IntegrationModeBadge mode={data.sourceMode} />
              <span className="text-xs text-ink-muted">{data.categoryName}</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-ink">{data.title}</h1>
            <p className="text-sm text-ink-secondary">{data.subtitle}</p>
          </div>
          <div className="text-right">
            <div className="font-display text-2xl font-extrabold text-ink tabular-nums">
              {formatInrFromMinor(data.amountMinor, data.currency)}
            </div>
            <div className="text-xs text-ink-muted">Provider: {data.providerName}</div>
          </div>
        </div>

        {/* Confirmation Identifiers */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-line bg-canvas p-3.5">
            <div className="text-[11px] font-semibold uppercase text-ink-muted">Sutra Booking Ref</div>
            <div className="font-mono text-sm font-bold text-ink mt-1">{data.clientReference}</div>
          </div>
          <div className="rounded-2xl border border-line bg-canvas p-3.5">
            <div className="text-[11px] font-semibold uppercase text-ink-muted">Provider Reference</div>
            <div className="font-mono text-sm font-bold text-ink mt-1">
              {data.providerBookingRef || 'Pending provider confirmation'}
            </div>
          </div>
          <div className="rounded-2xl border border-[#A9DFC8] bg-[#E9F7F1] p-3.5">
            <div className="text-[11px] font-semibold uppercase text-[#0F6243] flex items-center gap-1">
              <Ticket className="w-3.5 h-3.5" /> PNR / Voucher Code
            </div>
            <div className="font-mono text-sm font-extrabold text-[#0F6243] mt-1">
              {data.pnrOrVoucherCode || 'Not issued'}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-3 pt-1">
          {canCancel && (
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancel}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#F7B7B7] bg-[#FDECEC] px-4 text-xs font-bold text-[#9E1F1F] hover:opacity-90 disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              {cancelling ? 'Cancelling with provider...' : 'Cancel booking & initiate refund'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSupportOpen((s) => !s)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-muted"
          >
            <HelpCircle className="w-4 h-4" />
            Get booking support
          </button>
        </div>

        {supportOpen && (
          <form onSubmit={handleSupportSubmit} className="rounded-2xl border border-line bg-canvas p-4 space-y-3">
            <div className="text-xs text-ink-secondary">
              Fulfilment &amp; refund decisions owned by: <strong className="text-ink">{data.fulfilmentOwner}</strong>
            </div>
            <input
              required
              minLength={4}
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="Short issue summary (e.g., Boarding point question)"
              className="w-full min-h-[44px] rounded-xl border border-line bg-surface px-3.5 text-sm"
            />
            <textarea
              required
              minLength={10}
              rows={3}
              value={supportDesc}
              onChange={(e) => setSupportDesc(e.target.value)}
              placeholder="Describe how we can help..."
              className="w-full rounded-xl border border-line bg-surface p-3.5 text-sm"
            />
            <button
              type="submit"
              disabled={supportBusy}
              className="min-h-[42px] rounded-xl bg-ink px-5 text-xs font-semibold text-white"
            >
              {supportBusy ? 'Submitting...' : 'Submit support case'}
            </button>
          </form>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Fare & Payment / Refund Records */}
        <div className="space-y-4">
          <FareBreakdownPanel
            items={data.fareBreakdown || []}
            totalMinor={data.amountMinor}
            currency={data.currency}
            cancellationPolicy={data.cancellationPolicy}
            fulfilmentOwner={data.fulfilmentOwner}
          />

          {data.payments.length > 0 && (
            <div className="rounded-2xl border border-line bg-surface p-4 space-y-2.5">
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#147A53]" /> Verified Payment Records
              </h2>
              {data.payments.map((p) => (
                <div key={p.id} className="rounded-xl bg-canvas p-3 text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-ink">
                    <span>{p.gateway}</span>
                    <span className="tabular-nums">{formatInrFromMinor(p.amountMinor)}</span>
                  </div>
                  <div className="text-ink-muted font-mono">
                    Order: {p.gatewayOrderRef} • Status: {p.status}
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.refunds.length > 0 && (
            <div className="rounded-2xl border border-[#B7CEF2] bg-[#EDF3FC] p-4 space-y-2">
              <h2 className="font-display text-sm font-bold text-[#1F3D75]">Refund Status</h2>
              {data.refunds.map((r) => (
                <div key={r.id} className="text-xs text-[#1F3D75] flex justify-between">
                  <span>{r.reasonCode.replaceAll('_', ' ')} ({r.status})</span>
                  <strong className="tabular-nums">{formatInrFromMinor(r.amountMinor)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Auditable State Machine Timeline */}
        <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-600" /> State Machine Event Timeline
          </h2>
          <ol className="space-y-3 border-l-2 border-line pl-4">
            {data.events.map((ev) => (
              <li key={ev.id} className="relative text-xs space-y-0.5">
                <span className="absolute -left-[23px] top-0.5 h-3.5 w-3.5 rounded-full bg-surface border-2 border-brand-600 flex items-center justify-center">
                  <CheckCircle2 className="w-2 h-2 text-brand-600" />
                </span>
                <div className="font-semibold text-ink">{ev.eventType.replaceAll('_', ' ')}</div>
                <div className="text-ink-secondary">
                  {ev.fromStatus ? `${ev.fromStatus} → ` : ''}
                  <strong>{ev.toStatus}</strong> • {ev.actorType} ({ev.source})
                </div>
                <div className="text-[11px] text-ink-muted tabular-nums">
                  {new Date(ev.createdAt).toLocaleString('en-IN')}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
