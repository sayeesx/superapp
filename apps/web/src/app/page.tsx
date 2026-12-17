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
  Clock,
  Film,
  MapPin,
  Plane,
  Search,
  ShoppingBasket,
  Sparkles,
  Star,
  TrainFront,
  TramFront,
  UtensilsCrossed,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { FEATURED_KITCHENS, FOOD_CRAVINGS } from '@/lib/media';
import {
  BookingStatusBadge,
  ErrorState,
  IntegrationModeBadge,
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

const CITY_THEMES: Record<string, { area: string; tagline: string; badgeClass: string }> = {
  Kochi: {
    area: 'MG Road, Ernakulam',
    tagline: 'Water Metro • Airport Cabs • Malabar Kitchens',
    badgeClass: 'bg-[#E6FAF0] text-[#007032]',
  },
  Bengaluru: {
    area: 'Indiranagar, 100 Feet Rd',
    tagline: 'Namma Metro • Airport Flyers • Filter Coffee',
    badgeClass: 'bg-[#EEF2FF] text-[#3730A3]',
  },
  Kozhikode: {
    area: 'Beach Road, SM Street',
    tagline: 'Malabar Biryani • Intercity Buses • Coastal Rides',
    badgeClass: 'bg-[#FFF3EB] text-[#C2410C]',
  },
  Mumbai: {
    area: 'Bandra West, Pali Hill',
    tagline: 'Kaali-Peeli & Cabs • Local Trains • Late-Night Food',
    badgeClass: 'bg-[#FEF5E6] text-[#9A3412]',
  },
  'Delhi NCR': {
    area: 'Connaught Place, Central Delhi',
    tagline: 'Delhi Metro • Airport Express • North Indian Classics',
    badgeClass: 'bg-[#FDF2F8] text-[#9D174D]',
  },
  Chennai: {
    area: 'Anna Nagar, 2nd Avenue',
    tagline: 'Chennai Metro • OMR Cabs • Classic South Indian',
    badgeClass: 'bg-[#ECFDF5] text-[#065F46]',
  },
};

const CATEGORY_ICON_TILES: Record<
  string,
  {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    tileBg: string;
    iconColor: string;
    promo?: string;
  }
> = {
  mobility: { label: 'Ride', href: '/mobility', icon: Car, tileBg: 'bg-[#F1F3F5]', iconColor: 'text-[#111418]', promo: '2 min' },
  food: { label: 'Food', href: '/food', icon: UtensilsCrossed, tileBg: 'bg-[#FFF4EB]', iconColor: 'text-[#FC8019]', promo: '50% off' },
  travel_bus: { label: 'Intercity', href: '/travel?tab=bus', icon: Bus, tileBg: 'bg-[#EFF5FF]', iconColor: 'text-[#1D5FD1]' },
  travel_hotel: { label: 'Hotels', href: '/travel?tab=hotel', icon: BedDouble, tileBg: 'bg-[#F4F0FF]', iconColor: 'text-[#6938EF]' },
  travel_flight: { label: 'Flights', href: '/travel?tab=flight', icon: Plane, tileBg: 'bg-[#EDF8FF]', iconColor: 'text-[#0277BD]' },
  travel_train: { label: 'Trains', href: '/travel?tab=train', icon: TrainFront, tileBg: 'bg-[#FEF7EC]', iconColor: 'text-[#B45309]' },
  public_transit: { label: 'Metro', href: '/transit', icon: TramFront, tileBg: 'bg-[#EBF9F1]', iconColor: 'text-[#008E3F]', promo: 'QR' },
  entertainment: { label: 'Movies', href: '/entertainment', icon: Film, tileBg: 'bg-[#FDF2F8]', iconColor: 'text-[#BE185D]' },
  shopping: { label: 'Instamart', href: '/shopping', icon: ShoppingBasket, tileBg: 'bg-[#FFF3EB]', iconColor: 'text-[#EA580C]' },
};

export default function HomePage() {
  const router = useRouter();
  const { user, city } = useApp();
  const [searchInput, setSearchInput] = useState('');
  const place = CITY_THEMES[city] || CITY_THEMES['Kochi']!;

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
      {/* Place-Themed Header & Uber Search Bar */}
      <section className="rounded-3xl bg-surface p-5 sm:p-6 shadow-card border border-line/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${place.badgeClass}`}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{city} • {place.area}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              {user ? `Where to, ${user.displayName}?` : `${place.tagline}`}
            </h1>
          </div>
          <IntegrationModeBadge mode={data?.environmentMode || 'SANDBOX'} />
        </div>

        <form onSubmit={handleSearchSubmit}>
          <div className="flex items-center gap-2 rounded-full bg-[#EFEFEF] p-1.5 pl-4 focus-within:ring-2 focus-within:ring-ink focus-within:bg-surface transition-all">
            <Search className="w-4 h-4 text-ink shrink-0" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search for cab, food, stationery, metro, hotels..."
              aria-label="Global service search"
              className="w-full bg-transparent text-xs sm:text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none py-1.5 truncate"
            />
            <button
              type="submit"
              className="min-h-[38px] rounded-full bg-ink px-5 text-xs font-bold text-white hover:bg-ink/90 transition-colors shrink-0"
            >
              Search
            </button>
          </div>
        </form>
      </section>

      {error && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to reach Sutra API.'}
          onRetry={() => refetch()}
        />
      )}

      {/* 2-Up Uber + Swiggy Style Icon Hero Bento (Clean Icons, No Cluttered Photos) */}
      <section aria-label="Featured services" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          href="/mobility"
          className="group rounded-3xl border border-[#E5E7EB] bg-[#F3F4F6] p-6 shadow-card hover:border-ink/40 transition-all flex items-center justify-between gap-4"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                <Clock className="w-3 h-3" /> 2 MIN ETA
              </span>
              <span className="text-[11px] font-bold text-ink-muted">Sandbox</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              Rides
            </h2>
            <p className="text-sm text-ink-secondary max-w-xs">
              Compare autos, sedans &amp; airport cabs with upfront transparent fares.
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white px-4 py-2 text-xs font-extrabold mt-1 group-hover:gap-2.5 transition-all">
              <span>Where to?</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-3xl bg-white shadow-card shrink-0 group-hover:scale-105 transition-transform">
            <Car className="w-11 h-11 text-ink" />
          </div>
        </Link>

        <Link
          href="/food"
          className="group rounded-3xl border border-[#FFE0C7] bg-[#FFF4EB] p-6 shadow-card hover:border-[#FC8019] transition-all flex items-center justify-between gap-4"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FC8019] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                UP TO 50% OFF
              </span>
              <span className="text-[11px] font-bold text-[#B45309]">Demo Menu</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              Food
            </h2>
            <p className="text-sm text-ink-secondary max-w-xs">
              Biryani, ghee roast dosa &amp; local favorites delivered fast in {city}.
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FC8019] text-white px-4 py-2 text-xs font-extrabold mt-1 group-hover:gap-2.5 transition-all">
              <span>Order now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-3xl bg-white shadow-card shrink-0 group-hover:scale-105 transition-transform">
            <UtensilsCrossed className="w-11 h-11 text-[#FC8019]" />
          </div>
        </Link>
      </section>

      {/* Exact Careem-Style 4x2 Soft-Gray 3D Icon Category Grid (Matches Reference Image 1) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold text-ink">All categories</h2>
          <Link href="/search" className="text-xs font-bold text-[#0D8D5C] hover:underline">
            See all →
          </Link>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-4 lg:grid-cols-8 gap-3 pt-2">
          {[
            { code: 'mobility', label: 'Rides', href: '/mobility', img: '/images/cat-rides.png', promo: undefined },
            { code: 'food', label: 'Food', href: '/food', img: '/images/cat-food.png', promo: undefined },
            { code: 'shopping', label: 'Instamart', href: '/shopping', img: '/images/cat-instamart.png', promo: '40% Off' },
            { code: 'entertainment', label: 'Movies', href: '/entertainment', img: '/images/cat-scenes.png', promo: undefined },
            { code: 'travel_bus', label: 'Bus', href: '/travel?tab=bus', img: '/images/cat-bus.png', promo: undefined },
            { code: 'travel_hotel', label: 'Hotels', href: '/travel?tab=hotel', img: '/images/cat-hotel.png', promo: undefined },
            { code: 'travel_flight', label: 'Flights', href: '/travel?tab=flight', img: '/images/cat-flight.png', promo: undefined },
            { code: 'public_transit', label: 'Metro', href: '/transit', img: '/images/cat-metro.png', promo: undefined },
          ].map((item, idx) => (
            <motion.div
              key={item.code}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: Math.min(idx * 0.025, 0.15) }}
            >
              <Link
                href={item.href}
                className="group relative flex flex-col items-center justify-between rounded-2xl bg-[#F5F6F8] hover:bg-[#ECEFF3] px-2 pt-4 pb-3 min-h-[106px] transition-all"
              >
                {item.promo && (
                  <span className="absolute -top-2.5 rounded-md bg-[#044E33] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                    {item.promo}
                  </span>
                )}
                <img
                  src={item.img}
                  alt={item.label}
                  className="h-14 w-14 object-contain group-hover:scale-105 transition-transform"
                />
                <span className="mt-1.5 text-xs font-bold text-[#111418] text-center leading-tight">
                  {item.label}
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Swiggy "What's on your mind?" — Transparent Round Food Plates, NO Background (Reference Image 2) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold text-ink">What&apos;s on your mind?</h2>
          <span className="rounded-full bg-[#FEF5E6] text-[#8C4E04] px-2.5 py-0.5 text-[11px] font-bold">
            Demo Menu
          </span>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-6 py-1">
          {FOOD_CRAVINGS.map((c) => (
            <Link
              key={c.id}
              href={c.href}
              className="group flex flex-col items-center gap-2 text-center"
            >
              <img
                src={c.image}
                alt={c.name}
                className="h-24 w-24 sm:h-28 sm:w-28 object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.14)] group-hover:scale-105 transition-transform"
              />
              <span className="text-sm font-semibold text-[#4B5563] group-hover:text-ink transition-colors">
                {c.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Swiggy + Talabat Top Restaurants Near You */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold text-ink">
            Top restaurants in {city}
          </h2>
          <Link href="/food" className="text-xs font-bold text-[#FC8019] hover:underline">
            Explore all kitchens →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FEATURED_KITCHENS.map((k) => (
            <Link
              key={k.id}
              href={k.href}
              className="group overflow-hidden rounded-2xl border border-line/80 bg-surface shadow-card hover:shadow-elevated transition-all flex flex-col"
            >
              <div className="relative h-44 w-full overflow-hidden bg-muted">
                <img
                  src={k.image}
                  alt={k.name}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3.5 pb-2.5 pt-8">
                  <span className="font-display text-sm font-extrabold tracking-tight text-white">
                    {k.offer}
                  </span>
                </div>
              </div>
              <div className="p-3.5 space-y-1.5 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-extrabold text-ink truncate">
                    {k.name}
                  </h3>
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-brand-600 px-1.5 py-0.5 text-[11px] font-extrabold text-white shrink-0">
                    <Star className="w-3 h-3 fill-white" />
                    {k.rating}
                  </span>
                </div>
                <div className="text-xs font-bold text-ink-secondary">
                  {k.eta} • {k.priceForTwo}
                </div>
                <div className="text-xs text-ink-muted truncate">{k.cuisines}</div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Active Bookings Live Strip */}
      {data && data.activeBookings.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-ink flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-500 animate-pulse" />
              Active orders &amp; trips
            </h2>
            <Link href="/bookings" className="text-xs font-bold text-brand-600 hover:underline">
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.activeBookings.map((b) => (
              <Link
                key={b.id}
                href={`/bookings/${b.id}`}
                className="rounded-2xl border border-brand-200 bg-surface p-4 shadow-card hover:border-brand-500 transition-colors flex items-start justify-between gap-3"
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
                <div className="text-right font-display font-extrabold text-ink tabular-nums shrink-0">
                  {formatInrFromMinor(b.amountMinor, b.currency)}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Quick Destinations Strip */}
      <section className="rounded-3xl border border-line/80 bg-surface p-5 shadow-card space-y-3">
        <h2 className="font-display text-lg font-extrabold text-ink">Popular routes from {city}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { title: 'Cochin International Airport', sub: 'Airport Cab • ~28 min', href: '/mobility?origin=MG%20Road&destination=Cochin%20Airport' },
            { title: 'Kozhikode → Kochi Bus', sub: 'AC Sleeper & Seater • Sandbox', href: '/travel?tab=bus&origin=Kozhikode&destination=Kochi' },
            { title: 'Hotels in Bengaluru', sub: 'Instant Voucher • Sandbox', href: '/travel?tab=hotel&destination=Bengaluru' },
          ].map((r) => (
            <Link
              key={r.title}
              href={r.href}
              className="flex items-center gap-3 rounded-2xl bg-canvas p-3.5 hover:bg-muted transition-colors"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface border border-line text-ink shrink-0">
                <MapPin className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-ink truncate">{r.title}</div>
                <div className="text-xs text-ink-muted truncate">{r.sub}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-ink-muted shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
