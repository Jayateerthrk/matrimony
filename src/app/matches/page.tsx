'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import ProfileActivationNotice from '@/components/ProfileActivationNotice';
import { formatMembershipPlan } from '@/lib/membership/plan';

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
  moderation_status?: 'active' | 'suspended' | null;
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
  const [membershipExpiresAt, setMembershipExpiresAt] = useState<string | null>(null);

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
      if (foundMine?.moderation_status === 'suspended') {
        setAllProfiles([]);
        setPhotosByProfile({});
        return;
      }

      // 2. Check the paid membership's stored expiry date.
      const { data: payments } = await supabase
        .from('membership_payments')
        .select('id, status, expires_at')
        .eq('user_id', currentUser.id)
        .in('status', ['paid', 'captured', 'completed'])
        .order('expires_at', { ascending: false })
        .limit(1);

      const expiry = payments?.[0]?.expires_at ?? null;
      setMembershipExpiresAt(expiry);
      setHasActiveMembership(Boolean(expiry && new Date(expiry).getTime() > Date.now()));

      // 3. Load all profiles
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .neq('moderation_status', 'suspended')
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
      <main className="min-h-[70vh] bg-[#FFFDF9] px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-7xl animate-pulse space-y-5">
          <div className="h-48 rounded-3xl bg-[#1E3A5F]/15" />
          <div className="h-24 rounded-2xl bg-white shadow-sm" />
          <div className="grid gap-5 md:grid-cols-3">
            <div className="h-80 rounded-2xl bg-white shadow-sm" />
            <div className="h-80 rounded-2xl bg-white shadow-sm" />
            <div className="h-80 rounded-2xl bg-white shadow-sm" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFDF9] text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
        <section className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F2942] via-[#1E3A5F] to-[#2B527A] px-6 py-7 text-white shadow-lg shadow-[#0F2942]/15 sm:px-8 sm:py-9">
          <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
          <div className="pointer-events-none absolute -right-2 -top-10 h-44 w-44 rounded-full border border-white/10" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-50">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                Private match discovery
              </div>
              <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                Match Workbench
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100 sm:text-base">
                Explore compatible profiles and Kundali details. Membership unlocks
                photos and direct contact information.
              </p>
            </div>

            {myProfile?.moderation_status !== 'suspended' && <div className="flex shrink-0 items-center gap-3">
            {hasActiveMembership ? (
              <span className="rounded-full border border-emerald-200/40 bg-emerald-400/15 px-3.5 py-2 text-xs font-semibold text-emerald-50">
                ✓ Membership active{membershipExpiresAt ? ` until ${new Date(membershipExpiresAt).toLocaleDateString()}` : ''}
              </span>
            ) : (
              <Link
                href="/profile"
                className="rounded-xl bg-[#D97706] px-4 py-2.5 text-xs font-semibold text-white shadow-md transition hover:bg-[#B45309] sm:text-sm"
              >
                {membershipExpiresAt ? 'Renew membership' : 'Unlock Photos & Contacts'} ({formatMembershipPlan()})
              </Link>
            )}
            </div>}
          </div>
        </section>

        {error && (
          <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-sm">
            {error}
          </div>
        )}

        {myProfile?.moderation_status === 'suspended' ? (
          <ProfileActivationNotice />
        ) : <>
        {!myGender && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm">
            Complete your gender on{' '}
            <Link href="/profile" className="font-semibold underline">
              My Profile
            </Link>{' '}
            so we can show opposite-gender matches.
          </div>
        )}

        {/* Filter Bar */}
        <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm shadow-slate-200/50 sm:p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#0F2942]">Find your match</h2>
              <p className="mt-0.5 text-xs text-slate-500">Refine by location, age, profession, or community.</p>
            </div>
            <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E3A5F]">
              {filteredMatches.length} {filteredMatches.length === 1 ? 'profile' : 'profiles'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder="Location / City"
            className="rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-sm outline-none transition focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
          />
          <input
            type="number"
            min={18}
            max={99}
            value={minAge}
            onChange={(e) => setMinAge(e.target.value)}
            placeholder="Min Age"
            className="rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-sm outline-none transition focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
          />
          <input
            type="number"
            min={18}
            max={99}
            value={maxAge}
            onChange={(e) => setMaxAge(e.target.value)}
            placeholder="Max Age"
            className="rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-sm outline-none transition focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
          />
          <input
            type="text"
            value={professionFilter}
            onChange={(e) => setProfessionFilter(e.target.value)}
            placeholder="Profession"
            className="rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-sm outline-none transition focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
          />
          <select
            value={subSectFilter}
            onChange={(e) => setSubSectFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-sm outline-none transition focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
          >
            <option value="ALL">All Sub-sects</option>
            <option value="MADHWA">Madhwa</option>
            <option value="SMARTHA">Smartha</option>
            <option value="SRI_VAISHNAVA">Sri Vaishnava</option>
          </select>
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-[#1E3A5F] transition hover:border-[#1E3A5F]/40 hover:bg-slate-50"
          >
            Clear Filters
          </button>
          </div>
        </section>

        {/* Results */}
        {filteredMatches.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center text-sm text-slate-600 shadow-sm">
            No matching profiles found for the current criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredMatches.map((match) => {
              const photoUrl = photosByProfile[match.id];
              const isPhotoUnlocked =
                hasActiveMembership || match.photo_visibility === 'PUBLIC_IN_APP';

              return (
                <article
                  key={match.id}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-[#1E3A5F]/25 hover:shadow-lg hover:shadow-[#0F2942]/10"
                >
                  {/* Photo Area */}
                  <div className="relative h-56 w-full bg-gradient-to-br from-[#EFF6FF] to-[#E2E8F0]">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={match.name}
                        className={`h-full w-full object-cover ${
                          isPhotoUnlocked ? '' : 'blur-md scale-105'
                        }`}
                      />
                    ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-slate-500">
                          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/80 bg-white/80 font-serif text-xl font-semibold text-[#1E3A5F] shadow-sm">
                            {match.name.trim().slice(0, 1).toUpperCase() || 'M'}
                          </span>
                          <span>No photo uploaded</span>
                      </div>
                    )}

                    {!isPhotoUnlocked && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <span className="rounded-full border border-white/20 bg-[#0F2942]/85 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-sm">
                          🔒 Photo locked
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Details */}
                  <div className="space-y-3 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-serif text-lg font-semibold text-[#0F2942]">
                          {match.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {match.age ?? '—'} yrs • {match.city || '—'}
                        </p>
                      </div>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                        {match.sub_sect || '—'}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700">
                      <strong>Education:</strong> {match.education || '—'} •{' '}
                      <strong>Profession:</strong> {match.profession || '—'}
                    </p>

                    <div className="rounded-xl border border-slate-100 bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-700">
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
                    <div className="border-t border-slate-100 pt-3 text-xs">
                      {hasActiveMembership ? (
                        <div className="space-y-1 text-slate-700">
                          <p>
                            <strong>Phone:</strong> {match.phone || 'Not provided'}
                          </p>
                          <p>
                            <strong>Email:</strong> {match.email || 'Not provided'}
                          </p>
                        </div>
                      ) : (
                        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
                          🔒 Contact details hidden — membership is {formatMembershipPlan()}.
                        </p>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </>}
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
