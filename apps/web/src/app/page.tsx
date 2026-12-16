'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { formatInrFromMinor } from '@sutra/design-system';
import {
  ArrowRight,
  BedDouble,
  Bus,
  Car,
  Film,
  Plane,
  Search,
  ShoppingBag,
  Sparkles,
  TrainFront,
  TramFront,
  UtensilsCrossed,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { COPY } from '@/lib/i18n';
import {
  BookingStatusBadge,
  ErrorState,
  IntegrationModeBadge,
  SkeletonCard,
} from '@/components/DesignPrimitives';

interface HomeResponse {
  environmentMode: string;
  city: string;
  categories: Array<{
    code: string;
    name: string;
    description: string;
    primaryMode: string;
    providerCount: number;
  }>;
  quickActions: Array<{
    id: string;
    label: string;
    categoryCode: string;
    route: string;
    mode: string;
  }>;
  popularServices: Array<{
    title: string;
    subtitle: string;
    categoryCode: string;
    mode: string;
    route: string;
  }>;
  relevantDeals: Array<{
    id: string;
    title: string;
    description: string;
    tag: string;
    mode: string;
  }>;
  recentSearches: Array<{
    id: string;
    categoryCode: string;
    categoryName: string;
    origin?: { name?: string };
    destination?: { name?: string };
    createdAt: string;
  }>;
  activeBookings: Array<{
    id: string;
    clientReference: string;
    status: string;
    title: string;
    subtitle: string;
    providerName: string;
    amountMinor: number;
    currency: string;
    pnrOrVoucherCode: string | null;
    sourceMode: string;
  }>;
}

const CATEGORY_META: Record<string, { href: string; icon: React.ComponentType<{ className?: string }>; tint: string }> = {
  mobility: { href: '/mobility', icon: Car, tint: 'bg-[#FFF4F0] text-brand-600' },
  travel_bus: { href: '/travel?tab=bus', icon: Bus, tint: 'bg-[#EDF3FC] text-[#1F3D75]' },
  travel_hotel: { href: '/travel?tab=hotel', icon: BedDouble, tint: 'bg-[#E9F7F1] text-[#0F6243]' },
  travel_flight: { href: '/travel?tab=flight', icon: Plane, tint: 'bg-[#EDF3FC] text-[#2B4C8C]' },
  travel_train: { href: '/travel?tab=train', icon: TrainFront, tint: 'bg-[#F4F0EA] text-[#3D3832]' },
  food: { href: '/food', icon: UtensilsCrossed, tint: 'bg-[#FEF5E6] text-[#8C4E04]' },
  entertainment: { href: '/entertainment', icon: Film, tint: 'bg-[#FFF4F0] text-[#A3381B]' },
  public_transit: { href: '/transit', icon: TramFront, tint: 'bg-[#E9F7F1] text-[#147A53]' },
  shopping: { href: '/shopping', icon: ShoppingBag, tint: 'bg-[#F4F0EA] text-ink' },
};

export default function HomePage() {
  const router = useRouter();
  const { user, city, locale } = useApp();
  const t = COPY[locale];
  const [searchInput, setSearchInput] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['home', city, user?.id],
    queryFn: () => apiRequest<HomeResponse>(`/home?city=${encodeURIComponent(city)}`),
  });

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!searchInput.trim()) return;
    router.push(`/search?q=${encodeURIComponent(searchInput.trim())}`);
  }

  return (
    <div className="space-y-8">
      {/* Hero Discovery Block */}
      <section className="rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-card">
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              <Sparkles className="w-3.5 h-3.5" />
              {user ? `Welcome back, ${user.displayName}` : `Discovering ${city}`}
            </span>
            <IntegrationModeBadge mode={data?.environmentMode || 'SANDBOX'} />
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink leading-[1.12]">
            {t.greeting}
          </h1>
          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-2xl">
            {t.subGreeting}
          </p>

          {/* Global Search Bar */}
          <form onSubmit={handleSearchSubmit} className="pt-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="relative flex-1">
                <span className="sr-only">Global service search</span>
                <Search className="w-5 h-5 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full min-h-[52px] rounded-2xl border border-line bg-canvas pl-12 pr-4 text-sm text-ink placeholder:text-ink-muted focus:bg-surface"
                />
              </label>
              <button
                type="submit"
                className="min-h-[52px] rounded-2xl bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700 transition-colors shrink-0"
              >
                Search Sutra
              </button>
            </div>
          </form>

          {/* Quick Action Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(data?.quickActions || [
              { id: '1', label: 'Kozhikode → Kochi Bus', route: '/travel?tab=bus&origin=Kozhikode&destination=Kochi', mode: 'SANDBOX' },
              { id: '2', label: 'Hotels in Bengaluru', route: '/travel?tab=hotel&destination=Bengaluru', mode: 'SANDBOX' },
              { id: '3', label: 'Airport Cab Compare', route: '/mobility?origin=MG%20Road&destination=Cochin%20Airport', mode: 'SANDBOX' },
              { id: '4', label: 'Biryani near me', route: '/food?cuisine=Biryani', mode: 'DEMO' },
              { id: '5', label: 'Metro QR Ticket', route: '/transit', mode: 'DEMO' },
            ]).map((qa) => (
              <Link
                key={qa.id}
                href={qa.route}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-brand-400 hover:bg-brand-50/40 transition-colors"
              >
                <span>{qa.label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-ink-muted" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {error && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to reach Sutra API.'}
          onRetry={() => refetch()}
        />
      )}

      {/* Active Bookings (when authenticated) */}
      {data && data.activeBookings.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-ink">Active bookings</h2>
            <Link href="/bookings" className="text-xs font-semibold text-brand-600 hover:underline">
              Open booking vault →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.activeBookings.map((b) => (
              <Link
                key={b.id}
                href={`/bookings/${b.id}`}
                className="rounded-2xl border border-line bg-surface p-4 shadow-card hover:border-brand-400 transition-colors flex items-start justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <BookingStatusBadge status={b.status} />
                    <IntegrationModeBadge mode={b.sourceMode} />
                  </div>
                  <div className="font-display font-bold text-ink truncate">{b.title}</div>
                  <div className="text-xs text-ink-secondary truncate">{b.subtitle}</div>
                  <div className="text-xs font-mono text-ink-muted">
                    Ref: {b.clientReference} {b.pnrOrVoucherCode ? `• PNR: ${b.pnrOrVoucherCode}` : ''}
                  </div>
                </div>
                <div className="text-right font-display font-bold text-ink tabular-nums shrink-0">
                  {formatInrFromMinor(b.amountMinor, b.currency)}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Service Categories Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-ink">{t.categoriesHeading}</h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Every category clearly discloses its current integration status.
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(data?.categories || []).map((cat, idx) => {
              const meta = CATEGORY_META[cat.code] || {
                href: '/search',
                icon: Sparkles,
                tint: 'bg-muted text-ink',
              };
              const Icon = meta.icon;
              return (
                <motion.div
                  key={cat.code}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.18) }}
                >
                  <Link
                    href={meta.href}
                    className="group flex h-full flex-col justify-between rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-brand-400 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${meta.tint}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <IntegrationModeBadge mode={cat.primaryMode} />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-ink group-hover:text-brand-600 transition-colors">
                          {cat.name}
                        </h3>
                        <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                          {cat.description}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-3 text-xs font-semibold text-brand-600">
                      <span>Explore {cat.name}</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Popular Services & Recent Searches */}
      {data && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <h2 className="font-display text-lg font-bold text-ink">Featured vertical slices</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {data.popularServices.map((svc) => (
                <Link
                  key={svc.title}
                  href={svc.route}
                  className="rounded-2xl border border-line bg-surface p-4 shadow-card hover:border-brand-400 transition-colors space-y-2"
                >
                  <IntegrationModeBadge mode={svc.mode} />
                  <h3 className="font-display text-sm font-bold text-ink">{svc.title}</h3>
                  <p className="text-xs text-ink-secondary">{svc.subtitle}</p>
                </Link>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-ink">Trust & value commitments</h2>
            <div className="space-y-3">
              {data.relevantDeals.map((deal) => (
                <div key={deal.id} className="rounded-2xl border border-line bg-surface p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-brand-700">
                      {deal.tag}
                    </span>
                    <IntegrationModeBadge mode={deal.mode} />
                  </div>
                  <h3 className="font-semibold text-sm text-ink">{deal.title}</h3>
                  <p className="text-xs text-ink-secondary leading-relaxed">{deal.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
