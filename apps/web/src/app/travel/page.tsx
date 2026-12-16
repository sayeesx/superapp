'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { QuoteItemView } from '@sutra/contracts';
import { BedDouble, Bus, Calendar, Plane, TrainFront, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { CheckoutSheet } from '@/components/CheckoutSheet';
import {
  EmptyState,
  ErrorState,
  IntegrationModeBadge,
  QuoteResultCard,
  SkeletonCard,
} from '@/components/DesignPrimitives';

type TravelTab = 'bus' | 'hotel' | 'flight' | 'train';

const TAB_CONFIG: Record<
  TravelTab,
  { label: string; categoryCode: string; mode: string; icon: React.ComponentType<{ className?: string }> }
> = {
  bus: { label: 'Intercity Buses', categoryCode: 'travel_bus', mode: 'SANDBOX', icon: Bus },
  hotel: { label: 'Hotels', categoryCode: 'travel_hotel', mode: 'SANDBOX', icon: BedDouble },
  flight: { label: 'Flights', categoryCode: 'travel_flight', mode: 'DEMO', icon: Plane },
  train: { label: 'Trains (IRCTC)', categoryCode: 'travel_train', mode: 'DEEPLINK', icon: TrainFront },
};

function TravelInner() {
  const params = useSearchParams();
  const initialTab = (params.get('tab') as TravelTab) || 'bus';
  const [tab, setTab] = useState<TravelTab>(TAB_CONFIG[initialTab] ? initialTab : 'bus');

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const dayAfter = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

  const [origin, setOrigin] = useState(params.get('origin') || 'Kozhikode');
  const [destination, setDestination] = useState(params.get('destination') || 'Kochi');
  const [date, setDate] = useState(tomorrow);
  const [returnDate, setReturnDate] = useState(dayAfter);
  const [passengers, setPassengers] = useState(1);
  const [rooms, setRooms] = useState(1);
  const [simMode, setSimMode] = useState<'NONE' | 'PRICE_CHANGE' | 'QUOTE_EXPIRED'>('NONE');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [handoffs, setHandoffs] = useState<QuoteItemView[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<QuoteItemView | null>(null);

  async function runSearch(activeTab = tab, activeSim = simMode) {
    setLoading(true);
    setError(null);
    try {
      const cfg = TAB_CONFIG[activeTab];
      const res = await apiRequest<{
        comparableQuotes: QuoteItemView[];
        externalHandoffs: QuoteItemView[];
      }>('/searches', {
        method: 'POST',
        body: {
          categoryCode: cfg.categoryCode,
          origin: activeTab === 'hotel' ? undefined : { name: origin },
          destination: { name: activeTab === 'hotel' && destination === 'Kochi' && !params.get('destination') ? 'Bengaluru' : destination },
          date,
          returnDate: activeTab === 'hotel' ? returnDate : undefined,
          passengers,
          rooms: activeTab === 'hotel' ? rooms : undefined,
          simulateFailureMode: activeTab === 'bus' ? activeSim : 'NONE',
        },
      });
      setQuotes(res.comparableQuotes);
      setHandoffs(res.externalHandoffs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch travel options');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runSearch(tab, simMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-ink">Travel Booking Hub</h1>
            <p className="text-xs text-ink-secondary mt-1">
              End-to-end sandbox bookings for Intercity Buses & Hotels, demo flights, and transparent IRCTC rail handoff.
            </p>
          </div>
          <IntegrationModeBadge mode={TAB_CONFIG[tab].mode} />
        </div>

        {/* Travel Mode Tabs */}
        <div className="flex flex-wrap gap-2" role="tablist">
          {(Object.keys(TAB_CONFIG) as TravelTab[]).map((key) => {
            const cfg = TAB_CONFIG[key];
            const Icon = cfg.icon;
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-line bg-canvas text-ink hover:bg-muted'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{cfg.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(tab, simMode);
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          {tab !== 'hotel' && (
            <label className="block">
              <span className="text-xs font-semibold text-ink-secondary mb-1 block">From</span>
              <input
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
              />
            </label>
          )}
          <label className="block">
            <span className="text-xs font-semibold text-ink-secondary mb-1 block">
              {tab === 'hotel' ? 'City / Area' : 'To'}
            </span>
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-ink-secondary mb-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> {tab === 'hotel' ? 'Check-in' : 'Travel date'}
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm tabular-nums"
            />
          </label>

          {tab === 'hotel' ? (
            <label className="block">
              <span className="text-xs font-semibold text-ink-secondary mb-1 block">Check-out</span>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm tabular-nums"
              />
            </label>
          ) : null}

          <label className="block">
            <span className="text-xs font-semibold text-ink-secondary mb-1 flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> {tab === 'hotel' ? 'Guests & rooms' : 'Travellers'}
            </span>
            <div className="flex gap-2">
              <select
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="flex-1 min-h-[46px] rounded-xl border border-line bg-canvas px-3 text-sm tabular-nums"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} {tab === 'hotel' ? 'Guest' : 'Pax'}
                    {n > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
              {tab === 'hotel' && (
                <select
                  value={rooms}
                  onChange={(e) => setRooms(Number(e.target.value))}
                  className="w-24 min-h-[46px] rounded-xl border border-line bg-canvas px-2 text-sm tabular-nums"
                >
                  {[1, 2, 3].map((r) => (
                    <option key={r} value={r}>
                      {r} Rm
                    </option>
                  ))}
                </select>
              )}
            </div>
          </label>

          <button
            type="submit"
            className="min-h-[46px] rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Search {TAB_CONFIG[tab].label.split(' ')[0]}
          </button>
        </form>

        {/* Sandbox Failure Simulator Selector for Bus Vertical Slice */}
        {tab === 'bus' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs">
            <span className="font-semibold text-ink-secondary">Sandbox revalidation test:</span>
            {[
              { id: 'NONE', label: 'Normal Quote' },
              { id: 'PRICE_CHANGE', label: 'Simulate +₹50 Price Change' },
              { id: 'QUOTE_EXPIRED', label: 'Simulate Expired Quote' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  const next = m.id as typeof simMode;
                  setSimMode(next);
                  runSearch('bus', next);
                }}
                className={`rounded-full border px-3 py-1 font-semibold ${
                  simMode === m.id
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-line bg-canvas text-ink-secondary'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {loading && (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => runSearch(tab, simMode)} />}

      {!loading && !error && (
        <div className="space-y-4">
          {quotes.map((q) => (
            <QuoteResultCard
              key={q.id}
              quote={q}
              onSelect={setSelectedQuote}
              actionLabel={tab === 'hotel' ? 'Select room & book' : 'Select seat & book'}
            />
          ))}
          {handoffs.map((h) => (
            <QuoteResultCard key={h.id} quote={h} onSelect={() => {}} />
          ))}
          {quotes.length === 0 && handoffs.length === 0 && (
            <EmptyState
              title="No itineraries found"
              description="Try adjusting your route, date, or city to view available sandbox/demo options."
            />
          )}
        </div>
      )}

      <CheckoutSheet quote={selectedQuote} onClose={() => setSelectedQuote(null)} />
    </div>
  );
}

export default function TravelPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <TravelInner />
    </Suspense>
  );
}
