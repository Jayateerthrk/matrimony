'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

interface ProfileRow {
  id: string;
  owner_id?: string | null;
  name?: string | null;
  gender?: string | null;
  age?: number | null;
  city?: string | null;
  education?: string | null;
  profession?: string | null;
  bio?: string | null;
  sub_sect?: string | null;
  gotra?: string | null;
  rashi?: string | null;
  nakshatra?: string | null;
  pada?: number | null;
  manglik_status?: string | null;
  photo_visibility?: string | null;
  has_active_membership?: boolean | null;
}

interface UnlockedContact {
  email: string;
  phone?: string;
}

interface UnlockedContactRow {
  target_profile_id: string | number;
}

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  handler: (response: RazorpayHandlerResponse) => void | Promise<void>;
  theme?: {
    color?: string;
  };
}

type SubSectFilter = 'ALL' | 'MADHWA' | 'SMARTHA' | 'SRI_VAISHNAVA';

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
    };
  }
}

function normalizeGender(gender?: string | null): 'male' | 'female' | null {
  if (!gender) return null;
  const g = gender.trim().toLowerCase();
  if (g === 'male' || g === 'm' || g === 'groom' || g === 'man') return 'male';
  if (g === 'female' || g === 'f' || g === 'bride' || g === 'woman') return 'female';
  return null;
}

function getOppositeGender(gender?: string | null): 'male' | 'female' | null {
  const normalized = normalizeGender(gender);
  if (normalized === 'male') return 'female';
  if (normalized === 'female') return 'male';
  return null;
}

function normalizeSubSect(value?: string | null): string {
  return (value ?? '').trim().toUpperCase().replace(/\s+/g, '_');
}

