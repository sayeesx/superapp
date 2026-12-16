'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  Car,
  ChevronDown,
  Compass,
  Globe,
  Home,
  MapPin,
  Search,
  Shield,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { INDIAN_CITIES, useApp } from '@/lib/app-context';
import { COPY, type SupportedLocale } from '@/lib/i18n';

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

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white font-display font-extrabold text-lg shadow-sm">
                S
              </div>
              <div>
                <div className="font-display text-lg font-extrabold tracking-tight text-ink leading-none">
                  Sutra
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mt-0.5">
                  India Super App • Sandbox
                </div>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              aria-label="Select city"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-muted transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-brand-600" />
              <span>{city}</span>
              <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
            </button>
          </div>

          {/* Desktop Navigation */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-ink-secondary hover:bg-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {/* Language Switcher */}
            <div className="hidden sm:flex items-center rounded-full border border-line bg-surface p-0.5">
              {(['en-IN', 'hi-IN', 'ml-IN'] as SupportedLocale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                    locale === loc
                      ? 'bg-ink text-white'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {COPY[loc].localeLabel}
                </button>
              ))}
            </div>

            {user ? (
              <Link
                href="/profile"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-muted"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-700 font-bold">
                  {user.displayName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[110px] truncate">{user.displayName}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-ink/90"
              >
                {t.signIn}
              </button>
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
