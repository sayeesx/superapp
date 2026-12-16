'use client';

import React, { useEffect, useState } from 'react';
import type { QuoteItemView } from '@sutra/contracts';
import { TramFront } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { CheckoutSheet } from '@/components/CheckoutSheet';
import { ErrorState, IntegrationModeBadge, QuoteResultCard, SkeletonCard } from '@/components/DesignPrimitives';

export default function TransitPage() {
  const [origin, setOrigin] = useState('Aluva Metro');
  const [destination, setDestination] = useState('MG Road Metro');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [selected, setSelected] = useState<QuoteItemView | null>(null);

  async function searchTransit() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ comparableQuotes: QuoteItemView[]; externalHandoffs: QuoteItemView[] }>(
        '/searches',
        {
          method: 'POST',
          body: {
            categoryCode: 'public_transit',
            origin: { name: origin },
            destination: { name: destination },
            passengers: 1,
          },
        },
      );
      setQuotes([...res.comparableQuotes, ...res.externalHandoffs]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load transit fares');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    searchTransit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-[#E9F7F1] text-[#147A53] flex items-center justify-center">
              <TramFront className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-ink">Metro & Public Transit</h1>
              <p className="text-xs text-ink-secondary">ONDC Transit QR Ticketing (Kochi Metro / Feeder Demo)</p>
            </div>
          </div>
          <IntegrationModeBadge mode="DEMO" />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            searchTransit();
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <input
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder="Origin station"
            className="min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
          />
          <input
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Destination station"
            className="min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
          />
          <button
            type="submit"
            className="min-h-[46px] rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
          >
            Check metro passes
          </button>
        </form>
      </section>

      {loading && <SkeletonCard />}
      {error && <ErrorState message={error} onRetry={searchTransit} />}
      {!loading && !error && (
        <div className="space-y-3">
          {quotes.map((q) => (
            <QuoteResultCard key={q.id} quote={q} onSelect={setSelected} actionLabel="Issue demo QR pass" />
          ))}
        </div>
      )}

      <CheckoutSheet quote={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
