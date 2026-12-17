'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  Car,
  ChevronDown,
  Compass,
  Film,
  Globe,
  Home,
  Search,
  Shield,
  ShoppingBasket,
  TramFront,
  User,
  UtensilsCrossed,
  WifiOff,
  X,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { INDIAN_CITIES, useApp } from '@/lib/app-context';
import { COPY, type SupportedLocale } from '@/lib/i18n';
import { useTypewriter } from '@/lib/useTypewriter';

const WEB_HEADER_TABS = [
  {
    key: 'food',
    href: '/food',
    label: 'Food',
    eta: '25 mins',
    img: '/images/cat-food.png',
    headerBg: '#4A1403',
    activeBg: '#E65100',
    gradientFrom: '#E65100',
    gradientVia: '#F97316',
    words: ['biryani', 'masala dosa', 'shawarma', 'noodles', 'ice cream'],
  },
  {
    key: 'shopping',
    href: '/shopping',
    label: 'Instamart',
    eta: '8 mins',
    img: '/images/cat-instamart.png',
    headerBg: '#042E1D',
    activeBg: '#0D8D5C',
    gradientFrom: '#0D8D5C',
    gradientVia: '#14A86F',
    words: ['milk & bread', 'stationery', 'fresh mangoes', 'filter coffee', 'snacks'],
  },
  {
    key: 'mobility',
    href: '/mobility',
    label: 'Rides',
    eta: '3 mins',
    img: '/images/cat-rides.png',
    headerBg: '#0F172A',
    activeBg: '#1E293B',
    gradientFrom: '#1E293B',
    gradientVia: '#334155',
    words: ['Cochin Airport', 'LuLu Mall', 'Infopark', 'Ernakulam South'],
  },
  {
    key: 'entertainment',
    href: '/entertainment',
    label: 'Movies',
    eta: 'Tonight',
    img: '/images/cat-scenes.png',
    headerBg: '#3B0726',
    activeBg: '#B81D6B',
    gradientFrom: '#B81D6B',
    gradientVia: '#DB2777',
    words: ['Empuraan IMAX', 'PVR LuLu Mall', 'comedy night', 'live concerts'],
  },
] as const;

