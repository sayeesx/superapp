'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { formatInrFromMinor } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { Minus, Plus, ShoppingCart, UtensilsCrossed } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { CheckoutSheet } from '@/components/CheckoutSheet';
import {
  EmptyState,
  ErrorState,
  IntegrationModeBadge,
  QuoteResultCard,
  SkeletonCard,
} from '@/components/DesignPrimitives';

interface MenuItem {
  itemId: string;
  name: string;
  priceMinor: number;
  veg: boolean;
  customizable: boolean;
  addons: string[];
}

const CUISINES = ['All', 'Biryani', 'South Indian', 'Coffee', 'Groceries'];

function FoodInner() {
  const params = useSearchParams();
  const [cuisine, setCuisine] = useState(params.get('cuisine') || 'All');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restaurants, setRestaurants] = useState<QuoteItemView[]>([]);
  const [handoffs, setHandoffs] = useState<QuoteItemView[]>([]);

  const [activeRestaurant, setActiveRestaurant] = useState<QuoteItemView | null>(null);
  const [cart, setCart] = useState<
    Record<string, { item: MenuItem; quantity: number; customization?: string }>
  >({});
  const [checkoutQuote, setCheckoutQuote] = useState<QuoteItemView | null>(null);

  async function loadRestaurants(c = cuisine) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        comparableQuotes: QuoteItemView[];
        externalHandoffs: QuoteItemView[];
      }>('/searches', {
        method: 'POST',
        body: {
          categoryCode: 'food',
          cuisine: c === 'All' ? undefined : c,
          passengers: 1,
        },
      });
      setRestaurants(res.comparableQuotes);
      setHandoffs(res.externalHandoffs);
      if (res.comparableQuotes[0] && !activeRestaurant) {
        setActiveRestaurant(res.comparableQuotes[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restaurants');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRestaurants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const menu: MenuItem[] = Array.isArray(activeRestaurant?.metadata?.['menu'])
    ? (activeRestaurant!.metadata['menu'] as MenuItem[])
    : [];

  const cartEntries = Object.values(cart).filter((e) => e.quantity > 0);
  const cartSubtotal = cartEntries.reduce((s, e) => s + e.item.priceMinor * e.quantity, 0);

  function updateQty(item: MenuItem, delta: number, customization?: string) {
    setCart((prev) => {
      const existing = prev[item.itemId];
      const nextQty = Math.max(0, (existing?.quantity || 0) + delta);
      if (nextQty === 0) {
        const clone = { ...prev };
        delete clone[item.itemId];
        return clone;
      }
      return {
        ...prev,
        [item.itemId]: {
          item,
          quantity: nextQty,
          customization: customization ?? existing?.customization,
        },
      };
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-ink">
              Food, Local Kitchens & Groceries
            </h1>
            <p className="text-xs text-ink-secondary mt-1">
              Explore ONDC F&amp;B demo catalogues with customisable carts, plus clearly labelled Swiggy external handoff.
            </p>
          </div>
          <IntegrationModeBadge mode="DEMO" />
        </div>

        <div className="flex flex-wrap gap-2">
          {CUISINES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCuisine(c);
                loadRestaurants(c);
              }}
              className={`min-h-[38px] rounded-full border px-4 text-xs font-semibold ${
                cuisine === c
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-line bg-canvas text-ink-secondary hover:text-ink'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      {loading && <SkeletonCard />}
      {error && <ErrorState message={error} onRetry={() => loadRestaurants()} />}

      {!loading && !error && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Restaurant List */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-bold text-ink">Merchants & Kitchens</h2>
            {restaurants.length === 0 ? (
              <EmptyState title="No kitchens matched" description="Try switching to All cuisines." />
            ) : (
              restaurants.map((r) => {
                const selected = activeRestaurant?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setActiveRestaurant(r);
                      setCart({});
                    }}
                    className={`w-full text-left rounded-2xl border p-4 transition-colors space-y-1.5 ${
                      selected
                        ? 'border-brand-600 bg-brand-50/40 shadow-card'
                        : 'border-line bg-surface hover:border-brand-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <IntegrationModeBadge mode={r.mode} />
                      <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                        {r.pickupEtaMinutes} mins
                      </span>
                    </div>
                    <div className="font-display font-bold text-ink">{r.title}</div>
                    <div className="text-xs text-ink-secondary">{r.subtitle}</div>
                  </button>
                );
              })
            )}

            {/* Swiggy External Handoff */}
            <div className="pt-2 space-y-2">
              {handoffs.map((h) => (
                <QuoteResultCard key={h.id} quote={h} onSelect={() => {}} />
              ))}
            </div>
          </div>

          {/* Menu & Customisation */}
          <div className="lg:col-span-2 space-y-4">
            {activeRestaurant ? (
              <div className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed className="w-4 h-4 text-brand-600" />
                      <span className="text-xs font-semibold text-ink-muted">Interactive Menu (Demo)</span>
                    </div>
                    <h2 className="font-display text-xl font-bold text-ink mt-1">
                      {activeRestaurant.title}
                    </h2>
                    <p className="text-xs text-ink-secondary">{activeRestaurant.subtitle}</p>
                  </div>
                  <IntegrationModeBadge mode={activeRestaurant.mode} />
                </div>

                <div className="space-y-3">
                  {menu.map((item) => {
                    const qty = cart[item.itemId]?.quantity || 0;
                    return (
                      <div
                        key={item.itemId}
                        className="rounded-2xl border border-line/80 bg-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block h-3 w-3 rounded-sm border ${
                                item.veg ? 'border-[#147A53] bg-[#147A53]' : 'border-[#9E1F1F] bg-[#9E1F1F]'
                              }`}
                              title={item.veg ? 'Vegetarian' : 'Non-vegetarian'}
                            />
                            <h3 className="font-semibold text-sm text-ink">{item.name}</h3>
                          </div>
                          <div className="text-sm font-bold text-ink tabular-nums">
                            {formatInrFromMinor(item.priceMinor)}
                          </div>
                          {item.addons.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {item.addons.map((addon) => (
                                <button
                                  key={addon}
                                  type="button"
                                  onClick={() => updateQty(item, qty === 0 ? 1 : 0, addon)}
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                                    cart[item.itemId]?.customization === addon
                                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                                      : 'border-line bg-surface text-ink-secondary'
                                  }`}
                                >
                                  + {addon}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateQty(item, 1)}
                              className="min-h-[42px] rounded-xl border border-brand-600 bg-surface px-4 text-xs font-bold text-brand-600 hover:bg-brand-50"
                            >
                              Add +
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-xl border border-brand-600 bg-surface">
                              <button
                                type="button"
                                onClick={() => updateQty(item, -1)}
                                aria-label="Decrease quantity"
                                className="h-10 w-10 flex items-center justify-center text-brand-600"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <span className="w-7 text-center text-sm font-bold tabular-nums">{qty}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(item, 1)}
                                aria-label="Increase quantity"
                                className="h-10 w-10 flex items-center justify-center text-brand-600"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Cart Footer */}
                {cartEntries.length > 0 && (
                  <div className="rounded-2xl bg-ink text-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ShoppingCart className="w-5 h-5 text-brand-400" />
                      <div>
                        <div className="text-xs text-white/70">
                          {cartEntries.reduce((s, e) => s + e.quantity, 0)} item(s) • + ₹35 delivery + 5% GST
                        </div>
                        <div className="font-display font-bold text-base tabular-nums">
                          {formatInrFromMinor(cartSubtotal + 3500 + Math.round(cartSubtotal * 0.05))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCheckoutQuote(activeRestaurant)}
                      className="min-h-[44px] rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-500"
                    >
                      Proceed to demo checkout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState title="Select a restaurant" description="Choose any kitchen on the left to browse its menu." />
            )}
          </div>
        </div>
      )}

      <CheckoutSheet
        quote={checkoutQuote}
        onClose={() => setCheckoutQuote(null)}
        extraPayload={{
          cartItems: cartEntries.map((e) => ({
            itemId: e.item.itemId,
            name: e.item.name,
            quantity: e.quantity,
            unitPriceMinor: e.item.priceMinor,
            customization: e.customization,
          })),
        }}
      />
    </div>
  );
}

export default function FoodPage() {
  return (
    <Suspense fallback={<SkeletonCard />}>
      <FoodInner />
    </Suspense>
  );
}
