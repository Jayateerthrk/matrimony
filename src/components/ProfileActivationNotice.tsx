'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type RequestStatus = 'pending' | 'approved' | 'rejected' | null;

export default function ProfileActivationNotice() {
  const supabase = useMemo(() => createClient(), []);
  const [requestStatus, setRequestStatus] = useState<RequestStatus>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) throw new Error('Please sign in again.');
        const response = await fetch('/api/profile/reactivation', {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load request status.');
        if (active) setRequestStatus(result.request?.status ?? null);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load request status.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [supabase]);

  async function requestActivation() {
    setSubmitting(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const response = await fetch('/api/profile/reactivation', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: 'Please review my profile for activation.' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not submit request.');
      setRequestStatus(result.request?.status ?? 'pending');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">Profile inactive</p>
      <h2 className="mt-1 font-serif text-xl font-semibold text-[#0F2942]">Your profile is not visible in matches</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">You can still sign in and edit your profile. Request a review if you would like the admin to activate it again.</p>
      {requestStatus === 'pending' ? (
        <p role="status" className="mt-4 rounded-xl border border-amber-200 bg-white px-4 py-3 text-sm font-semibold text-amber-900">Reactivation request sent. It is waiting for admin review.</p>
      ) : (
        <button type="button" onClick={() => void requestActivation()} disabled={loading || submitting} className="mt-4 rounded-xl bg-[#0F2942] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E3A5F] disabled:cursor-wait disabled:opacity-60">
          {loading ? 'Checking request…' : submitting ? 'Sending request…' : requestStatus === 'rejected' ? 'Request another review' : 'Request activation'}
        </button>
      )}
      {requestStatus === 'rejected' && <p className="mt-2 text-xs text-slate-600">The previous request was declined. You can submit another review request.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