function getInitials(name?: string | null): string {
  const parts = (name ?? 'Profile')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function MatchesPage() {
  const router = useRouter();
  const supabase = createClient();

  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<ProfileRow | null>(null);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);

  const [hasActiveMembership, setHasActiveMembership] = useState(false);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set());
  const [contacts, setContacts] = useState<Record<string, UnlockedContact>>({});

  // Post-payment filters
  const [cityFilter, setCityFilter] = useState('');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [professionFilter, setProfessionFilter] = useState('');
  const [subSectFilter, setSubSectFilter] = useState<SubSectFilter>('ALL');

  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [loadingContactId, setLoadingContactId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMatchesData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.user) {
        router.replace('/login');
        return;
      }

      const currentUser = session.user;
      setUser(currentUser);
      setAccessToken(session.access_token);

      // 1. Check persistent paid membership from BOTH sources
      const { data: paidRows, error: payErr } = await supabase
        .from('membership_payments')
        .select('id, status')
        .eq('user_id', currentUser.id)
        .in('status', ['paid', 'captured', 'completed'])
        .limit(1);

      if (payErr) {
        console.error('membership_payments query error:', payErr);
      }

      const { data: flagProfile, error: flagErr } = await supabase
        .from('profiles')
        .select('has_active_membership')
        .or(`owner_id.eq.${currentUser.id},id.eq.${currentUser.id}`)
        .maybeSingle();

      if (flagErr) {
        console.error('profiles membership flag query error:', flagErr);
      }

      const hasPaid =
        Boolean(paidRows && paidRows.length > 0) ||
        Boolean(flagProfile?.has_active_membership);

      setHasActiveMembership(hasPaid);

      // 2. Load previously unlocked contact IDs
      const { data: unlockedRows } = await supabase
        .from('unlocked_contacts')
        .select('target_profile_id')
        .eq('viewer_user_id', currentUser.id);

      const unlockedIdList =
        (unlockedRows as UnlockedContactRow[] | null)?.map(
          (r: UnlockedContactRow) => String(r.target_profile_id)
        ) ?? [];

      const unlockedSet = new Set<string>(unlockedIdList);
      setUnlockedIds(unlockedSet);

      // 3. Load full matching profile details (never expose email/phone in unpaid UI)
      const { data: allProfiles, error: profilesError } = await supabase
        .from('profiles')
        .select(
          'id, owner_id, name, gender, age, city, education, profession, bio, sub_sect, gotra, rashi, nakshatra, pada, manglik_status, photo_visibility, has_active_membership'
        );

      if (profilesError) throw profilesError;

      const rows = (allProfiles ?? []) as ProfileRow[];
      setProfiles(rows);

      // Resolve own profile via ?seeker= query param first, then owner_id / id
      const params =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search)
          : null;
      const seekerId = params?.get('seeker') ?? null;

      const mine =
        (seekerId
          ? rows.find((r) => r.id === seekerId || r.owner_id === seekerId)
          : undefined) ||
        rows.find((r) => r.owner_id === currentUser.id) ||
        rows.find((r) => r.id === currentUser.id) ||
        null;

      console.log('matches debug:', {
        currentUserId: currentUser.id,
        seekerId,
        foundMine: mine,
        totalProfilesLoaded: rows.length,
      });

      setMyProfile(mine);

      const resolvedHasPaid = hasPaid || Boolean(mine?.has_active_membership);
      if (resolvedHasPaid !== hasPaid) {
        setHasActiveMembership(resolvedHasPaid);
      }

      // 4. Hydrate unlocked contacts via server endpoint so unpaid views never leak PII
      if (resolvedHasPaid && unlockedSet.size > 0) {
        const entries = await Promise.all(
          Array.from(unlockedSet).map(async (profileId) => {
            try {
              const res = await fetch('/api/matches/contact', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ profileId }),
              });
              if (!res.ok) return null;
              const data = await res.json();
              return [
                profileId,
                {
                  email: data.email || 'Not provided',
                  phone: data.phone || undefined,
                } satisfies UnlockedContact,
              ] as const;
            } catch {
              return null;
            }
          })
        );

        const preloaded: Record<string, UnlockedContact> = {};
        for (const item of entries) {
          if (item) {
            preloaded[item[0]] = item[1];
          }
        }
        setContacts(preloaded);
      } else {
        setContacts({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matches.');
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    loadMatchesData();
  }, [loadMatchesData]);

  const effectiveGender = useMemo(() => {
    if (myProfile?.gender) return myProfile.gender;
    if (typeof user?.user_metadata?.gender === 'string') {
      return user.user_metadata.gender;
    }
    return null;
  }, [myProfile?.gender, user?.user_metadata?.gender]);

  const excludedIds = useMemo(() => {
    const ids = new Set<string>();
    if (user?.id) ids.add(user.id);
    if (myProfile?.id) ids.add(myProfile.id);
    if (myProfile?.owner_id) ids.add(myProfile.owner_id);
    return ids;
  }, [user?.id, myProfile?.id, myProfile?.owner_id]);

  const visibleMatches = useMemo(() => {
    const oppositeGender = getOppositeGender(effectiveGender);
    if (!oppositeGender) return [];

    const seenKeys = new Set<string>();

    return profiles.filter((row) => {
      if (
        excludedIds.has(row.id) ||
        (row.owner_id && excludedIds.has(row.owner_id))
      ) {
        return false;
      }

      if (normalizeGender(row.gender) !== oppositeGender) {
        return false;
      }

      const dedupeKey = [
        (row.name ?? '').trim().toLowerCase(),
        row.age ?? '',
        (row.city ?? '').trim().toLowerCase(),
        (row.gotra ?? '').trim().toLowerCase(),
      ].join('|');

      if (dedupeKey !== '|||' && seenKeys.has(dedupeKey)) {
        return false;
      }
      seenKeys.add(dedupeKey);

      if (!hasActiveMembership) return true;

      if (
        cityFilter.trim() &&
        !(row.city ?? '').toLowerCase().includes(cityFilter.trim().toLowerCase())
      ) {
        return false;
      }

      if (minAge !== '' && (row.age ?? 0) < Number(minAge)) {
        return false;
      }

      if (maxAge !== '' && (row.age ?? 999) > Number(maxAge)) {
        return false;
      }

      if (
        professionFilter.trim() &&
        !(row.profession ?? '')
          .toLowerCase()
          .includes(professionFilter.trim().toLowerCase())
      ) {
        return false;
      }

      if (
        subSectFilter !== 'ALL' &&
        normalizeSubSect(row.sub_sect) !== subSectFilter
      ) {
        return false;
      }

      return true;
    });
  }, [
    profiles,
    effectiveGender,
    excludedIds,
    hasActiveMembership,
    cityFilter,
    minAge,
    maxAge,
    professionFilter,
    subSectFilter,
  ]);

  function resetFilters() {
    setCityFilter('');
    setMinAge('');
    setMaxAge('');
    setProfessionFilter('');
    setSubSectFilter('ALL');
  }

  async function handleUnlockMembership() {
    if (!accessToken) {
      router.replace('/login');
      return;
    }

    setPaying(true);
    setError(null);

    try {
      const sdkLoaded = await loadRazorpayScript();
      const RazorpayCtor = window.Razorpay;
      if (!sdkLoaded || !RazorpayCtor) {
        throw new Error('Razorpay checkout SDK failed to load.');
      }

      const orderRes = await fetch('/api/membership/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.orderId) {
        throw new Error(orderData.error || 'Could not create payment order.');
      }

      const rzp = new RazorpayCtor({
        key: String(orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || ''),
        amount: Number(orderData.amount || 10000),
        currency: String(orderData.currency || 'INR'),
        name: 'Brahmin Matrimony',
        description: 'Unlock All Contacts & Filters (₹100)',
        order_id: String(orderData.orderId),
        prefill: {
          name: myProfile?.name ?? '',
          email: user?.email ?? '',
        },
        handler: async (response: RazorpayHandlerResponse) => {
          try {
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
              throw new Error(verifyData.error || 'Payment verification failed.');
            }

            setHasActiveMembership(true);
            await loadMatchesData();
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed.'
            );
          }
        },
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment initiation failed.');
    } finally {
      setPaying(false);
    }
  }

  async function handleViewContact(profileId: string) {
    if (!accessToken) {
      router.replace('/login');
      return;
    }

    setLoadingContactId(profileId);
    setError(null);

    try {
      const res = await fetch('/api/matches/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ profileId }),
      });

      const data = await res.json();

      if (res.status === 403 && data.code === 'PAYMENT_REQUIRED') {
        setHasActiveMembership(false);
        setError('₹100 membership is required to unlock contact details.');
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to load contact details.');
      }

      setUnlockedIds((prev) => new Set(prev).add(profileId));
      setContacts((prev) => ({
        ...prev,
        [profileId]: {
          email: data.email,
          phone: data.phone,
        },
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load contact details.'
      );
    } finally {
      setLoadingContactId(null);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <p className="text-sm text-neutral-600">Loading matching profiles...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Match Workbench</h1>
          <p className="text-sm text-neutral-600">
            Browse full profile details and Kundali free. Photos and direct contact details unlock with a ₹100 membership.
          </p>
        </div>

        {hasActiveMembership ? (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-sm font-semibold text-emerald-700">
            ✓ Membership Active
          </span>
        ) : (
          <button
            type="button"
            onClick={handleUnlockMembership}
            disabled={paying}
            className="rounded-md bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
          >
            {paying ? 'Opening Checkout...' : 'Unlock Photos & Contacts (₹100)'}
          </button>
        )}
      </div>

      {error && (
        <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!effectiveGender && (
        <div className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Complete your gender on <strong>My Profile</strong> so we can show opposite-gender matches.
        </div>
      )}

      {hasActiveMembership && (
        <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="text"
              placeholder="Location / City"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
            <input
              type="number"
              min={18}
              max={99}
              placeholder="Min Age"
              value={minAge}
              onChange={(e) => setMinAge(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
            <input
              type="number"
              min={18}
              max={99}
              placeholder="Max Age"
              value={maxAge}
              onChange={(e) => setMaxAge(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
            <input
              type="text"
              placeholder="Profession"
              value={professionFilter}
              onChange={(e) => setProfessionFilter(e.target.value)}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            />
            <select
              value={subSectFilter}
              onChange={(e) => setSubSectFilter(e.target.value as SubSectFilter)}
              className="rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            >
              <option value="ALL">All Sub-sects</option>
              <option value="MADHWA">Madhwa</option>
              <option value="SMARTHA">Smartha</option>
              <option value="SRI_VAISHNAVA">Sri Vaishnava</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
            >
              Clear Filters
            </button>
          </div>
        </section>
      )}

      {visibleMatches.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-600">
          No matching profiles found for the current criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleMatches.map((profile) => {
            const revealed = contacts[profile.id];
            const isUnlocked = unlockedIds.has(profile.id);
            const canViewPhoto =
              hasActiveMembership ||
              (profile.photo_visibility ?? '').toLowerCase() === 'public';

            return (
              <article
                key={profile.id}
                className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="mb-4 flex items-center gap-3.5">
                    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-amber-200 bg-amber-50 text-lg font-bold text-amber-900">
                      <span className={canViewPhoto ? '' : 'blur-sm select-none'}>
                        {getInitials(profile.name)}
                      </span>
                      {!canViewPhoto && (
                        <span className="absolute inset-x-0 bottom-0 bg-neutral-900/75 py-0.5 text-center text-[10px] font-semibold text-white">
                          Locked
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-semibold text-neutral-900">
                        {profile.name || 'Unnamed Profile'}
                      </h2>
                      <p className="text-sm text-neutral-500">
                        {profile.age ? `${profile.age} yrs` : 'Age N/A'} •{' '}
                        {profile.city || 'City N/A'}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {canViewPhoto ? 'Full photo unlocked' : 'Photo blurred until ₹100 plan'}
                      </p>
                    </div>
                  </div>

                  <dl className="space-y-1.5 text-sm text-neutral-700">
                    <div>
                      <span className="font-medium text-neutral-900">Education:</span>{' '}
                      {profile.education || '—'}
                    </div>
                    <div>
                      <span className="font-medium text-neutral-900">Profession:</span>{' '}
                      {profile.profession || '—'}
                    </div>
                    <div>
                      <span className="font-medium text-neutral-900">Sub-sect:</span>{' '}
                      {profile.sub_sect || '—'}
                    </div>
                    <div>
                      <span className="font-medium text-neutral-900">Gotra:</span>{' '}
                      {profile.gotra || '—'}
                    </div>
                    <div>
                      <span className="font-medium text-neutral-900">Kundali:</span>{' '}
                      {profile.rashi || '—'} / {profile.nakshatra || '—'}
                      {profile.pada ? ` (Pada ${profile.pada})` : ''}
                    </div>
                    <div>
                      <span className="font-medium text-neutral-900">Manglik:</span>{' '}
                      {profile.manglik_status || '—'}
                    </div>
                  </dl>

                  {profile.bio && (
                    <p className="mt-3 rounded-md bg-neutral-50 p-2.5 text-xs leading-relaxed text-neutral-600">
                      {profile.bio}
                    </p>
                  )}
                </div>

                <div className="mt-5 border-t border-neutral-100 pt-4">
                  {revealed ? (
                    <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                      <div>
                        <span className="font-semibold">Email:</span> {revealed.email}
                      </div>
                      {revealed.phone && (
                        <div>
                          <span className="font-semibold">Phone:</span> {revealed.phone}
                        </div>
                      )}
                    </div>
                  ) : hasActiveMembership ? (
                    <button
                      type="button"
                      onClick={() => handleViewContact(profile.id)}
                      disabled={loadingContactId === profile.id}
                      className="w-full rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {loadingContactId === profile.id
                        ? 'Loading Contact...'
                        : isUnlocked
                        ? 'Show Unlocked Contact'
                        : 'View Contact'}
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-500">
                        Contact details hidden: Email &amp; Phone locked
                      </div>
                      <button
                        type="button"
                        onClick={handleUnlockMembership}
                        disabled={paying}
                        className="w-full rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
                      >
                        {paying ? 'Opening Checkout...' : 'Unlock Photo & Contact (₹100)'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}