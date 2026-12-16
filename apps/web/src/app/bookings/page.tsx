'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatInrFromMinor } from '@sutra/design-system';
import { ArrowRight, Briefcase, Lock } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import {
  BookingStatusBadge,
  EmptyState,
  ErrorState,
  IntegrationModeBadge,
  SkeletonCard,
} from '@/components/DesignPrimitives';

interface BookingSummary {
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
  refunds: Array<{ id: string; amountMinor: number; status: string }>;
  createdAt: string;
}

export default function BookingsVaultPage() {
  const { user, openAuthModal } = useApp();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['bookings', user?.id],
    queryFn: () => apiRequest<BookingSummary[]>('/bookings'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <EmptyState
          title="Sign in to open your Booking Vault"
          description="Every confirmed ticket, PNR, payment receipt, cancellation, and refund timeline is stored securely under your verified mobile account."
          action={
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Lock className="w-4 h-4" />
              Sign in with mobile OTP
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-ink">Booking Vault</h1>
            <p className="text-xs text-ink-secondary">
              Unified history across travel, mobility, food, transit &amp; entertainment (not a stored-value wallet).
            </p>
          </div>
        </div>
        <Link
          href="/travel?tab=bus"
          className="min-h-[42px] inline-flex items-center rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700"
        >
          + New sandbox booking
        </Link>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {error && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load bookings'}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && data && data.length === 0 && (
        <EmptyState
          title="No bookings yet"
          description="Try booking an Intercity Bus or Hotel in Sandbox mode to see verified payment receipts, PNRs, and event timelines."
          action={
            <Link
              href="/travel?tab=bus"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white"
            >
              Explore Intercity Buses
            </Link>
          }
        />
      )}

      {!isLoading && data && data.length > 0 && (
        <div className="space-y-3.5">
          {data.map((b) => (
            <Link
              key={b.id}
              href={`/bookings/${b.id}`}
              className="block rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-brand-400 transition-colors"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <BookingStatusBadge status={b.status} />
                    <IntegrationModeBadge mode={b.sourceMode} />
                    <span className="text-xs font-medium text-ink-muted">{b.categoryName}</span>
                  </div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-ink">{b.title}</h2>
                  <p className="text-xs text-ink-secondary">{b.subtitle}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted pt-1">
                    <span>Provider: <strong className="text-ink-secondary">{b.providerName}</strong></span>
                    <span className="font-mono">Ref: {b.clientReference}</span>
                    {b.pnrOrVoucherCode && (
                      <span className="font-mono text-[#0F6243] font-semibold">PNR: {b.pnrOrVoucherCode}</span>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <div className="font-display text-lg font-bold text-ink tabular-nums">
                    {formatInrFromMinor(b.amountMinor, b.currency)}
                  </div>
                  <div className="text-[11px] text-ink-muted tabular-nums">
                    {new Date(b.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </div>
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 pt-1">
                    <span>Ticket &amp; timeline</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
