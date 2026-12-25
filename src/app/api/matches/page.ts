'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { fetchMyProfile } from '@/lib/supabase/profiles';

declare global {
  interface Window {
    Razorpay: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void;
      theme?: { color?: string };
    }) => { open: () => void };
  }
}

interface MatchProfile {
  id: string;
  full_name?: string;
  name?: string;
  gender?: string;
  age?: number;
  city?: string;
  sub_sect?: string;
  gotra?: string;
  rashi?: string;
  nakshatra?: string;
  profession?: string;
  has_active_membership?: boolean;
  kundali_score?: number;
}

export default function MatchesPage() {
  const [accessState, setAccessState] = useState<
    'CHECKING' | 'UNAUTHENTICATED' | 'NO_PROFILE' | 'READY'
  >('CHECKING');

  const [matches, setMatches] = useState<MatchProfile[]>([]);
  const [hasActiveMembership, setHasActiveMembership] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [unlockedContacts, setUnlockedContacts] = useState<
    Record<string, { email: string; phone: string }>
  >({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState('');

  useEffect(() => {
    async function verifyAccessAndLoadMatches() {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setAccessState('UNAUTHENTICATED');
        return;
      }

      const myProfile = await fetchMyProfile();
      if (!myProfile) {
        setAccessState('NO_PROFILE');
        return;
      }

      setHasActiveMembership(Boolean(myProfile.has_active_membership));

      // Fetch non-contact match fields only (email/phone stay server-protected)
      const { data: profilesData, error } = await supabase
        .from('profiles')
        .select(
          'id, full_name, gender, age, city, sub_sect, gotra, rashi, nakshatra, profession'
        )
        .neq('owner_id', user.id);

      if (!error && profilesData) {
        setMatches(profilesData as MatchProfile[]);
      }

      setAccessState('READY');
    }

    verifyAccessAndLoadMatches();
  }, []);

  async function handleUnlockMembership() {
    setPaymentError('');
    setIsPaying(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('Please sign in first.');
      }

      // 1. Create ₹100 order on server
      const orderRes = await fetch('/api/membership/create-order', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const orderData = await orderRes.json();

      if (!orderRes.ok) {
        throw new Error(orderData.error || 'Could not start payment.');
      }

      // 2. Open Razorpay Checkout
      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Brahmin Matrimony',
        description: 'Unlock Match Contacts Membership (₹100)',
        order_id: orderData.orderId,
        theme: { color: '#b45309' },
        handler: async (response) => {
          // 3. Verify signature on server
          const verifyRes = await fetch('/api/membership/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify(response),
          });
          const verifyData = await verifyRes.json();

          if (!verifyRes.ok || !verifyData.verified) {
            setPaymentError(verifyData.error || 'Payment verification failed.');
            setIsPaying(false);
            return;
          }

          // 4. Enable contact view in UI
          setHasActiveMembership(true);
          setIsPaying(false);
        },
      });

      razorpay.open();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Payment failed.');
      setIsPaying(false);
    }
  }

  async function handleViewContact(profileId: string) {
    setPaymentError('');
    setLoadingContactId(profileId);

    try {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('Please sign in first.');
      }

      const res = await fetch('/api/matches/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ profileId }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.code === 'PAYMENT_REQUIRED') {
          setHasActiveMembership(false);
        }
        throw new Error(data.error || 'Could not load contact details.');
      }

      setUnlockedContacts((prev) => ({
        ...prev,
        [profileId]: { email: data.email, phone: data.phone },
      }));
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : 'Failed to fetch contact.'
      );
    } finally {
      setLoadingContactId(null);
    }
  }

  if (accessState === 'CHECKING') {
    return (
      <main className="mx-auto max-w-4xl px-6 py-16 text-center text-sm text-stone-600">
        Checking access...
      </main>
    );
  }

  if (accessState === 'UNAUTHENTICATED') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-900">
          Registration Required
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Please register or sign in to view matches and Kundali compatibility
          scores.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-block rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
        >
          Register / Sign In
        </Link>
      </main>
    );
  }

  if (accessState === 'NO_PROFILE') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-900">
          Complete Your Profile
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          You&apos;re signed in, but please finish creating your profile before
          browsing matches.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-block rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
        >
          Complete Registration
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="lazyOnload"
      />

      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">
              Match Workbench
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              Browse compatible profiles and unlock contact details with your
              membership.
            </p>
          </div>

          {!hasActiveMembership ? (
            <button
              type="button"
              onClick={handleUnlockMembership}
              disabled={isPaying}
              className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {isPaying ? 'Processing...' : 'Unlock All Contacts (₹100)'}
            </button>
          ) : (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              ✓ Membership Active
            </span>
          )}
        </div>

        {paymentError && (
          <div className="mb-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {paymentError}
          </div>
        )}

        {matches.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-600">
            No matching profiles found yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((profile) => {
              const displayName = profile.full_name || profile.name || 'Member';
              const contact = unlockedContacts[profile.id];

              return (
                <div
                  key={profile.id}
                  className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-semibold text-stone-900">
                          {displayName}
                        </h2>
                        <p className="text-xs text-stone-500">
                          {[
                            profile.age ? `${profile.age} yrs` : null,
                            profile.city,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      </div>
                      {profile.kundali_score !== undefined && (
                        <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                          {profile.kundali_score}/36
                        </span>
                      )}
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-stone-700">
                      {profile.sub_sect && (
                        <p>
                          <span className="font-medium">Sub-sect:</span>{' '}
                          {profile.sub_sect}
                        </p>
                      )}
                      {profile.gotra && (
                        <p>
                          <span className="font-medium">Gotra:</span>{' '}
                          {profile.gotra}
                        </p>
                      )}
                      {(profile.rashi || profile.nakshatra) && (
                        <p>
                          <span className="font-medium">Kundali:</span>{' '}
                          {[profile.rashi, profile.nakshatra]
                            .filter(Boolean)
                            .join(' / ')}
                        </p>
                      )}
                      {profile.profession && (
                        <p>
                          <span className="font-medium">Profession:</span>{' '}
                          {profile.profession}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-stone-100 pt-3">
                    {!hasActiveMembership ? (
                      <button
                        type="button"
                        onClick={handleUnlockMembership}
                        disabled={isPaying}
                        className="w-full rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                      >
                        {isPaying ? 'Processing...' : 'Unlock Contact (₹100)'}
                      </button>
                    ) : contact ? (
                      <div className="space-y-1 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-900">
                        <p>
                          <span className="font-semibold">Phone:</span>{' '}
                          {contact.phone}
                        </p>
                        <p>
                          <span className="font-semibold">Email:</span>{' '}
                          {contact.email}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleViewContact(profile.id)}
                        disabled={loadingContactId === profile.id}
                        className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {loadingContactId === profile.id
                          ? 'Loading...'
                          : 'View Contact'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}