const WEB_DEFAULT_WORDS = ['cab', 'food', 'stationery', 'metro', 'hotels', 'intercity bus', 'movies'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    user,
    city,
    setCity,
    locale,
    setLocale,
    isOffline,
    authModalOpen,
    openAuthModal,
    closeAuthModal,
    completeLogin,
    toasts,
    dismissToast,
  } = useApp();

  const t = COPY[locale];
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [selectedTabKey, setSelectedTabKey] = useState<string | null>(null);

  const inferredTabKey = pathname.startsWith('/food')
    ? 'food'
    : pathname.startsWith('/mobility')
      ? 'mobility'
      : pathname.startsWith('/entertainment')
        ? 'entertainment'
        : pathname.startsWith('/shopping')
          ? 'shopping'
          : selectedTabKey || 'shopping';

  const currentWebTab =
    WEB_HEADER_TABS.find((tab) => tab.key === inferredTabKey) || WEB_HEADER_TABS[1]!;

  const isExplicitTab = selectedTabKey !== null || pathname !== '/';
  const typedText = useTypewriter(
    isExplicitTab ? [...currentWebTab.words] : WEB_DEFAULT_WORDS,
  );

  // OTP Auth modal state
  const [phone, setPhone] = useState('+919876543210');
  const [displayName, setDisplayName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('123456');
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthErr(null);
    try {
      const res = await apiRequest<{ sent: boolean; sandboxHint?: string }>('/auth/otp/request', {
        method: 'POST',
        body: { phoneE164: phone.trim() },
      });
      setOtpSent(true);
      setOtpHint(res.sandboxHint || null);
    } catch (err) {
      setAuthErr(err instanceof ApiClientError ? err.error.message : 'Unable to send OTP');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthErr(null);
    try {
      const res = await apiRequest<{ accessToken: string; refreshToken: string }>(
        '/auth/otp/verify',
        {
          method: 'POST',
          body: {
            phoneE164: phone.trim(),
            otpCode: otpCode.trim(),
            displayName: displayName.trim() || undefined,
          },
        },
      );
      await completeLogin(res.accessToken, res.refreshToken);
      setOtpSent(false);
    } catch (err) {
      setAuthErr(err instanceof ApiClientError ? err.error.message : 'OTP verification failed');
    } finally {
      setAuthBusy(false);
    }
  }

  const navItems = [
    { href: '/', label: t.navHome, icon: Home },
    { href: '/search', label: t.navSearch, icon: Search },
    { href: '/mobility', label: t.navMobility, icon: Car },
    { href: '/travel', label: 'Travel', icon: Compass },
    { href: '/bookings', label: t.navBookings, icon: Briefcase },
    { href: '/profile', label: t.navProfile, icon: User },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {isOffline && (
        <div
          role="status"
          className="bg-[#9E1F1F] text-white px-4 py-2 text-center text-xs font-semibold flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4" />
          You appear to be offline. Cached views remain readable; bookings require network access.
        </div>
      )}

      {/* Top Navigation — Dynamic 4-Theme Swiggy/Instamart Curved Header with Gradient Search */}
      <header
        className="sticky top-0 z-30 text-white transition-colors duration-300"
        style={{ backgroundColor: currentWebTab.headerBg }}
      >
        <div className="mx-auto max-w-6xl px-4 pt-3">
          {/* Top Row: Compact Bold ETA + Address + Profile Circle */}
          <div className="flex items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <Link
                href="/"
                onClick={() => setSelectedTabKey(null)}
                className="hidden sm:flex items-center gap-2 shrink-0 group"
              >
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-white font-display font-extrabold text-lg shadow-sm transition-colors"
                  style={{ backgroundColor: currentWebTab.activeBg }}
                >
                  S
                </div>
              </Link>

              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                aria-label="Select city"
                className="text-left min-w-0 group"
              >
                <div className="font-display text-xl font-extrabold tracking-tight text-white leading-none">
                  {currentWebTab.eta}
                </div>
                <div className="mt-1 flex items-center gap-1 text-xs text-white/90 truncate">
                  <span className="font-bold text-white">
                    To {user ? user.displayName.split(' ')[0] : 'You'}:
                  </span>
                  <span className="truncate text-white/80">MG Road, {city}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-white/80 shrink-0 group-hover:translate-y-0.5 transition-transform" />
                </div>
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden lg:flex items-center rounded-full bg-white/10 p-0.5 border border-white/10">
                {(['en-IN', 'hi-IN', 'ml-IN'] as SupportedLocale[]).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocale(loc)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      locale === loc ? 'bg-white text-ink shadow-sm' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {COPY[loc].localeLabel}
                  </button>
                ))}
              </div>

              <Link
                href="/bookings"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Orders</span>
              </Link>

              {user ? (
                <Link
                  href="/profile"
                  aria-label="Open profile"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111418] font-extrabold text-xs shadow-sm hover:scale-105 transition-transform"
                >
                  {user.displayName.charAt(0).toUpperCase()}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={openAuthModal}
                  aria-label="Sign in"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#374151] shadow-sm hover:scale-105 transition-transform"
                >
                  <User className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* 4 Dynamic-Sized Curved Folder Tabs (Food, Instamart, Rides, Movies) */}
          <nav
            aria-label="Primary categories"
            className="flex items-end gap-1.5 sm:gap-2 pt-1"
          >
            {WEB_HEADER_TABS.map((tab) => {
              const active = tab.key === currentWebTab.key;
              return (
                <Link
                  key={tab.key}
                  href={tab.href}
                  onClick={() => setSelectedTabKey(tab.key)}
                  style={{
                    flex: active ? 1.24 : 0.92,
                    backgroundColor: active ? tab.activeBg : 'rgba(255,255,255,0.07)',
                  }}
                  className={`group flex sm:max-w-[140px] flex-col items-center justify-center gap-1 rounded-t-[20px] px-2 transition-all duration-200 ${
                    active
                      ? 'text-white border-t border-x border-white/40 pt-3 pb-2.5 -mb-[1px]'
                      : 'text-white/75 hover:text-white border-t border-x border-white/10 pt-2 pb-2'
                  }`}
                >
                  <img
                    src={tab.img}
                    alt={tab.label}
                    className={`object-contain drop-shadow-md transition-all ${
                      active ? 'h-11 w-11' : 'h-8 w-8 opacity-90'
                    }`}
                  />
                  <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Smooth Multi-Stop Gradient Blending Seamlessly Into Home Canvas */}
        <div
          className="w-full pt-3 pb-7 px-4 -mb-4 transition-all duration-300"
          style={{
            background: `linear-gradient(180deg, ${currentWebTab.gradientFrom} 0%, ${currentWebTab.gradientVia} 32%, color-mix(in srgb, ${currentWebTab.gradientVia} 25%, #F5F6F8) 68%, #F5F6F8 100%)`,
          }}
        >
          <div className="mx-auto max-w-6xl">
            {currentWebTab.key === 'mobility' ? (
              <Link
                href="/mobility"
                className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-card border border-line/60 text-ink"
              >
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#0D8D5C] shrink-0" />
                  <span className="text-xs font-semibold text-ink truncate">From: MG Road, {city}</span>
                </div>
                <span className="hidden sm:inline text-line">|</span>
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="h-2.5 w-2.5 bg-ink shrink-0" />
                  <span className="text-xs font-medium text-ink-secondary truncate">
                    Where to? {typedText}
                    <span className="text-ink-muted">|</span>
                  </span>
                </div>
              </Link>
            ) : (
              <Link
                href="/search"
                className="flex items-center gap-2.5 rounded-2xl bg-white px-4 h-11 shadow-card border border-line/60 text-ink-secondary hover:border-ink/30 transition-colors"
              >
                <Search className="w-4 h-4 shrink-0" style={{ color: currentWebTab.headerBg }} />
                <span className="text-xs sm:text-sm font-medium truncate">
                  {isExplicitTab ? `Search for '${typedText}'` : `Search for ${typedText}`}
                  <span className="text-ink-muted">|</span>
                </span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 pb-24 md:pb-12">
        {children}
      </main>

      {/* Footer Transparency Strip */}
      <footer className="hidden md:block border-t border-line bg-surface/70 py-5 text-xs text-ink-muted">
        <div className="mx-auto max-w-6xl px-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-brand-600" />
            <span>
              Sutra operates with transparent integration modes (Sandbox, Demo, External Handoff). No live inventory is fabricated.
            </span>
          </div>
          <div className="flex items-center gap-4">
            <a href="http://localhost:3101" target="_blank" rel="noreferrer" className="underline hover:text-ink">
              Admin Console
            </a>
            <a href="http://localhost:4100/v1/docs" target="_blank" rel="noreferrer" className="underline hover:text-ink">
              OpenAPI Docs
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {[navItems[0]!, navItems[1]!, navItems[2]!, navItems[4]!, navItems[5]!].map((item) => {
            const Icon = item.icon;
            const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold ${
                  active ? 'text-brand-600 bg-brand-50/70' : 'text-ink-muted'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* City Picker Modal */}
      {cityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-3xl bg-surface border border-line p-5 shadow-elevated space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink">Select your city</h2>
              <button
                type="button"
                onClick={() => setCityModalOpen(false)}
                className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {INDIAN_CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCity(c);
                    setCityModalOpen(false);
                  }}
                  className={`min-h-[44px] rounded-xl border px-3 text-sm font-semibold text-left ${
                    city === c
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-line bg-surface text-ink hover:bg-muted'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-line pt-3">
              <span className="text-xs font-medium text-ink-secondary flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" /> Language
              </span>
              <div className="flex gap-1.5">
                {(['en-IN', 'hi-IN', 'ml-IN'] as SupportedLocale[]).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocale(loc)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      locale === loc ? 'bg-ink text-white' : 'bg-muted text-ink'
                    }`}
                  >
                    {COPY[loc].localeLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OTP Sign-In Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-surface border border-line p-6 shadow-elevated space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-ink">Sign in to Sutra</h2>
                <p className="text-xs text-ink-secondary mt-0.5">Verified Indian mobile OTP authentication</p>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Close sign in"
                className="h-10 w-10 flex items-center justify-center rounded-full hover:bg-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!otpSent ? (
              <form onSubmit={handleRequestOtp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Indian mobile number (+91)
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full min-h-[46px] rounded-xl border border-line px-3.5 text-sm tabular-nums"
                  />
                  <p className="text-[11px] text-ink-muted mt-1">
                    Seeded customer: <code className="font-mono">+919876543210</code> (or enter any valid +91 number)
                  </p>
                </div>
                {authErr && <p className="text-xs text-[#9E1F1F] font-medium">{authErr}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[46px] rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
                >
                  {authBusy ? 'Sending OTP...' : 'Send 6-digit OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                {otpHint && (
                  <div className="rounded-xl bg-[#EDF3FC] border border-[#B7CEF2] p-3 text-xs text-[#1F3D75]">
                    {otpHint}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    6-digit OTP code
                  </label>
                  <input
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    maxLength={6}
                    className="w-full min-h-[46px] rounded-xl border border-line px-3.5 text-base font-mono tracking-widest"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1">
                    Your name (for new accounts)
                  </label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Optional if already registered"
                    className="w-full min-h-[44px] rounded-xl border border-line px-3.5 text-sm"
                  />
                </div>
                {authErr && <p className="text-xs text-[#9E1F1F] font-medium">{authErr}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpSent(false)}
                    className="min-h-[46px] rounded-xl border border-line px-4 text-sm font-semibold text-ink-secondary"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="flex-1 min-h-[46px] rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
                  >
                    {authBusy ? 'Verifying...' : 'Verify & continue'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`rounded-2xl border px-4 py-3 shadow-elevated flex items-start justify-between gap-3 text-xs ${
              toast.tone === 'success'
                ? 'bg-[#E9F7F1] border-[#A9DFC8] text-[#0F6243]'
                : toast.tone === 'error'
                  ? 'bg-[#FDECEC] border-[#F7B7B7] text-[#9E1F1F]'
                  : 'bg-surface border-line text-ink'
            }`}
          >
            <div>
              <div className="font-bold">{toast.title}</div>
              {toast.description && <div className="mt-0.5 opacity-90">{toast.description}</div>}
            </div>
            <button type="button" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
