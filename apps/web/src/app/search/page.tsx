'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Search } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { EmptyState, ErrorState, IntegrationModeBadge, SkeletonCard } from '@/components/DesignPrimitives';

const SAMPLE_QUERIES = [
  'Kozhikode to Kochi',
  'Airport taxi',
  'Biryani near me',
  'Movie tickets',
  'Hotels in Bengaluru',
  'Train tickets',
  'Metro tickets',
];

function GlobalSearchInner() {
  const params = useSearchParams();
  const { city } = useApp();
  const initialQ = params.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{
    query: string;
    routedIntents: Array<{
      categoryCode: string;
      title: string;
      subtitle: string;
      route: string;
      mode: string;
    }>;
  } | null>(null);

  async function runSearch(term: string) {
    if (!term.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{
        query: string;
        routedIntents: Array<{
          categoryCode: string;
          title: string;
          subtitle: string;
          route: string;
          mode: string;
        }>;
      }>(`/search/global?q=${encodeURIComponent(term.trim())}&city=${encodeURIComponent(city)}`);
      setResults(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialQ) {
      setQuery(initialQ);
      runSearch(initialQ);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQ]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-ink">Global Service Search</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Search naturally across mobility, intercity buses, hotels, flights, food, movies, trains, and metro transit.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Try "Kozhikode to Kochi", "Airport taxi", "Biryani near me"...'
              className="w-full min-h-[48px] rounded-2xl border border-line bg-canvas pl-12 pr-4 text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] rounded-2xl bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Route search
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                runSearch(sample);
              }}
              className="min-h-[36px] rounded-full border border-line bg-canvas px-3.5 text-xs font-semibold text-ink hover:border-brand-500"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {error && <ErrorState message={error} onRetry={() => runSearch(query)} />}

      {!loading && results && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold text-ink">
            Category matches for “{results.query}”
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {results.routedIntents.map((intent) => (
              <Link
                key={intent.route + intent.title}
                href={intent.route}
                className="group rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-brand-500 transition-colors flex items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <IntegrationModeBadge mode={intent.mode} />
                  <h3 className="font-display text-base font-bold text-ink group-hover:text-brand-600">
                    {intent.title}
                  </h3>
                  <p className="text-xs text-ink-secondary">{intent.subtitle}</p>
                </div>
                <ArrowRight className="w-5 h-5 text-ink-muted shrink-0 group-hover:text-brand-600" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {!loading && !results && !error && (
        <EmptyState
          title="Start typing or pick an example above"
          description="Sutra routes your query directly to the right service category while keeping provider integration modes transparent."
        />
      )}
    </div>
  );
}

export default function GlobalSearchPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <GlobalSearchInner />
    </Suspense>
  );
}
