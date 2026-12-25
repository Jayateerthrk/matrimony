'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { useSearchParams } from 'next/navigation';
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
  owner_id?: string;
  name?: string;
  gender?: string;
  age?: number;
  city?: string;
  sub_sect?: string;
  gotra?: string;
  rashi?: string;
  nakshatra?: string;
  profession?: string;
}

function getOppositeGender(gender?: string): string | null {
  if (!gender) return null;
  const normalized = gender.trim().toLowerCase();
  if (normalized === 'male' || normalized === 'm') return 'female';
  if (normalized === 'female' || normalized === 'f') return 'male';
  return null;
}

function MatchesContent() {
  const searchParams = useSearchParams();
  const seekerId = searchParams.get('seeker');

  const [accessState, setAccessState] = useState<
    'CHECKING' | 'UNAUTHENTICATED' | 'NO_PROFILE' | 'READY'
  >('CHECKING');

  const [matches, setMatches] = useState<MatchProfile[]>([]);
  const [queryError, setQueryError] = useState('');
  const [hasActiveMembership, setHasActiveMembership] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [unlockedContacts, setUnlockedContacts] = useState<
    Record<string, { email: string; phone?: string }>
  >({});
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState('');

  useEffect(() => {
    async function loadMatches() {
      setQueryError('');
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setAccessState('UNAUTHENTICATED');
        return;
      }

      const myProfile = (await fetchMyProfile()) as MatchProfile | null;
      if (!myProfile) {
        setAccessState('NO_PROFILE');
        return;
      }

      const { data: paidRows } = await supabase
        .from('membership_payments')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'paid')
        .limit(1);

      setHasActiveMembership(Boolean(paidRows && paidRows.length > 0));

      const { data, error } = await supabase
        .from('profiles')
        .select(
          'id, owner_id, name, gender, age, city, sub_sect, gotra, rashi, nakshatra, profession'
        )
        .limit(100);

      if (error) {
        setQueryError(error.message);
        setMatches([]);
        setAccessState('READY');
        return;
      }

      const rows = (data ?? []) as unknown as MatchProfile[];
      const excludedIds = new Set<string>([
        user.id,
        myProfile.id,
        ...(myProfile.owner_id ? [myProfile.owner_id] : []),
        ...(seekerId ? [seekerId] : []),
      ]);

      const oppositeGender = getOppositeGender(myProfile.gender);
      const seenKeys = new Set<string>();

      const filtered = rows.filter((row) => {
        const isSelf =
          excludedIds.has(row.id) ||
          (row.owner_id ? excludedIds.has(row.owner_id) : false);

        if (isSelf) return false;

        if (oppositeGender && row.gender) {
          const rowGender = row.gender.trim().toLowerCase();
          if (rowGender !== oppositeGender) return false;
        }

        const dedupeKey = [
          (row.name || '').trim().toLowerCase(),
          row.age ?? '',
          (row.city || '').trim().toLowerCase(),
          (row.gotra || '').trim().toLowerCase(),
        ].join('|');

        if (seenKeys.has(dedupeKey) && dedupeKey !== '|||') return false;
        seenKeys.add(dedupeKey);
        return true;
      });

      setMatches(filtered);
      setAccessState('READY');
    }

    loadMatches();
  }, [seekerId]);

  async function getFreshAccessToken(): Promise<string> {
    const supabase = createSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session?.access_token) {
      return session.access_token;
    }

    const { data: refreshed, error } = await supabase.auth.refreshSession();
    if (error || !refreshed.session?.access_token) {
      throw new Error('Session expired. Please sign in again.');
    }

    return refreshed.session.access_token;
  }

  async function handleUnlockMembership() {
    setPaymentError('');
    setIsPaying(true);

    try {
      const accessToken = await getFreshAccessToken();

      const orderRes = await fetch('/api/membership/create-order', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const orderData = await orderRes.json();

      if (!orderRes.ok) {
        throw new Error(orderData.error || 'Unauthorized');
      }

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Brahmin Matrimony',
        description: 'Unlock Match Contacts Membership (₹100)',
        order_id: orderData.orderId,
        theme: { color: '#b45309' },
        handler: async (response) => {
          const verifyRes = await fetch('/api/membership/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(response),
          });
          const verifyData = await verifyRes.json();

          if (!verifyRes.ok || !verifyData.verified) {
            setPaymentError(verifyData.error || 'Payment verification failed.');
            setIsPaying(false);
            return;
          }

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
      const accessToken = await getFreshAccessToken();

      const res = await fetch('/api/matches/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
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
        Loading matches...
      </main>
    );
  }

  if (accessState === 'UNAUTHENTICATED') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-900">Sign in required</h1>
        <p className="mt-2 text-sm text-stone-600">
          Please register or sign in to view matches.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-block rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
        >
          Go to Onboarding
        </Link>
      </main>
    );
  }

  if (accessState === 'NO_PROFILE') {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-900">
          Complete your profile
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Finish your profile setup to browse compatible matches.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-block rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
        >
          Complete Profile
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
              Free registration &amp; browsing. Unlock contact details with a
              ₹100 membership.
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

        {queryError && (
          <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Profiles query error: {queryError}
          </div>
        )}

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
              const displayName = profile.name || 'Member';
              const contact = unlockedContacts[profile.id];

              return (
                <div
                  key={profile.id}
                  className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
                >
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

                    <div className="mt-3 space-y-1 text-xs text-stone-700">
                      {profile.sub_sect && <p>Sub-sect: {profile.sub_sect}</p>}
                      {profile.gotra && <p>Gotra: {profile.gotra}</p>}
                      {(profile.rashi || profile.nakshatra) && (
                        <p>
                          Kundali:{' '}
                          {[profile.rashi, profile.nakshatra]
                            .filter(Boolean)
                            .join(' / ')}
                        </p>
                      )}
                      {profile.profession && (
                        <p>Profession: {profile.profession}</p>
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
                          <span className="font-semibold">Email:</span>{' '}
                          {contact.email}
                        </p>
                        {contact.phone && (
                          <p>
                            <span className="font-semibold">Phone:</span>{' '}
                            {contact.phone}
                          </p>
                        )}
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

export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-4xl px-6 py-16 text-center text-sm text-stone-600">
          Loading...
        </main>
      }
    >
      <MatchesContent />
    </Suspense>
  );
}