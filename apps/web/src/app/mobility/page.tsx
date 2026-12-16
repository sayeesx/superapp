'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { QuoteItemView } from '@sutra/contracts';
import { ArrowRightLeft, Car, Info, MapPin, Navigation, ShieldAlert } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { CheckoutSheet } from '@/components/CheckoutSheet';
import {
  EmptyState,
  ErrorState,
  IntegrationModeBadge,
  QuoteResultCard,
  SkeletonCard,
} from '@/components/DesignPrimitives';

interface MobilitySearchResponse {
  searchId: string;
  comparableQuotes: QuoteItemView[];
  externalHandoffs: QuoteItemView[];
  providerReports: Array<{
    providerCode: string;
    providerName: string;
    mode: string;
    status: string;
    latencyMs: number;
    message?: string;
  }>;
}

const VEHICLES = ['ALL', 'AUTO', 'BIKE', 'MINI', 'SEDAN', 'AIRPORT'] as const;
const SORTS = [
  { id: 'CHEAPEST', label: 'Cheapest' },
  { id: 'FASTEST_PICKUP', label: 'Fastest Pickup' },
  { id: 'SHORTEST_JOURNEY', label: 'Shortest Journey' },
] as const;

function MobilityInner() {
  const params = useSearchParams();
  const { user, city } = useApp();

  const [pickup, setPickup] = useState(params.get('origin') || `MG Road, ${city}`);
  const [drop, setDrop] = useState(params.get('destination') || 'Cochin International Airport');
  const [vehicle, setVehicle] = useState<(typeof VEHICLES)[number]>('ALL');
  const [sortBy, setSortBy] = useState<'CHEAPEST' | 'FASTEST_PICKUP' | 'SHORTEST_JOURNEY'>('CHEAPEST');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MobilitySearchResponse | null>(null);
  const [selectedQuote, setSelectedQuote] = useState<QuoteItemView | null>(null);

  async function runSearch(nextSort = sortBy, nextVehicle = vehicle) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<MobilitySearchResponse>('/searches', {
        method: 'POST',
        body: {
          categoryCode: 'mobility',
          origin: { name: pickup },
          destination: { name: drop },
          vehiclePreference: nextVehicle,
          sortBy: nextSort,
          passengers: 1,
        },
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query mobility providers');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      {/* Pickup / Drop + Corridor Map Visual */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-3xl border border-line bg-surface p-6 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-ink">
                Mobility & Compliant Ride Comparison
              </h1>
              <p className="text-xs text-ink-secondary mt-1">
                Compares only providers whose terms explicitly permit competitive comparison (e.g., ONDC Open Mobility).
              </p>
            </div>
            <IntegrationModeBadge mode="SANDBOX" />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch();
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-ink-secondary flex items-center gap-1 mb-1">
                  <MapPin className="w-3.5 h-3.5 text-[#147A53]" /> Pickup location
                </span>
                <input
                  required
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-ink-secondary flex items-center gap-1 mb-1">
                  <Navigation className="w-3.5 h-3.5 text-brand-600" /> Destination
                </span>
                <input
                  required
                  value={drop}
                  onChange={(e) => setDrop(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
                />
              </label>
            </div>

            {/* Saved Locations Quick Chips */}
            {user?.savedLocations && user.savedLocations.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-ink-muted font-medium">Saved places:</span>
                {user.savedLocations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setDrop(loc.addressLine)}
                    className="rounded-full border border-line bg-canvas px-3 py-1 font-semibold text-ink hover:border-brand-500"
                  >
                    {loc.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-1.5">
                {VEHICLES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      setVehicle(v);
                      runSearch(sortBy, v);
                    }}
                    className={`min-h-[36px] rounded-full px-3 text-xs font-semibold border transition-colors ${
                      vehicle === v
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {v === 'ALL' ? 'All rides' : v}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const p = pickup;
                    setPickup(drop);
                    setDrop(p);
                  }}
                  aria-label="Swap pickup and drop"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-line hover:bg-muted"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Compare rides
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Route Corridor Visual Card (No fabricated GPS tracking) */}
        <div className="rounded-3xl border border-line bg-[#1D1B18] text-white p-6 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/70">
              Route Preview
            </span>
            <Car className="w-5 h-5 text-brand-400" />
          </div>
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3">
              <div className="mt-1 h-3 w-3 rounded-full bg-[#38B783] ring-4 ring-[#38B783]/20 shrink-0" />
              <div>
                <div className="text-[11px] uppercase tracking-wide text-white/60">Pickup</div>
                <div className="text-sm font-semibold">{pickup}</div>
              </div>
            </div>
            <div className="ml-1.5 border-l-2 border-dashed border-white/25 h-6" />
            <div className="flex items-start gap-3">
              <div className="mt-1 h-3 w-3 rounded-full bg-brand-400 ring-4 ring-brand-400/20 shrink-0" />
              <div>
                <div className="text-[11px] uppercase tracking-wide text-white/60">Destination</div>
                <div className="text-sm font-semibold">{drop}</div>
              </div>
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-xs text-white/80 leading-relaxed">
            Live map tile rendering uses Google Maps Platform once a billed Maps API key is provisioned; route fares are fetched strictly from permitted adapters.
          </div>
        </div>
      </section>

      {/* Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ink-secondary">Sort comparable rides:</span>
          {SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSortBy(s.id);
                runSearch(s.id, vehicle);
              }}
              className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                sortBy === s.id
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-line bg-surface text-ink-secondary'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => runSearch()} />}

      {!loading && data && (
        <div className="space-y-6">
          {/* Comparable Providers */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink">
                Comparable rides ({data.comparableQuotes.length})
              </h2>
              <span className="text-xs text-ink-muted">
                Estimated vs Upfront fares clearly distinguished
              </span>
            </div>
            {data.comparableQuotes.length === 0 ? (
              <EmptyState
                title="No comparable rides for this filter"
                description="Try selecting 'All rides' to view Autos, Bikes, Cabs, and Airport transfers."
              />
            ) : (
              <div className="space-y-3">
                {data.comparableQuotes.map((q) => (
                  <QuoteResultCard key={q.id} quote={q} onSelect={setSelectedQuote} actionLabel="Book ride" />
                ))}
              </div>
            )}
          </section>

          {/* Separated External Handoff Providers */}
          <section className="space-y-3">
            <div className="rounded-2xl border border-line bg-muted/60 p-4 flex items-start gap-2.5 text-xs text-ink-secondary">
              <Info className="w-4 h-4 text-ink shrink-0 mt-0.5" />
              <p>
                <strong className="text-ink">Compliance separation:</strong> Providers whose API terms prohibit competitive fare comparison or lack an active commercial API agreement are never mixed into price rankings and never scraped. You can continue directly on their official platforms below.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.externalHandoffs.map((h) => (
                <QuoteResultCard key={h.id} quote={h} onSelect={() => {}} />
              ))}
            </div>

            {/* Unavailable Providers transparency */}
            {data.providerReports
              .filter((r) => r.status === 'UNAVAILABLE')
              .map((u) => (
                <div
                  key={u.providerCode}
                  className="rounded-2xl border border-line bg-surface p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#9E1F1F]" />
                    <div>
                      <div className="font-semibold text-sm text-ink">{u.providerName}</div>
                      <div className="text-xs text-ink-secondary">{u.message}</div>
                    </div>
                  </div>
                  <IntegrationModeBadge mode="UNAVAILABLE" />
                </div>
              ))}
          </section>
        </div>
      )}

      <CheckoutSheet quote={selectedQuote} onClose={() => setSelectedQuote(null)} />
    </div>
  );
}

export default function MobilityPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <MobilityInner />
    </Suspense>
  );
}
