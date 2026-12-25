'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';

interface ProfileRow {
  id: string;
  owner_id?: string | null;
  name: string;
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
  email?: string | null;
  phone?: string | null;
  has_active_membership?: boolean | null;
}

interface ProfilePhotoRow {
  id: string;
  profile_id: string;
  url: string;
  is_primary: boolean;
}

function normalizeGenderUpper(gender?: string | null): 'MALE' | 'FEMALE' | '' {
  const g = (gender ?? '').trim().toUpperCase();
  if (g === 'MALE' || g === 'M' || g === 'GROOM' || g === 'MAN') return 'MALE';
  if (g === 'FEMALE' || g === 'F' || g === 'BRIDE' || g === 'WOMAN') return 'FEMALE';
  return '';
}

function MatchesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const seekerParam = searchParams.get('seeker');
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [myProfile, setMyProfile] = useState<ProfileRow | null>(null);
  const [allProfiles, setAllProfiles] = useState<ProfileRow[]>([]);
  const [photosByProfile, setPhotosByProfile] = useState<Record<string, string>>({});
  const [hasActiveMembership, setHasActiveMembership] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [cityFilter, setCityFilter] = useState('');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [professionFilter, setProfessionFilter] = useState('');
  const [subSectFilter, setSubSectFilter] = useState('ALL');

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const {
        data: { user: currentUser },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !currentUser) {
        router.replace('/login');
        return;
      }

      setUser(currentUser);

      // 1. Find the current user's profile generically (no ?seeker= required)
      let foundMine: ProfileRow | null = null;

      // 1a. Primary: owner_id === user.id
      const byOwner = await supabase
        .from('profiles')
        .select('*')
        .eq('owner_id', currentUser.id)
        .limit(1)
        .maybeSingle();

      if (byOwner.data) {
        foundMine = byOwner.data as ProfileRow;
      }

      // 1b. Fallback: explicit ?seeker=<id>
      if (!foundMine && seekerParam) {
        const bySeeker = await supabase
          .from('profiles')
          .select('*')
          .eq('id', seekerParam)
          .limit(1)
          .maybeSingle();

        if (bySeeker.data) {
          foundMine = bySeeker.data as ProfileRow;
        }
      }

      // 1c. Fallback: id === user.id
      if (!foundMine) {
        const byId = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUser.id)
          .limit(1)
          .maybeSingle();

        if (byId.data) {
          foundMine = byId.data as ProfileRow;
        }
      }

      // 1d. Fallback: match by email & auto-heal missing owner_id
      if (!foundMine && currentUser.email) {
        const byEmail = await supabase
          .from('profiles')
          .select('*')
          .ilike('email', currentUser.email)
          .limit(1)
          .maybeSingle();

        if (byEmail.data) {
          foundMine = byEmail.data as ProfileRow;
          if (!foundMine.owner_id) {
            await supabase
              .from('profiles')
              .update({ owner_id: currentUser.id })
              .eq('id', foundMine.id)
              .is('owner_id', null);
          }
        }
      }

      setMyProfile(foundMine);

      // 2. Check active membership from both membership_payments and profiles flag
      const { data: payments } = await supabase
        .from('membership_payments')
        .select('id, status')
        .eq('user_id', currentUser.id)
        .in('status', ['paid', 'captured', 'completed'])
        .limit(1);

      const active =
        Boolean(payments && payments.length > 0) ||
        Boolean(foundMine?.has_active_membership);
      setHasActiveMembership(active);

      // 3. Load all profiles
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (profilesError) throw profilesError;
      setAllProfiles((profilesData ?? []) as ProfileRow[]);

      // 4. Load primary photos for cards
      const { data: photosData } = await supabase
        .from('profile_photos')
        .select('id, profile_id, url, is_primary')
        .order('is_primary', { ascending: false });

      const map: Record<string, string> = {};
      for (const p of (photosData ?? []) as ProfilePhotoRow[]) {
        if (!map[p.profile_id]) {
          map[p.profile_id] = p.url;
        }
      }
      setPhotosByProfile(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matches.');
    } finally {
      setLoading(false);
    }
  }, [router, seekerParam, supabase]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const myGender = normalizeGenderUpper(myProfile?.gender);

  const filteredMatches = useMemo(() => {
    if (!myGender) return [];

    const targetGender = myGender === 'MALE' ? 'FEMALE' : 'MALE';

    return allProfiles.filter((p) => {
      if (myProfile && p.id === myProfile.id) return false;
      if (normalizeGenderUpper(p.gender) !== targetGender) return false;

      if (
        cityFilter.trim() &&
        !(p.city ?? '').toLowerCase().includes(cityFilter.trim().toLowerCase())
      ) {
        return false;
      }

      if (minAge !== '' && (p.age ?? 0) < Number(minAge)) return false;
      if (maxAge !== '' && (p.age ?? 999) > Number(maxAge)) return false;

      if (
        professionFilter.trim() &&
        !(p.profession ?? '')
          .toLowerCase()
          .includes(professionFilter.trim().toLowerCase())
      ) {
        return false;
      }

      if (subSectFilter !== 'ALL' && p.sub_sect !== subSectFilter) {
        return false;
      }

      return true;
    });
  }, [
    allProfiles,
    myGender,
    myProfile,
    cityFilter,
    minAge,
    maxAge,
    professionFilter,
    subSectFilter,
  ]);

  function clearFilters() {
    setCityFilter('');
    setMinAge('');
    setMaxAge('');
    setProfessionFilter('');
    setSubSectFilter('ALL');
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-12">
        <p className="text-sm text-stone-600">Loading match workbench...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">Match Workbench</h1>
            <p className="text-sm text-stone-600">
              Browse full profile details and Kundali free. Photos and direct contact
              details unlock with a ₹100 membership.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {hasActiveMembership ? (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                ✓ Membership Active
              </span>
            ) : (
              <Link
                href="/profile"
                className="rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Unlock Photos &amp; Contacts (₹100)
              </Link>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!myGender && (
          <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Complete your gender on{' '}
            <Link href="/profile" className="font-semibold underline">
              My Profile
            </Link>{' '}
            so we can show opposite-gender matches.
          </div>
        )}

        {/* Filter Bar */}
        <div className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="Location / City"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={18}
            max={99}
            value={minAge}
            onChange={(e) => setMinAge(e.target.value)}
            placeholder="Min Age"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={18}
            max={99}
            value={maxAge}
            onChange={(e) => setMaxAge(e.target.value)}
            placeholder="Max Age"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={professionFilter}
            onChange={(e) => setProfessionFilter(e.target.value)}
            placeholder="Profession"
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <select
            value={subSectFilter}
            onChange={(e) => setSubSectFilter(e.target.value)}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">All Sub-sects</option>
            <option value="MADHWA">Madhwa</option>
            <option value="SMARTHA">Smartha</option>
            <option value="SRI_VAISHNAVA">Sri Vaishnava</option>
          </select>
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Clear Filters
          </button>
        </div>

        {/* Results */}
        {filteredMatches.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white px-6 py-12 text-center text-sm text-stone-600 shadow-sm">
            No matching profiles found for the current criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredMatches.map((match) => {
              const photoUrl = photosByProfile[match.id];
              const isPhotoUnlocked =
                hasActiveMembership || match.photo_visibility === 'PUBLIC_IN_APP';

              return (
                <article
                  key={match.id}
                  className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm"
                >
                  {/* Photo Area */}
                  <div className="relative h-52 w-full bg-stone-100">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={match.name}
                        className={`h-full w-full object-cover ${
                          isPhotoUnlocked ? '' : 'blur-md scale-105'
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm text-stone-400">
                        No photo uploaded
                      </div>
                    )}

                    {!isPhotoUnlocked && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <span className="rounded-full bg-stone-900/80 px-3 py-1 text-xs font-semibold text-white">
                          Locked
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="space-y-2 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-stone-900">
                          {match.name}
                        </h2>
                        <p className="text-xs text-stone-600">
                          {match.age ?? '—'} yrs • {match.city || '—'}
                        </p>
                      </div>
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        {match.sub_sect || '—'}
                      </span>
                    </div>

                    <p className="text-xs text-stone-700">
                      <strong>Education:</strong> {match.education || '—'} •{' '}
                      <strong>Profession:</strong> {match.profession || '—'}
                    </p>

                    <div className="rounded-lg bg-stone-50 p-2.5 text-xs text-stone-700">
                      <p>
                        <strong>Gotra:</strong> {match.gotra || '—'} •{' '}
                        <strong>Manglik:</strong> {match.manglik_status || '—'}
                      </p>
                      <p className="mt-0.5">
                        <strong>Rashi / Nakshatra:</strong> {match.rashi || '—'} /{' '}
                        {match.nakshatra || '—'}
                        {match.pada ? ` (Pada ${match.pada})` : ''}
                      </p>
                    </div>

                    {match.bio && (
                      <p className="line-clamp-2 text-xs text-stone-600">
                        {match.bio}
                      </p>
                    )}

                    {/* Contact Details */}
                    <div className="border-t border-stone-100 pt-2.5 text-xs">
                      {hasActiveMembership ? (
                        <div className="space-y-0.5 text-stone-800">
                          <p>
                            <strong>Phone:</strong> {match.phone || 'Not provided'}
                          </p>
                          <p>
                            <strong>Email:</strong> {match.email || 'Not provided'}
                          </p>
                        </div>
                      ) : (
                        <p className="text-stone-500">
                          🔒 Contact details hidden — unlock with ₹100 membership.
                        </p>
                      )}
                    </div>
                  </div>
                </article>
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
        <main className="mx-auto max-w-6xl px-6 py-12">
          <p className="text-sm text-stone-600">Loading match workbench...</p>
        </main>
      }
    >
      <MatchesContent />
    </Suspense>
  );
}