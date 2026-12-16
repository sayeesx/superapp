'use client';

import React, { useEffect, useState } from 'react';
import type { QuoteItemView } from '@sutra/contracts';
import { ShoppingBag } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { CheckoutSheet } from '@/components/CheckoutSheet';
import { ErrorState, IntegrationModeBadge, QuoteResultCard, SkeletonCard } from '@/components/DesignPrimitives';

export default function ShoppingPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [selected, setSelected] = useState<QuoteItemView | null>(null);

  async function loadDeals() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ comparableQuotes: QuoteItemView[] }>('/searches', {
        method: 'POST',
        body: { categoryCode: 'shopping', passengers: 1 },
      });
      setQuotes(res.comparableQuotes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load curated deals');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDeals();
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-muted text-ink flex items-center justify-center">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-ink">Shopping & Curated Deals</h1>
            <p className="text-xs text-ink-secondary">ONDC Retail & Merchant Offers (Demo Catalogue)</p>
          </div>
        </div>
        <IntegrationModeBadge mode="DEMO" />
      </section>

      {loading && <SkeletonCard />}
      {error && <ErrorState message={error} onRetry={loadDeals} />}
      {!loading && !error && (
        <div className="space-y-3">
          {quotes.map((q) => (
            <QuoteResultCard key={q.id} quote={q} onSelect={setSelected} actionLabel="Order deal (Demo)" />
          ))}
        </div>
      )}

      <CheckoutSheet quote={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
