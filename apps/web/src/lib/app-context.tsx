'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiRequest, clearStoredSession, getStoredToken, setStoredSession } from './api';
import type { SupportedLocale } from './i18n';

export interface UserProfile {
  id: string;
  phoneE164: string;
  email: string | null;
  displayName: string;
  role: 'CUSTOMER' | 'SUPPORT' | 'ADMIN';
  preferredLocale: SupportedLocale;
  savedLocations?: Array<{
    id: string;
    label: string;
    addressLine: string;
    city: string;
    lat: number;
    lng: number;
  }>;
  travelPreferences?: {
    seatPreference?: string;
    mealPreference?: string;
    defaultCity?: string;
  };
  notificationPreferences?: {
    bookingUpdates?: boolean;
    priceAlerts?: boolean;
    promotionalOffers?: boolean;
  };
  privacySettings?: {
    shareLocationForDiscovery?: boolean;
    analyticsConsent?: boolean;
  };
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  city: string;
  setCity: (city: string) => void;
  locale: SupportedLocale;
  setLocale: (locale: SupportedLocale) => void;
  isOffline: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
  completeLogin: (accessToken: string, refreshToken: string) => Promise<void>;
  toasts: ToastItem[];
  pushToast: (title: string, tone?: ToastItem['tone'], description?: string) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const INDIAN_CITIES = [
  'Kochi',
  'Kozhikode',
  'Bengaluru',
  'Mumbai',
  'Delhi NCR',
  'Chennai',
  'Hyderabad',
  'Thiruvananthapuram',
] as const;

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 20_000, retry: 1 },
        },
      }),
  );

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [city, setCityState] = useState('Kochi');
  const [locale, setLocaleState] = useState<SupportedLocale>('en-IN');
  const [isOffline, setIsOffline] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (title: string, tone: ToastItem['tone'] = 'info', description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, tone, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const profile = await apiRequest<UserProfile>('/me');
      setUser(profile);
      if (profile.preferredLocale && ['en-IN', 'hi-IN', 'ml-IN'].includes(profile.preferredLocale)) {
        setLocaleState(profile.preferredLocale);
      }
    } catch {
      clearStoredSession();
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    const savedCity = window.localStorage.getItem('sutra_city');
    if (savedCity) setCityState(savedCity);
    const savedLocale = window.localStorage.getItem('sutra_locale') as SupportedLocale | null;
    if (savedLocale && ['en-IN', 'hi-IN', 'ml-IN'].includes(savedLocale)) {
      setLocaleState(savedLocale);
    }
    refreshUser();

    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, [refreshUser]);

  const setCity = useCallback((next: string) => {
    setCityState(next);
    if (typeof window !== 'undefined') window.localStorage.setItem('sutra_city', next);
  }, []);

  const setLocale = useCallback((next: SupportedLocale) => {
    setLocaleState(next);
    if (typeof window !== 'undefined') window.localStorage.setItem('sutra_locale', next);
  }, []);

  const completeLogin = useCallback(
    async (accessToken: string, refreshToken: string) => {
      setStoredSession(accessToken, refreshToken);
      await refreshUser();
      setAuthModalOpen(false);
      pushToast('Signed in to Sutra', 'success', 'Your bookings and saved places are synced.');
    },
    [pushToast, refreshUser],
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error and clear locally
    }
    clearStoredSession();
    setUser(null);
    pushToast('Signed out', 'info');
  }, [pushToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authLoading,
      city,
      setCity,
      locale,
      setLocale,
      isOffline,
      authModalOpen,
      openAuthModal: () => setAuthModalOpen(true),
      closeAuthModal: () => setAuthModalOpen(false),
      refreshUser,
      signOut,
      completeLogin,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      user,
      authLoading,
      city,
      setCity,
      locale,
      setLocale,
      isOffline,
      authModalOpen,
      refreshUser,
      signOut,
      completeLogin,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AppContext.Provider value={value}>{children}</AppContext.Provider>
    </QueryClientProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProviders');
  return ctx;
}
