'use client';

import React from 'react';
import { formatInrFromMinor } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';

export function IntegrationModeBadge({ mode }: { mode: string }) {
  const config: Record<
    string,
    { label: string; className: string; icon: React.ReactNode }
  > = {
    LIVE_PARTNER: {
      label: 'Live Partner',
      className: 'bg-[#E9F7F1] text-[#0F6243] border-[#A9DFC8]',
      icon: <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    SANDBOX: {
      label: 'Sandbox Test',
      className: 'bg-[#EDF3FC] text-[#1F3D75] border-[#B7CEF2]',
      icon: <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    DEMO: {
      label: 'Demo Fixture',
      className: 'bg-[#FEF5E6] text-[#8C4E04] border-[#F3CF92]',
      icon: <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    DEEPLINK: {
      label: 'External Handoff',
      className: 'bg-[#F4F0EA] text-[#3D3832] border-[#DDD5CA]',
      icon: <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />,
    },
    UNAVAILABLE: {
      label: 'Unavailable',
      className: 'bg-[#FDECEC] text-[#9E1F1F] border-[#F7B7B7]',
      icon: <XCircle className="w-3.5 h-3.5" aria-hidden="true" />,
    },
  };

  const c = config[mode] ?? config['DEMO']!;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${c.className}`}
    >
      {c.icon}
      <span>{c.label}</span>
    </span>
  );
}

export function BookingStatusBadge({ status }: { status: string }) {
  const styles: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
    CONFIRMED: {
      label: 'Confirmed',
      cls: 'bg-[#E9F7F1] text-[#0F6243] border-[#A9DFC8]',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    PAYMENT_PENDING: {
      label: 'Awaiting Payment',
      cls: 'bg-[#FEF5E6] text-[#8C4E04] border-[#F3CF92]',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    PROVIDER_PENDING: {
      label: 'Confirming with Provider',
      cls: 'bg-[#EDF3FC] text-[#1F3D75] border-[#B7CEF2]',
      icon: <RefreshCw className="w-3.5 h-3.5" />,
    },
    PENDING_RECONCILIATION: {
      label: 'Reconciling Status',
      cls: 'bg-[#FEF5E6] text-[#8C4E04] border-[#F3CF92]',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
    },
    REFUND_PENDING: {
      label: 'Refund Processing',
      cls: 'bg-[#EDF3FC] text-[#1F3D75] border-[#B7CEF2]',
      icon: <RefreshCw className="w-3.5 h-3.5" />,
    },
    REFUNDED: {
      label: 'Refunded',
      cls: 'bg-[#E9F7F1] text-[#0F6243] border-[#A9DFC8]',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    CANCELLED: {
      label: 'Cancelled',
      cls: 'bg-[#F4F0EA] text-[#3D3832] border-[#DDD5CA]',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    PAYMENT_FAILED: {
      label: 'Payment Failed',
      cls: 'bg-[#FDECEC] text-[#9E1F1F] border-[#F7B7B7]',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
    PROVIDER_FAILED: {
      label: 'Provider Failed',
      cls: 'bg-[#FDECEC] text-[#9E1F1F] border-[#F7B7B7]',
      icon: <AlertCircle className="w-3.5 h-3.5" />,
    },
  };

  const s = styles[status] ?? {
    label: status.replaceAll('_', ' '),
    cls: 'bg-[#F4F0EA] text-[#3D3832] border-[#DDD5CA]',
    icon: <Clock className="w-3.5 h-3.5" />,
  };

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${s.cls}`}>
      {s.icon}
      <span>{s.label}</span>
    </span>
  );
}

export function FareBreakdownPanel({
  items,
  totalMinor,
  currency = 'INR',
  fareType,
  cancellationPolicy,
  fulfilmentOwner,
}: {
  items: Array<{ code: string; label: string; amountMinor: number }>;
  totalMinor: number;
  currency?: string;
  fareType?: string;
  cancellationPolicy?: string;
  fulfilmentOwner?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-muted/60 p-4 space-y-2.5 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-ink">Transparent fare breakdown</span>
        {fareType && (
          <span className="rounded-md bg-white border border-line px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
            {fareType} fare
          </span>
        )}
      </div>
      <div className="space-y-1.5">
        {items.map((item) => (
          <div key={item.code + item.label} className="flex items-center justify-between text-ink-secondary">
            <span>{item.label}</span>
            <span className="tabular-nums font-medium text-ink">
              {formatInrFromMinor(item.amountMinor, currency)}
            </span>
          </div>
        ))}
      </div>
      <div className="border-t border-line pt-2.5 flex items-center justify-between font-bold text-base text-ink">
        <span>Total payable</span>
        <span className="tabular-nums">{formatInrFromMinor(totalMinor, currency)}</span>
      </div>
      {cancellationPolicy && (
        <p className="text-xs text-ink-secondary leading-relaxed pt-1">
          <strong className="text-ink">Cancellation:</strong> {cancellationPolicy}
        </p>
      )}
      {fulfilmentOwner && (
        <p className="text-xs text-ink-muted">
          Fulfilled by <span className="font-medium text-ink-secondary">{fulfilmentOwner}</span>
        </p>
      )}
    </div>
  );
}

export function QuoteResultCard({
  quote,
  onSelect,
  actionLabel = 'Review & book',
}: {
  quote: QuoteItemView;
  onSelect: (quote: QuoteItemView) => void;
  actionLabel?: string;
}) {
  const isExternal = quote.mode === 'DEEPLINK' || !quote.supportsHostedCheckout;
  const expiresInMin = Math.max(
    0,
    Math.round((new Date(quote.expiresAt).getTime() - Date.now()) / 60_000),
  );

  return (
    <article className="rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-brand-400/60 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <IntegrationModeBadge mode={quote.mode} />
            <span className="text-xs font-medium text-ink-muted">{quote.providerName}</span>
            {quote.availabilityStatus === 'LIMITED' && (
              <span className="text-xs font-semibold text-[#8C4E04] bg-[#FEF5E6] px-2 py-0.5 rounded-full">
                Limited seats
              </span>
            )}
          </div>
          <h3 className="font-display text-base sm:text-lg font-bold text-ink leading-snug">
            {quote.title}
          </h3>
          <p className="text-sm text-ink-secondary">{quote.subtitle}</p>
        </div>

        <div className="text-right shrink-0">
          {isExternal ? (
            <div className="text-xs font-semibold text-ink-secondary">Live fare on provider</div>
          ) : (
            <>
              <div className="font-display text-xl sm:text-2xl font-bold text-ink tabular-nums">
                {formatInrFromMinor(quote.amountMinor, quote.currency)}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                {quote.fareType === 'ESTIMATED' ? 'Estimated fare' : 'Upfront incl. taxes'}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary tabular-nums">
          {quote.pickupEtaMinutes !== null && (
            <span>Pickup ETA: <strong className="text-ink">{quote.pickupEtaMinutes} min</strong></span>
          )}
          {quote.estimatedDurationMinutes !== null && (
            <span>Duration: <strong className="text-ink">{Math.floor(quote.estimatedDurationMinutes / 60) > 0 ? `${Math.floor(quote.estimatedDurationMinutes / 60)}h ` : ''}{quote.estimatedDurationMinutes % 60}m</strong></span>
          )}
          {!isExternal && (
            <span>Quote valid: <strong className="text-ink">{expiresInMin}m</strong></span>
          )}
        </div>

        {isExternal && quote.deepLinkUrl ? (
          <a
            href={quote.deepLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-ink/20 bg-muted px-4 py-2 text-sm font-semibold text-ink hover:bg-line/50 transition-colors"
          >
            <span>Open {quote.providerName}</span>
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onSelect(quote)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 active:scale-[0.99] transition-all"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </article>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 animate-pulse space-y-3" aria-busy="true">
      <div className="flex justify-between">
        <div className="h-5 w-28 rounded-full bg-muted" />
        <div className="h-6 w-20 rounded-lg bg-muted" />
      </div>
      <div className="h-5 w-2/3 rounded bg-muted" />
      <div className="h-4 w-1/2 rounded bg-muted" />
      <div className="h-10 w-full rounded-xl bg-muted mt-3" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center space-y-3">
      <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
      <p className="text-sm text-ink-secondary max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[#F7B7B7] bg-[#FDECEC] p-5 text-[#9E1F1F] space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <h3 className="font-semibold text-sm">{title}</h3>
          <p className="text-sm mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#9E1F1F] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
