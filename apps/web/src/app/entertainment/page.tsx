'use client';

import React, { useEffect, useState } from 'react';
import { formatInrFromMinor } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { Film, Ticket } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { CheckoutSheet } from '@/components/CheckoutSheet';
import {
  ErrorState,
  IntegrationModeBadge,
  QuoteResultCard,
  SkeletonCard,
} from '@/components/DesignPrimitives';

export default function EntertainmentPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<QuoteItemView[]>([]);
  const [activeShow, setActiveShow] = useState<QuoteItemView | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>(['F4']);
  const [checkoutQuote, setCheckoutQuote] = useState<QuoteItemView | null>(null);

  async function loadShows() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        comparableQuotes: QuoteItemView[];
        externalHandoffs: QuoteItemView[];
      }>('/searches', {
        method: 'POST',
        body: { categoryCode: 'entertainment', passengers: 1 },
      });
      const all = [...res.comparableQuotes, ...res.externalHandoffs];
      setItems(all);
      const firstHosted = all.find((x) => x.supportsHostedCheckout);
      if (firstHosted) setActiveShow(firstHosted);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load entertainment listings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadShows();
  }, []);

  const seats: string[] = Array.isArray(activeShow?.metadata?.['seats'])
    ? (activeShow!.metadata['seats'] as string[])
    : ['F4', 'F5', 'F6', 'G7', 'G8'];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Movies, Cinemas & Live Events</h1>
          <p className="text-xs text-ink-secondary mt-1">
            Interactive cinema seat map demo plus transparent BookMyShow external handoff.
          </p>
        </div>
        <IntegrationModeBadge mode="DEMO" />
      </section>

      {loading && <SkeletonCard />}
      {error && <ErrorState message={error} onRetry={loadShows} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {items.map((item) => (
              <QuoteResultCard
                key={item.id}
                quote={item}
                onSelect={(q) => {
                  setActiveShow(q);
                  setSelectedSeats(['F4']);
                }}
                actionLabel="Choose seats"
              />
            ))}
          </div>

          {activeShow && (
            <aside className="rounded-3xl border border-line bg-surface p-5 shadow-card h-fit space-y-4">
              <div className="flex items-center gap-2 text-brand-600 text-xs font-bold uppercase tracking-wide">
                <Film className="w-4 h-4" /> Seat Selection (Demo)
              </div>
              <div>
                <h2 className="font-display font-bold text-ink">{activeShow.title}</h2>
                <p className="text-xs text-ink-secondary mt-0.5">{activeShow.subtitle}</p>
              </div>

              <div className="rounded-xl bg-muted py-1.5 text-center text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                Screen this way
              </div>

              <div className="grid grid-cols-4 gap-2">
                {seats.map((seat) => {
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
                      className={`min-h-[42px] rounded-xl border text-xs font-bold tabular-nums ${
                        active
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-line bg-canvas text-ink hover:bg-muted'
                      }`}
                    >
                      {seat}
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-line pt-3 flex items-center justify-between text-sm font-bold text-ink">
                <span>{selectedSeats.length} Seat(s): {selectedSeats.join(', ')}</span>
                <span className="tabular-nums">
                  {formatInrFromMinor(activeShow.amountMinor * selectedSeats.length)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setCheckoutQuote(activeShow)}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                <Ticket className="w-4 h-4" />
                Book demo e-ticket
              </button>
            </aside>
          )}
        </div>
      )}

      <CheckoutSheet
        quote={checkoutQuote}
        onClose={() => setCheckoutQuote(null)}
        extraPayload={{ selectedSeats }}
      />
    </div>
  );
}
