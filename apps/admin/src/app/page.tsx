'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatInrFromMinor } from '@sutra/design-system';
import {
  Activity,
  Briefcase,
  CreditCard,
  Flag,
  HelpCircle,
  Lock,
  LogOut,
  Plug,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  Users,
} from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4100/v1';

type AdminTab =
  | 'overview'
  | 'integrations'
  | 'bookings'
  | 'payments'
  | 'users'
  | 'support'
  | 'flags'
  | 'audit';

async function adminFetch<T>(
  path: string,
  token: string | null,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Error ${res.status}`);
  return data as T;
}

export default function AdminDashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [adminName, setAdminName] = useState('');
  const [phone, setPhone] = useState('+919900000001');
  const [otp, setOtp] = useState('123456');
  const [otpRequested, setOtpRequested] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [systemHealth, setSystemHealth] = useState<Record<string, unknown> | null>(null);
  const [integrations, setIntegrations] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [selectedTimeline, setSelectedTimeline] = useState<Record<string, unknown> | null>(null);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [refunds, setRefunds] = useState<Array<Record<string, unknown>>>([]);
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [supportCases, setSupportCases] = useState<Array<Record<string, unknown>>>([]);
  const [flags, setFlags] = useState<Array<{ key: string; enabled: boolean; description: string; updatedBy?: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    const saved = window.localStorage.getItem('sutra_admin_token');
    const savedName = window.localStorage.getItem('sutra_admin_name');
    if (saved) {
      setToken(saved);
      setAdminName(savedName || 'Ops Admin');
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, sh, integ, bks, pays, refs, usrs, sc, fl, logs] = await Promise.all([
        adminFetch<Record<string, unknown>>('/admin/overview', token),
        adminFetch<Record<string, unknown>>('/admin/system-health', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/integrations', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/bookings', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/payments', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/refunds', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/users', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/support-cases', token),
        adminFetch<Array<{ key: string; enabled: boolean; description: string; updatedBy?: string }>>('/admin/feature-flags', token),
        adminFetch<Array<Record<string, unknown>>>('/admin/audit-logs', token),
      ]);
      setOverview(ov);
      setSystemHealth(sh);
      setIntegrations(integ);
      setBookings(bks);
      setPayments(pays);
      setRefunds(refs);
      setUsers(usrs);
      setSupportCases(sc);
      setFlags(fl);
      setAuditLogs(logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin metrics');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function requestAdminOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    try {
      await adminFetch('/auth/otp/request', null, { method: 'POST', body: { phoneE164: phone } });
      setOtpRequested(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'OTP request failed');
    }
  }

  async function verifyAdminOtp(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await adminFetch<{ accessToken: string; user: { role: string; displayName: string } }>(
        '/auth/otp/verify',
        null,
        { method: 'POST', body: { phoneE164: phone, otpCode: otp } },
      );
      if (res.user.role !== 'ADMIN' && res.user.role !== 'SUPPORT') {
        setAuthError('Access denied: only ADMIN or SUPPORT operators can sign into the Ops Console.');
        return;
      }
      window.localStorage.setItem('sutra_admin_token', res.accessToken);
      window.localStorage.setItem('sutra_admin_name', res.user.displayName);
      setToken(res.accessToken);
      setAdminName(res.user.displayName);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  }

  async function runHealthCheck(code: string) {
    if (!token) return;
    await adminFetch(`/admin/integrations/${code}/health-check`, token, { method: 'POST' });
    await loadData();
  }

  async function viewTimeline(bookingId: string) {
    if (!token) return;
    const tl = await adminFetch<Record<string, unknown>>(`/admin/bookings/${bookingId}/timeline`, token);
    setSelectedTimeline(tl);
  }

  async function reconcile(bookingId: string, resolution: 'CONFIRM' | 'TRIGGER_REFUND') {
    if (!token) return;
    const tl = await adminFetch<Record<string, unknown>>(`/admin/bookings/${bookingId}/reconcile`, token, {
      method: 'POST',
      body: { resolution },
    });
    setSelectedTimeline(tl);
    await loadData();
  }

  async function toggleFlag(key: string, enabled: boolean) {
    if (!token) return;
    await adminFetch('/admin/feature-flags', token, { method: 'POST', body: { key, enabled } });
    await loadData();
  }

  async function resolveSupport(caseId: string) {
    if (!token) return;
    await adminFetch(`/admin/support-cases/${caseId}`, token, {
      method: 'PATCH',
      body: { status: 'RESOLVED', resolutionNote: 'Resolved by operations team via Admin Console.' },
    });
    await loadData();
  }

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#DDD5CA] bg-white p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF3FC] border border-[#B7CEF2] px-2.5 py-0.5 text-[11px] font-bold text-[#1F3D75]">
                SANDBOX ENVIRONMENT
              </span>
              <h1 className="text-xl font-extrabold text-[#141311] mt-2">Sutra Operations Console</h1>
              <p className="text-xs text-[#575047]">Restricted to ADMIN &amp; SUPPORT roles with immutable audit logging.</p>
            </div>
            <Lock className="w-6 h-6 text-[#C84B28]" />
          </div>

          {!otpRequested ? (
            <form onSubmit={requestAdminOtp} className="space-y-3">
              <label className="block text-xs font-semibold text-[#575047]">
                Operator Mobile (+91)
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DDD5CA] px-3 text-sm font-mono"
                />
              </label>
              <p className="text-[11px] text-[#72695E]">
                Seeded Admin: <code className="font-mono">+919900000001</code> (Sandbox OTP: <code className="font-mono">123456</code>)
              </p>
              {authError && <p className="text-xs text-[#9E1F1F] font-semibold">{authError}</p>}
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#141311] text-white text-sm font-semibold hover:opacity-90"
              >
                Request Operator OTP
              </button>
            </form>
          ) : (
            <form onSubmit={verifyAdminOtp} className="space-y-3">
              <label className="block text-xs font-semibold text-[#575047]">
                6-digit Sandbox OTP
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DDD5CA] px-3 text-sm font-mono tracking-widest"
                />
              </label>
              {authError && <p className="text-xs text-[#9E1F1F] font-semibold">{authError}</p>}
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#C84B28] text-white text-sm font-semibold hover:opacity-95"
              >
                Sign in to Ops Console
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const metrics = (overview?.['metrics'] as Record<string, number>) || {};
  const nav: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'integrations', label: 'Integrations', icon: Plug },
    { id: 'bookings', label: 'Bookings', icon: Briefcase },
    { id: 'payments', label: 'Payments & Refunds', icon: CreditCard },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'support', label: 'Support Cases', icon: HelpCircle },
    { id: 'flags', label: 'Feature Flags', icon: Flag },
    { id: 'audit', label: 'Audit Logs', icon: ScrollText },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Prominent Environment Banner */}
      <div className="bg-[#1F3D75] text-white px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          <span>
            ENVIRONMENT: {String(overview?.['environmentMode'] || 'SANDBOX')} • Confirmed bookings &amp; verified payments are immutable. All privileged actions write to audit_logs.
          </span>
        </div>
        <a href="http://localhost:3100" target="_blank" rel="noreferrer" className="underline">
          Open Customer App →
        </a>
      </div>

      <header className="border-b border-[#DDD5CA] bg-white px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#141311] text-white font-extrabold flex items-center justify-center">
            S
          </div>
          <div>
            <h1 className="font-bold text-base leading-none">Sutra Internal Operations</h1>
            <p className="text-xs text-[#72695E] mt-0.5">Signed in as {adminName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DDD5CA] px-3 text-xs font-semibold hover:bg-[#F4F0EA]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              window.localStorage.removeItem('sutra_admin_token');
              setToken(null);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DDD5CA] px-3 text-xs font-semibold hover:bg-[#F4F0EA]"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </header>

      <div className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 grid grid-cols-1 lg:grid-cols-5 gap-6">
        <aside className="lg:col-span-1 space-y-1">
          {nav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold text-left ${
                  active ? 'bg-[#141311] text-white' : 'text-[#575047] hover:bg-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="lg:col-span-4 space-y-5">
          {error && (
            <div className="rounded-2xl border border-[#F7B7B7] bg-[#FDECEC] p-4 text-xs text-[#9E1F1F]">
              {error}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {[
                  { label: 'Total Users', val: metrics['totalUsers'] ?? 0 },
                  { label: 'Total Bookings', val: metrics['totalBookings'] ?? 0 },
                  { label: 'Confirmed', val: metrics['confirmedBookings'] ?? 0 },
                  { label: 'Pending Reconcile', val: metrics['pendingReconciliation'] ?? 0 },
                  { label: 'Captured Volume', val: formatInrFromMinor(metrics['capturedVolumeMinor'] ?? 0) },
                  { label: 'Refunds Logged', val: metrics['totalRefunds'] ?? 0 },
                  { label: 'Open Support Cases', val: metrics['openSupportCases'] ?? 0 },
                  { label: 'DB Latency', val: `${((systemHealth?.['database'] as Record<string, number>)?.['latencyMs'] ?? 0)} ms` },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-2xl border border-[#DDD5CA] bg-white p-4">
                    <div className="text-xs font-medium text-[#72695E]">{kpi.label}</div>
                    <div className="text-2xl font-extrabold text-[#141311] mt-1 tabular-nums">{kpi.val}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#DDD5CA] bg-white p-5 space-y-3">
                <h2 className="font-bold text-sm">System Health &amp; Outbox Diagnostics</h2>
                <pre className="rounded-xl bg-[#FAF8F5] border border-[#DDD5CA] p-4 text-xs overflow-x-auto font-mono">
                  {JSON.stringify(systemHealth, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {tab === 'integrations' && (
            <div className="rounded-2xl border border-[#DDD5CA] bg-white overflow-hidden">
              <div className="p-4 border-b border-[#DDD5CA] font-bold text-sm">
                Provider Registry &amp; Integration Modes ({integrations.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F5] border-b border-[#DDD5CA] text-[#575047]">
                    <tr>
                      <th className="p-3">Provider</th>
                      <th className="p-3">Mode</th>
                      <th className="p-3">Health</th>
                      <th className="p-3">Quotes / Bookings</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE4DC]">
                    {integrations.map((i) => (
                      <tr key={String(i['code'])}>
                        <td className="p-3">
                          <div className="font-bold text-[#141311]">{String(i['displayName'])}</div>
                          <div className="text-[#72695E] font-mono">{String(i['code'])}</div>
                        </td>
                        <td className="p-3">
                          <span className="rounded-full border border-[#DDD5CA] bg-[#FAF8F5] px-2.5 py-0.5 font-bold">
                            {String(i['mode'])}
                          </span>
                        </td>
                        <td className="p-3 font-semibold">{String(i['healthStatus'])}</td>
                        <td className="p-3 tabular-nums">
                          {String(i['totalQuotes'])} / {String(i['totalBookings'])}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => runHealthCheck(String(i['code']))}
                            className="rounded-lg border border-[#DDD5CA] px-2.5 py-1 font-semibold hover:bg-[#F4F0EA]"
                          >
                            Health check
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DDD5CA] bg-white overflow-hidden">
                <div className="p-4 border-b border-[#DDD5CA] font-bold text-sm">
                  All Bookings ({bookings.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F5] border-b border-[#DDD5CA]">
                      <tr>
                        <th className="p-3">Ref</th>
                        <th className="p-3">Provider / Mode</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Amount</th>
                        <th className="p-3">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE4DC]">
                      {bookings.map((b) => (
                        <tr key={String(b['id'])}>
                          <td className="p-3 font-mono font-bold">{String(b['clientReference'])}</td>
                          <td className="p-3">
                            {(b['provider'] as Record<string, string>)?.['displayName']} (
                            {(b['quote'] as Record<string, string>)?.['sourceMode']})
                          </td>
                          <td className="p-3 font-bold">{String(b['status'])}</td>
                          <td className="p-3 tabular-nums font-semibold">
                            {formatInrFromMinor(Number(b['amountMinor']))}
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => viewTimeline(String(b['id']))}
                              className="rounded-lg bg-[#141311] text-white px-2.5 py-1 font-semibold"
                            >
                              Timeline
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {selectedTimeline && (
                <div className="rounded-2xl border border-[#DDD5CA] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm">
                        Booking Timeline — {String(selectedTimeline['clientReference'])} ({String(selectedTimeline['status'])})
                      </h3>
                      <p className="text-xs text-[#72695E]">
                        PNR/Voucher: {String(selectedTimeline['pnrOrVoucherCode'] || 'None')}
                      </p>
                    </div>
                    {selectedTimeline['status'] === 'PENDING_RECONCILIATION' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => reconcile(String(selectedTimeline['id']), 'CONFIRM')}
                          className="rounded-lg bg-[#147A53] text-white px-3 py-1.5 text-xs font-semibold"
                        >
                          Reconcile: Mark Confirmed
                        </button>
                        <button
                          type="button"
                          onClick={() => reconcile(String(selectedTimeline['id']), 'TRIGGER_REFUND')}
                          className="rounded-lg bg-[#9E1F1F] text-white px-3 py-1.5 text-xs font-semibold"
                        >
                          Reconcile: Trigger Refund
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#72695E] font-medium">
                        Record locked against silent admin edits.
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {((selectedTimeline['events'] as Array<Record<string, unknown>>) || []).map((ev) => (
                      <div key={String(ev['id'])} className="rounded-xl bg-[#FAF8F5] border border-[#EAE4DC] p-3 text-xs">
                        <div className="font-bold">
                          {String(ev['eventType'])} ({String(ev['fromStatus'] || 'START')} → {String(ev['toStatus'])})
                        </div>
                        <div className="text-[#575047]">
                          Actor: {String(ev['actorType'])} • Source: {String(ev['source'])} • Correlation: {String(ev['correlationId'])}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'payments' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DDD5CA] bg-white p-4 space-y-2">
                <h2 className="font-bold text-sm">Verified Payments ({payments.length})</h2>
                {payments.map((p) => (
                  <div key={String(p['id'])} className="rounded-xl bg-[#FAF8F5] p-3 text-xs flex justify-between">
                    <div>
                      <span className="font-mono font-bold">{String(p['gatewayOrderRef'])}</span> • {String(p['gateway'])} •{' '}
                      <strong>{String(p['status'])}</strong>
                    </div>
                    <div className="tabular-nums font-bold">{formatInrFromMinor(Number(p['amountMinor']))}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-[#DDD5CA] bg-white p-4 space-y-2">
                <h2 className="font-bold text-sm">Refund Ledger ({refunds.length})</h2>
                {refunds.map((r) => (
                  <div key={String(r['id'])} className="rounded-xl bg-[#EDF3FC] p-3 text-xs flex justify-between text-[#1F3D75]">
                    <div>
                      Ref {(r['booking'] as Record<string, string>)?.['clientReference']} • {String(r['reasonCode'])} •{' '}
                      <strong>{String(r['status'])}</strong>
                    </div>
                    <div className="tabular-nums font-bold">{formatInrFromMinor(Number(r['amountMinor']))}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-2xl border border-[#DDD5CA] bg-white p-4 space-y-2">
              <h2 className="font-bold text-sm">Users (Least-Privilege Masked Lookup)</h2>
              {users.map((u) => (
                <div key={String(u['id'])} className="rounded-xl bg-[#FAF8F5] p-3 text-xs flex justify-between">
                  <div>
                    <strong>{String(u['displayName'])}</strong> ({String(u['phoneMasked'])}) • Role: {String(u['role'])}
                  </div>
                  <div className="tabular-nums">Bookings: {String(u['bookingsCount'])}</div>
                </div>
              ))}
            </div>
          )}

          {tab === 'support' && (
            <div className="rounded-2xl border border-[#DDD5CA] bg-white p-4 space-y-2.5">
              <h2 className="font-bold text-sm">Support Cases ({supportCases.length})</h2>
              {supportCases.length === 0 ? (
                <p className="text-xs text-[#72695E]">No support cases filed yet.</p>
              ) : (
                supportCases.map((c) => (
                  <div key={String(c['id'])} className="rounded-xl bg-[#FAF8F5] border border-[#EAE4DC] p-3.5 text-xs flex justify-between items-center gap-3">
                    <div>
                      <div className="font-bold">{String(c['subject'])} ({String(c['status'])})</div>
                      <div className="text-[#575047]">Owner: {String(c['fulfilmentOwner'])} • {String(c['description'])}</div>
                    </div>
                    {c['status'] !== 'RESOLVED' && (
                      <button
                        type="button"
                        onClick={() => resolveSupport(String(c['id']))}
                        className="rounded-lg bg-[#147A53] text-white px-3 py-1.5 font-semibold shrink-0"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'flags' && (
            <div className="rounded-2xl border border-[#DDD5CA] bg-white p-4 space-y-2.5">
              <h2 className="font-bold text-sm">Feature Flags &amp; Category Availability</h2>
              {flags.map((f) => (
                <div key={f.key} className="rounded-xl bg-[#FAF8F5] border border-[#EAE4DC] p-3.5 text-xs flex items-center justify-between gap-3">
                  <div>
                    <div className="font-mono font-bold">{f.key}</div>
                    <div className="text-[#575047]">{f.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFlag(f.key, !f.enabled)}
                    className={`min-h-[36px] rounded-lg px-3.5 font-bold text-white ${
                      f.enabled ? 'bg-[#147A53]' : 'bg-[#72695E]'
                    }`}
                  >
                    {f.enabled ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'audit' && (
            <div className="rounded-2xl border border-[#DDD5CA] bg-white p-4 space-y-2">
              <h2 className="font-bold text-sm">Immutable Audit Logs ({auditLogs.length})</h2>
              {auditLogs.map((l) => (
                <div key={String(l['id'])} className="rounded-xl bg-[#FAF8F5] border border-[#EAE4DC] p-3 text-xs space-y-0.5">
                  <div className="flex justify-between">
                    <span className="font-mono font-bold text-[#C84B28]">{String(l['action'])}</span>
                    <span className="text-[#72695E] tabular-nums">
                      {new Date(String(l['createdAt'])).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="text-[#575047]">
                    Actor: {String(l['actorRole'])} ({String(l['actorId']).slice(0, 8)}) • Resource: {String(l['resourceType'])}:{String(l['resourceId'])}
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
