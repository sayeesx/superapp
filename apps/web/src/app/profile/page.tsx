'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Lock, LogOut, MapPin, Plus, Shield, Trash2, User } from 'lucide-react';
import { apiRequest, ApiClientError } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { EmptyState } from '@/components/DesignPrimitives';

export default function ProfilePage() {
  const { user, openAuthModal, signOut, refreshUser, pushToast } = useApp();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [saving, setSaving] = useState(false);

  const [locLabel, setLocLabel] = useState('');
  const [locAddr, setLocAddr] = useState('');
  const [locCity, setLocCity] = useState('Kochi');

  const { data: notifications } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () =>
      apiRequest<Array<{ id: string; title: string; body: string; createdAt: string }>>('/notifications'),
    enabled: Boolean(user),
  });

  const { data: supportCases } = useQuery({
    queryKey: ['support-cases', user?.id],
    queryFn: () =>
      apiRequest<Array<{ id: string; subject: string; status: string; fulfilmentOwner: string; createdAt: string }>>(
        '/support-cases',
      ),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <EmptyState
          title="Sign in to manage your Sutra profile"
          description="Save home/work places, manage travel & privacy preferences, and track support tickets."
          action={
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white"
            >
              <Lock className="w-4 h-4" />
              Sign in with mobile OTP
            </button>
          }
        />
      </div>
    );
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/me', {
        method: 'PATCH',
        body: { displayName: displayName || user!.displayName, email },
      });
      await refreshUser();
      pushToast('Profile updated', 'success');
    } catch (err) {
      pushToast('Update failed', 'error', err instanceof ApiClientError ? err.error.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function addLocation(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/me/locations', {
        method: 'POST',
        body: { label: locLabel, addressLine: locAddr, city: locCity, lat: 9.98, lng: 76.29 },
      });
      setLocLabel('');
      setLocAddr('');
      await refreshUser();
      pushToast('Saved place added', 'success');
    } catch (err) {
      pushToast('Could not add place', 'error', err instanceof Error ? err.message : 'Error');
    }
  }

  async function deleteLocation(id: string) {
    await apiRequest(`/me/locations/${id}`, { method: 'DELETE' });
    await refreshUser();
    pushToast('Saved place removed', 'info');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-brand-100 text-brand-700 font-display font-bold text-xl flex items-center justify-center">
            {user.displayName.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-ink">{user.displayName}</h1>
            <p className="text-xs text-ink-secondary font-mono">{user.phoneE164} • Role: {user.role}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-muted"
        >
          <LogOut className="w-4 h-4" /> Sign out
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Personal Details */}
        <form onSubmit={saveProfile} className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-4">
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
            <User className="w-4 h-4 text-brand-600" /> Personal Details &amp; Security
          </h2>
          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-ink-secondary block mb-1">Display name</span>
              <input
                value={displayName || user.displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-ink-secondary block mb-1">Email (for e-tickets)</span>
              <input
                type="email"
                value={email || user.email || ''}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-line bg-canvas px-3.5 text-sm"
              />
            </label>
          </div>
          <div className="rounded-2xl bg-muted/60 p-3.5 text-xs text-ink-secondary flex items-start gap-2">
            <Shield className="w-4 h-4 text-[#147A53] shrink-0 mt-0.5" />
            <span>
              Payments run exclusively through approved Razorpay flows. Sutra never stores raw card numbers, CVV, or UPI PIN.
            </span>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-xl bg-brand-600 px-5 text-xs font-semibold text-white hover:bg-brand-700"
          >
            {saving ? 'Saving...' : 'Save profile'}
          </button>
        </form>

        {/* Saved Locations */}
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-4">
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
            <MapPin className="w-4 h-4 text-brand-600" /> Saved Locations
          </h2>
          <div className="space-y-2">
            {(user.savedLocations || []).map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-bold text-ink">{loc.label}</div>
                  <div className="text-ink-secondary">{loc.addressLine}, {loc.city}</div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteLocation(loc.id)}
                  aria-label={`Delete ${loc.label}`}
                  className="h-9 w-9 flex items-center justify-center rounded-lg text-ink-muted hover:text-[#9E1F1F]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={addLocation} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-line">
            <input
              required
              value={locLabel}
              onChange={(e) => setLocLabel(e.target.value)}
              placeholder="Label (e.g. Parents)"
              className="min-h-[42px] rounded-xl border border-line bg-canvas px-3 text-xs"
            />
            <input
              required
              value={locAddr}
              onChange={(e) => setLocAddr(e.target.value)}
              placeholder="Street / Landmark"
              className="min-h-[42px] rounded-xl border border-line bg-canvas px-3 text-xs"
            />
            <button
              type="submit"
              className="min-h-[42px] inline-flex items-center justify-center gap-1 rounded-xl bg-ink text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add place
            </button>
          </form>
        </div>

        {/* Notifications */}
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-3">
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
            <Bell className="w-4 h-4 text-brand-600" /> Recent Notifications
          </h2>
          {notifications && notifications.length > 0 ? (
            <div className="space-y-2.5">
              {notifications.slice(0, 6).map((n) => (
                <div key={n.id} className="rounded-xl border border-line bg-canvas p-3 text-xs space-y-1">
                  <div className="font-bold text-ink">{n.title}</div>
                  <div className="text-ink-secondary">{n.body}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">No booking notifications yet.</p>
          )}
        </div>

        {/* Support Cases */}
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-card space-y-3">
          <h2 className="font-display text-base font-bold text-ink">Support Cases</h2>
          {supportCases && supportCases.length > 0 ? (
            <div className="space-y-2.5">
              {supportCases.map((c) => (
                <div key={c.id} className="rounded-xl border border-line bg-canvas p-3 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-ink">
                    <span>{c.subject}</span>
                    <span className="rounded-full bg-surface border border-line px-2 py-0.5 text-[10px]">
                      {c.status}
                    </span>
                  </div>
                  <div className="text-ink-secondary">Owner: {c.fulfilmentOwner}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">No open support tickets.</p>
          )}
        </div>
      </div>
    </div>
  );
}
