'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

interface AdminProfile {
  id: string;
  owner_id?: string | null;
  name?: string | null;
  gender?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  sub_sect?: string | null;
  created_at?: string | null;
  last_login_at?: string | null;
  moderation_status?: 'active' | 'suspended' | null;
  has_active_membership?: boolean | null;
  membership_status?: 'paid' | 'expired' | 'pending' | 'unpaid';
  membership_amount?: number | null;
  membership_expires_at?: string | null;
}

interface AdminPayment {
  id: string;
  user_id: string;
  email?: string | null;
  amount?: number | null;
  currency?: string | null;
  status?: string | null;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  paid_at?: string | null;
  duration_months?: number | null;
  expires_at?: string | null;
  created_at?: string | null;
}

interface AdminMatchStats {
  matchingProfiles: number;
  evaluatedProfiles: number;
  compatiblePairs: number;
}

interface ActivationRequest {
  id: string;
  profile_id: string;
  user_id: string;
  email?: string | null;
  profile_name?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  request_message?: string | null;
  created_at?: string | null;
}

type AdminTab = 'overview' | 'profiles' | 'payments' | 'requests';

async function readJson<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Admin request failed.');
  return payload as T;
}

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function formatMoney(amount?: number | null, currency?: string | null) {
  if (typeof amount !== 'number') return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

export default function AdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [activationRequests, setActivationRequests] = useState<ActivationRequest[]>([]);
  const [matchStats, setMatchStats] = useState<AdminMatchStats>({ matchingProfiles: 0, evaluatedProfiles: 0, compatiblePairs: 0 });
  const [tab, setTab] = useState<AdminTab>('overview');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Sign in with your admin account to continue.');
      const response = await fetch('/api/admin', {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
      });
      const data = await readJson<{ profiles: AdminProfile[]; payments: AdminPayment[]; requests: ActivationRequest[]; matchStats: AdminMatchStats }>(response);
      setProfiles(data.profiles ?? []);
      setPayments(data.payments ?? []);
      setActivationRequests(data.requests ?? []);
      setMatchStats(data.matchStats ?? { matchingProfiles: 0, evaluatedProfiles: 0, compatiblePairs: 0 });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => { void loadAdminData(); }, [loadAdminData]);

  async function setProfileStatus(profile: AdminProfile) {
    const status = profile.moderation_status === 'suspended' ? 'active' : 'suspended';
    const action = status === 'suspended' ? 'Deactivate' : 'Activate';
    if (!window.confirm(`${action} ${profile.name || profile.email || 'this profile'}?`)) return;
    setBusyProfileId(profile.id);
    setError(null);
    setNotice(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Your session expired. Sign in again.');
      await readJson(await fetch('/api/admin', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ profileId: profile.id, status }),
      }));
      setProfiles((current) => current.map((item) => item.id === profile.id ? { ...item, moderation_status: status } : item));
      setNotice(`Profile ${status === 'suspended' ? 'deactivated' : 'activated'}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : `Could not ${action.toLowerCase()} profile.`);
    } finally {
      setBusyProfileId(null);
    }
  }

  async function reviewActivationRequest(request: ActivationRequest, decision: 'approve' | 'reject') {
    const action = decision === 'approve' ? 'approve' : 'reject';
    if (!window.confirm(`${action === 'approve' ? 'Activate' : 'Decline'} ${request.profile_name || 'this profile'}?`)) return;
    setBusyRequestId(request.id);
    setError(null);
    setNotice(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Your session expired. Sign in again.');
      await readJson(await fetch('/api/admin', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requestId: request.id, decision }),
      }));
      setActivationRequests((current) => current.map((item) => item.id === request.id
        ? { ...item, status: decision === 'approve' ? 'approved' : 'rejected' }
        : item));
      if (decision === 'approve') {
        setProfiles((current) => current.map((item) => item.id === request.profile_id
          ? { ...item, moderation_status: 'active' }
          : item));
      }
      setNotice(`Activation request ${decision === 'approve' ? 'approved' : 'declined'}.`);
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Could not review request.');
    } finally {
      setBusyRequestId(null);
    }
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filteredProfiles = profiles.filter((profile) => [
    profile.name, profile.email, profile.phone, profile.city, profile.sub_sect,
  ].some((value) => value?.toLowerCase().includes(normalizedSearch)));
  const filteredPayments = payments.filter((payment) => [
    payment.email, payment.user_id, payment.status, payment.razorpay_order_id, payment.razorpay_payment_id,
  ].some((value) => value?.toLowerCase().includes(normalizedSearch)));
  const filteredRequests = activationRequests.filter((request) => [
    request.profile_name, request.email, request.status, request.request_message,
  ].some((value) => value?.toLowerCase().includes(normalizedSearch)));
  const pendingRequestCount = activationRequests.filter((request) => request.status === 'pending').length;
  const paidCount = payments.filter((payment) => ['paid', 'captured', 'completed'].includes((payment.status ?? '').toLowerCase())).length;
  const inactiveCount = profiles.filter((profile) => profile.moderation_status === 'suspended').length;
  const maleCount = profiles.filter((profile) => (profile.gender ?? '').trim().toUpperCase() === 'MALE').length;
  const femaleCount = profiles.filter((profile) => (profile.gender ?? '').trim().toUpperCase() === 'FEMALE').length;
  const paidTotal = payments
    .filter((payment) => ['paid', 'captured', 'completed'].includes((payment.status ?? '').toLowerCase()))
    .reduce((sum, payment) => sum + (payment.amount ?? 0), 0);

  return (
    <main className="min-h-[80vh] bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFDF9] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#D97706]">Administration</p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#0F2942]">Management Dashboard</h1>
            <p className="mt-1 text-sm text-slate-600">Manage profiles and review payment activity.</p>
          </div>
          <button type="button" onClick={() => void loadAdminData()} disabled={loading} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#1E3A5F] disabled:opacity-60">
            {loading ? 'Refreshing…' : 'Refresh data'}
          </button>
        </header>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Registered profiles</p>
            <p className="mt-2 font-serif text-2xl font-semibold text-[#0F2942]">{loading ? '…' : profiles.length}</p>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Registrations by gender</p>
            <div className="mt-2 flex items-center gap-5">
              <div><p className="text-[11px] font-medium text-slate-500">Male</p><p className="font-serif text-2xl font-semibold text-[#0F2942]">{loading ? '…' : maleCount}</p></div>
              <div className="h-8 w-px bg-slate-200" />
              <div><p className="text-[11px] font-medium text-slate-500">Female</p><p className="font-serif text-2xl font-semibold text-[#0F2942]">{loading ? '…' : femaleCount}</p></div>
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Profiles with a match</p>
            <p className="mt-2 font-serif text-2xl font-semibold text-[#0F2942]">{loading ? '…' : matchStats.matchingProfiles.toLocaleString('en-IN')}</p>
            <p className="mt-1 text-[11px] text-slate-500">{loading ? 'Checking compatibility…' : `${matchStats.matchingProfiles} of ${matchStats.evaluatedProfiles} complete active profiles · ${matchStats.compatiblePairs} pairs under default Kundali rules`}</p>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Inactive profiles</p>
            <p className="mt-2 font-serif text-2xl font-semibold text-[#0F2942]">{loading ? '…' : inactiveCount}</p>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Successful payments · lifetime ({paidCount})</p>
            <p className="mt-2 font-serif text-2xl font-semibold text-[#0F2942]">{loading ? '…' : formatMoney(paidTotal)}</p>
          </section>
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
            <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
              {([
                ['overview', 'Overview'], ['profiles', 'Profiles'], ['payments', 'Payments'], ['requests', `Activation requests${pendingRequestCount ? ` (${pendingRequestCount})` : ''}`],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => setTab(value)} className={`rounded-lg px-3.5 py-2 text-sm font-semibold ${tab === value ? 'bg-[#0F2942] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                  {label}
                </button>
              ))}
            </nav>
            {tab !== 'overview' && (
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tab === 'profiles' ? 'Search name, email, phone…' : tab === 'requests' ? 'Search profile or request…' : 'Search email, ID, status…'} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1E3A5F] sm:max-w-sm" />
            )}
          </div>

          {(tab === 'overview' || tab === 'profiles') && (
            <div className={tab === 'overview' ? 'grid gap-6 p-5 xl:grid-cols-2' : 'p-4 sm:p-5'}>
              {tab === 'overview' && (
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="font-serif text-lg font-semibold text-[#0F2942]">Recent profiles</h2>
                    <button type="button" onClick={() => setTab('profiles')} className="text-xs font-semibold text-[#1E3A5F] hover:underline">View all</button>
                  </div>
                  <div className="space-y-2">
                    {profiles.slice(0, 5).map((profile) => (
                      <div key={profile.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                        <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{profile.name || 'Unnamed profile'}</p><p className="truncate text-xs text-slate-500">{profile.email || profile.phone || profile.id}</p></div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${profile.moderation_status === 'suspended' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{profile.moderation_status === 'suspended' ? 'Inactive' : 'Active'}</span>
                      </div>
                    ))}
                    {!loading && profiles.length === 0 && <p className="text-sm text-slate-500">No profiles found.</p>}
                  </div>
                </div>
              )}
              {tab === 'overview' ? (
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="font-serif text-lg font-semibold text-[#0F2942]">Recent payments</h2>
                    <button type="button" onClick={() => setTab('payments')} className="text-xs font-semibold text-[#1E3A5F] hover:underline">View all</button>
                  </div>
                  <div className="space-y-2">
                    {payments.slice(0, 5).map((payment) => (
                      <div key={payment.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                        <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{payment.email || payment.user_id}</p><p className="truncate text-xs text-slate-500">{formatDate(payment.paid_at || payment.created_at)}</p></div>
                        <div className="shrink-0 text-right"><p className="text-sm font-semibold text-[#0F2942]">{formatMoney(payment.amount, payment.currency)}</p><span className="text-[11px] font-semibold uppercase text-slate-500">{payment.status || 'unknown'}</span></div>
                      </div>
                    ))}
                    {!loading && payments.length === 0 && <p className="text-sm text-slate-500">No payment records found.</p>}
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wider text-slate-500"><tr><th className="pb-3 pr-4">Profile</th><th className="pb-3 pr-4">Gender</th><th className="pb-3 pr-4">Contact</th><th className="pb-3 pr-4">Community</th><th className="pb-3 pr-4">Joined</th><th className="pb-3 pr-4">Last login</th><th className="pb-3 pr-4">Membership</th><th className="pb-3 pr-4">Profile status</th><th className="pb-3">Action</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProfiles.map((profile) => (
                        <tr key={profile.id}>
                          <td className="py-3 pr-4"><p className="font-semibold text-slate-800">{profile.name || 'Unnamed profile'}</p><p className="max-w-64 truncate text-xs text-slate-500">{profile.email || profile.id}</p></td>
                          <td className="py-3 pr-4 text-slate-600">{profile.gender || '—'}</td>
                          <td className="py-3 pr-4 text-slate-600">{profile.phone || '—'}</td>
                          <td className="py-3 pr-4 text-slate-600">{profile.sub_sect || '—'}{profile.city ? ` · ${profile.city}` : ''}</td>
                          <td className="py-3 pr-4 whitespace-nowrap text-slate-600">{formatDate(profile.created_at)}</td>
                          <td className="py-3 pr-4 whitespace-nowrap text-slate-600">{formatDate(profile.last_login_at)}</td>
                          <td className="py-3 pr-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${profile.membership_status === 'paid' ? 'bg-emerald-100 text-emerald-700' : profile.membership_status === 'pending' ? 'bg-amber-100 text-amber-800' : profile.membership_status === 'expired' ? 'bg-slate-100 text-slate-600' : 'bg-red-50 text-red-700'}`}>{profile.membership_status === 'paid' ? `Paid · ${formatMoney(profile.membership_amount)}` : profile.membership_status === 'pending' ? 'Payment pending' : profile.membership_status === 'expired' ? 'Expired' : 'Unpaid'}</span>{profile.membership_status === 'paid' && <p className="mt-1 whitespace-nowrap text-[11px] text-slate-500">Until {formatDate(profile.membership_expires_at)}</p>}</td>
                          <td className="py-3 pr-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${profile.moderation_status === 'suspended' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{profile.moderation_status === 'suspended' ? 'Inactive' : 'Active'}</span></td>
                          <td className="py-3"><button type="button" onClick={() => void setProfileStatus(profile)} disabled={busyProfileId === profile.id} className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${profile.moderation_status === 'suspended' ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50' : 'border-red-200 text-red-700 hover:bg-red-50'}`}>{busyProfileId === profile.id ? 'Saving…' : profile.moderation_status === 'suspended' ? 'Activate' : 'Deactivate'}</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!loading && filteredProfiles.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No matching profiles.</p>}
                </div>
              )}
            </div>
          )}

          {tab === 'payments' && (
            <div className="overflow-x-auto p-4 sm:p-5">
              <table className="w-full min-w-[1100px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500"><tr><th className="pb-3 pr-4">Account</th><th className="pb-3 pr-4">Amount</th><th className="pb-3 pr-4">Term</th><th className="pb-3 pr-4">Status</th><th className="pb-3 pr-4">Paid at</th><th className="pb-3 pr-4">Expires</th><th className="pb-3 pr-4">Razorpay order</th><th className="pb-3">Payment ID</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="py-3 pr-4"><p className="font-semibold text-slate-800">{payment.email || 'No email'}</p><p className="text-xs text-slate-500">{payment.user_id}</p></td>
                      <td className="py-3 pr-4 whitespace-nowrap font-semibold text-[#0F2942]">{formatMoney(payment.amount, payment.currency)}</td>
                      <td className="py-3 pr-4 whitespace-nowrap text-slate-600">{payment.duration_months ? `${payment.duration_months} months` : '—'}</td>
                      <td className="py-3 pr-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-700">{payment.status || 'unknown'}</span></td>
                      <td className="py-3 pr-4 whitespace-nowrap text-slate-600">{formatDate(payment.paid_at || payment.created_at)}</td>
                      <td className="py-3 pr-4 whitespace-nowrap text-slate-600">{formatDate(payment.expires_at)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">{payment.razorpay_order_id || '—'}</td>
                      <td className="py-3 font-mono text-xs text-slate-600">{payment.razorpay_payment_id || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && filteredPayments.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No matching payments.</p>}
            </div>
          )}

          {tab === 'requests' && (
            <div className="overflow-x-auto p-4 sm:p-5">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wider text-slate-500"><tr><th className="pb-3 pr-4">Profile</th><th className="pb-3 pr-4">Request</th><th className="pb-3 pr-4">Submitted</th><th className="pb-3 pr-4">Status</th><th className="pb-3">Review</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRequests.map((request) => (
                    <tr key={request.id}>
                      <td className="py-3 pr-4"><p className="font-semibold text-slate-800">{request.profile_name || 'Profile'}</p><p className="text-xs text-slate-500">{request.email || request.user_id}</p></td>
                      <td className="max-w-md py-3 pr-4 text-slate-600">{request.request_message || 'Please review my profile for activation.'}</td>
                      <td className="py-3 pr-4 whitespace-nowrap text-slate-600">{formatDate(request.created_at)}</td>
                      <td className="py-3 pr-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ${request.status === 'pending' ? 'bg-amber-100 text-amber-800' : request.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{request.status}</span></td>
                      <td className="py-3">
                        {request.status === 'pending' ? <div className="flex gap-2">
                          <button type="button" onClick={() => void reviewActivationRequest(request, 'approve')} disabled={busyRequestId === request.id} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{busyRequestId === request.id ? 'Saving…' : 'Approve & activate'}</button>
                          <button type="button" onClick={() => void reviewActivationRequest(request, 'reject')} disabled={busyRequestId === request.id} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Decline</button>
                        </div> : <span className="text-xs text-slate-500">Reviewed</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && filteredRequests.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No activation requests.</p>}
            </div>
          )}
        </section>
        <p className="text-xs leading-relaxed text-slate-500">Payment rows are read-only here. Successful status comes from Razorpay verification; this dashboard does not manually mark payments as paid.</p>
      </div>
    </main>
  );
}
