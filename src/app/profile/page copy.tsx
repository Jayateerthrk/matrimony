'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { formatMembershipPlan, MEMBERSHIP_PLAN } from '@/lib/membership/plan';

interface ProfileRow {
  id: string;
  owner_id?: string | null;
  name?: string | null;
  gender?: string | null;
  age?: number | string | null;
  city?: string | null;
  sub_sect?: string | null;
  gotra?: string | null;
  rashi?: string | null;
  nakshatra?: string | null;
  profession?: string | null;
  email?: string | null;
  phone?: string | null;
  has_active_membership?: boolean | null;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const EMPTY_DRAFT: Partial<ProfileRow> = {
  name: '',
  gender: 'MALE',
  age: '',
  city: '',
  sub_sect: 'MADHWA',
  gotra: '',
  rashi: '',
  nakshatra: '',
  profession: '',
  phone: '',
};

function normalizeGenderUpper(gender?: string | null): 'MALE' | 'FEMALE' | '' {
  const g = (gender ?? '').trim().toUpperCase();
  if (g === 'MALE' || g === 'M' || g === 'GROOM' || g === 'MAN') return 'MALE';
  if (g === 'FEMALE' || g === 'F' || g === 'BRIDE' || g === 'WOMAN') return 'FEMALE';
  return '';
}

function formatGender(gender?: string | null): string {
  const norm = normalizeGenderUpper(gender);
  if (norm === 'MALE') return 'Male';
  if (norm === 'FEMALE') return 'Female';
  return 'Not added';
}

function formatSubSect(subSect?: string | null): string {
  const s = (subSect ?? '').trim().toUpperCase();
  if (s === 'MADHWA') return 'Madhwa';
  if (s === 'SMARTHA') return 'Smartha';
  if (s === 'SRI_VAISHNAVA') return 'Sri Vaishnava';
  return subSect?.trim() || 'Not added';
}

function getInitials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function calculateCompleteness(profile: ProfileRow | null): number {
  if (!profile) return 0;
  const fields = [
    profile.name,
    profile.gender,
    profile.age,
    profile.city,
    profile.sub_sect,
    profile.gotra,
    profile.rashi,
    profile.nakshatra,
    profile.profession,
    profile.phone,
  ];
  const filled = fields.filter(
    (val) => val !== null && val !== undefined && String(val).trim() !== ''
  ).length;
  return Math.round((filled / fields.length) * 100);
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

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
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

export default function ProfilePage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [draft, setDraft] = useState<Partial<ProfileRow>>(EMPTY_DRAFT);
  const [hasActiveMembership, setHasActiveMembership] = useState(false);

  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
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

      // 1. Check active membership from payments
      const { data: payments } = await supabase
        .from('membership_payments')
        .select('id, status')
        .eq('user_id', currentUser.id)
        .in('status', ['paid', 'captured', 'completed'])
        .limit(1);

      // 2. Load profile: owner_id -> id -> email (with owner_id auto-heal)
      let foundProfile: ProfileRow | null = null;

      const byOwner = await supabase
        .from('profiles')
        .select('*')
        .eq('owner_id', currentUser.id)
        .limit(1)
        .maybeSingle();

      if (byOwner.data) {
        foundProfile = byOwner.data as ProfileRow;
      }

      if (!foundProfile) {
        const byId = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUser.id)
          .limit(1)
          .maybeSingle();

        if (byId.data) {
          foundProfile = byId.data as ProfileRow;
        }
      }

      if (!foundProfile && currentUser.email) {
        const byEmail = await supabase
          .from('profiles')
          .select('*')
          .ilike('email', currentUser.email)
          .limit(1)
          .maybeSingle();

        if (byEmail.data) {
          foundProfile = byEmail.data as ProfileRow;
          if (!foundProfile.owner_id) {
            await supabase
              .from('profiles')
              .update({ owner_id: currentUser.id })
              .eq('id', foundProfile.id)
              .is('owner_id', null);
          }
        }
      }

      setHasActiveMembership(
        Boolean(payments && payments.length > 0) ||
          Boolean(foundProfile?.has_active_membership)
      );

      if (foundProfile) {
        const normalized: ProfileRow = {
          ...foundProfile,
          gender: normalizeGenderUpper(foundProfile.gender) || 'MALE',
        };
        setProfile(normalized);
        setDraft(normalized);
        setIsEditing(false);
      } else {
        setProfile(null);
        setDraft({ ...EMPTY_DRAFT, email: currentUser.email ?? '' });
        setIsEditing(true);
      }
    } catch (err: unknown) {
      const e = err as {
        message?: string;
        details?: string;
        hint?: string;
        code?: string;
      };
      console.error('Load profile error:', err);
      const parts = [
        e?.message,
        e?.details,
        e?.hint,
        e?.code ? `(${e.code})` : '',
      ].filter(Boolean);
      setError(parts.length > 0 ? parts.join(' — ') : 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleUnlockContacts() {
    setError(null);
    setMessage(null);
    setUnlocking(true);

    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error(
          'Unable to load Razorpay Checkout. Check your network and try again.'
        );
      }

      let {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        session = refreshed.session ?? null;
      }

      const accessToken = session?.access_token;
      if (!accessToken) {
        throw new Error('Session expired. Please sign in again and retry.');
      }

      const orderRes = await fetch('/api/membership/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const orderData = (await orderRes.json()) as {
        error?: string;
        keyId?: string;
        orderId?: string;
        razorpay_order_id?: string;
        amount?: number;
        currency?: string;
        order?: { id?: string; amount?: number; currency?: string };
      };

      if (!orderRes.ok) {
        throw new Error(orderData.error || 'Failed to create Razorpay order.');
      }

      const orderId =
        orderData.orderId ?? orderData.razorpay_order_id ?? orderData.order?.id;
      const amount = orderData.amount ?? orderData.order?.amount ?? MEMBERSHIP_PLAN.amountPaise;
      const currency = orderData.currency ?? orderData.order?.currency ?? 'INR';

      if (!orderData.keyId || !orderId) {
        throw new Error('Server did not return a valid Razorpay order.');
      }

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount,
        currency,
        name: 'Brahmin Matrimony',
        description: `Membership (${formatMembershipPlan()})`,
        order_id: orderId,
        prefill: {
          name: profile?.name ?? '',
          email: profile?.email ?? user?.email ?? '',
          contact: profile?.phone ?? '',
        },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verifyRes = await fetch('/api/membership/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
              },
              body: JSON.stringify(response),
            });
            const verifyData = (await verifyRes.json()) as {
              verified?: boolean;
              error?: string;
            };

            if (!verifyRes.ok || !verifyData.verified) {
              setError(verifyData.error || 'Payment verification failed.');
              setUnlocking(false);
              return;
            }

            setHasActiveMembership(true);
            setMessage('Membership activated! Contacts are now unlocked.');
            await loadData();
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Failed to verify payment.'
            );
          } finally {
            setUnlocking(false);
          }
        },
        modal: {
          ondismiss: () => setUnlocking(false),
        },
        theme: { color: '#1E3A5F' },
      });

      razorpay.open();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start Razorpay checkout.'
      );
      setUnlocking(false);
    }
  }

  function startEdit() {
    setError(null);
    setMessage(null);
    setDraft(
      profile
        ? {
            ...profile,
            gender: normalizeGenderUpper(profile.gender) || 'MALE',
          }
        : { ...EMPTY_DRAFT, email: user?.email ?? '' }
    );
    setIsEditing(true);
  }

  function cancelEdit() {
    setError(null);
    setMessage(null);
    if (profile) {
      setDraft({ ...profile });
      setIsEditing(false);
    }
  }

  function updateField(field: keyof ProfileRow, value: string) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      const normalizedGender = normalizeGenderUpper(draft.gender);
      if (!normalizedGender) {
        throw new Error('Please select Male or Female.');
      }

      const cleanedPhone = (draft.phone ?? '').trim();
      const phoneDigits = cleanedPhone.replace(/\D/g, '');
      if (!cleanedPhone || phoneDigits.length < 10) {
        throw new Error('Please enter a valid phone number (at least 10 digits).');
      }

      const payload = {
        owner_id: user.id,
        name: (draft.name ?? '').trim(),
        gender: normalizedGender,
        age: draft.age === '' || draft.age == null ? null : Number(draft.age),
        city: (draft.city ?? '').trim(),
        sub_sect: (draft.sub_sect ?? '').trim(),
        gotra: (draft.gotra ?? '').trim(),
        rashi: (draft.rashi ?? '').trim(),
        nakshatra: (draft.nakshatra ?? '').trim(),
        profession: (draft.profession ?? '').trim(),
        phone: cleanedPhone,
        email: profile?.email ?? user.email ?? null,
      };

      const { data, error: saveError } = await supabase
        .from('profiles')
        .upsert(payload, { onConflict: 'owner_id' })
        .select('*')
        .single();

      if (saveError) throw saveError;

      const saved = data as ProfileRow;
      setProfile(saved);
      setDraft(saved);
      setIsEditing(false);
      setMessage('Profile saved successfully.');
    } catch (err: unknown) {
      const e = err as {
        message?: string;
        details?: string;
        hint?: string;
        code?: string;
      };
      console.error('Save profile error:', err);
      const parts = [
        e?.message,
        e?.details,
        e?.hint,
        e?.code ? `(${e.code})` : '',
      ].filter(Boolean);
      setError(parts.length > 0 ? parts.join(' — ') : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  const completeness = calculateCompleteness(profile);

  if (loading) {
    return (
      <main className="min-h-[85vh] bg-[#FFFDF9] px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-4xl animate-pulse space-y-5">
          <div className="h-44 rounded-3xl bg-slate-200/80" />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="h-48 rounded-2xl bg-slate-200/80" />
            <div className="h-48 rounded-2xl bg-slate-200/80" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[85vh] bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFDF9] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Top Breadcrumb / Matches Link */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <Link
            href="/"
            className="font-medium text-[#1E3A5F] hover:text-[#D97706] hover:underline"
          >
            ← Back to Overview
          </Link>
          <Link
            href="/matches"
            className="font-semibold text-[#1E3A5F] hover:text-[#D97706] hover:underline"
          >
            Open Match Workbench →
          </Link>
        </div>

        {/* Alerts */}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
            {error}
          </div>
        )}
        {message && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 shadow-sm">
            {message}
          </div>
        )}

        {/* Hero Banner Card */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="h-24 bg-gradient-to-r from-[#0F2942] via-[#1E3A5F] to-[#2B527A]" />
          <div className="px-6 pb-6">
            <div className="-mt-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="flex items-end gap-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-[#EFF6FF] font-serif text-2xl font-semibold text-[#0F2942] shadow-sm">
                  {getInitials(profile?.name)}
                </div>
                <div className="pt-14 sm:pt-0 sm:pb-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#0F2942]">
                      {profile?.name || 'My Profile'}
                    </h1>
                    {hasActiveMembership ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        ✓ Membership Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        Free Member
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {profile
                      ? [
                          formatSubSect(profile.sub_sect),
                          profile.age ? `${profile.age} yrs` : null,
                          profile.city || null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : 'View your matrimony profile details. Complete and save to get started.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!hasActiveMembership && (
                  <button
                    type="button"
                    onClick={handleUnlockContacts}
                    disabled={unlocking}
                    className="rounded-xl bg-[#D97706] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] disabled:opacity-60 sm:text-sm"
                  >
                    {unlocking ? 'Opening Razorpay...' : `Membership (${formatMembershipPlan()})`}
                  </button>
                )}

                {!isEditing && profile && (
                  <button
                    type="button"
                    onClick={startEdit}
                    className="rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#1E3A5F] transition-colors hover:border-[#1E3A5F]/40 hover:bg-slate-100 sm:text-sm"
                  >
                    Edit Profile
                  </button>
                )}
              </div>
            </div>

            {/* Completeness Meter */}
            {profile && (
              <div className="mt-6 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                <div className="w-full max-w-sm">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">
                      Profile Completeness
                    </span>
                    <span className="font-semibold text-[#1E3A5F]">
                      {completeness}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1E3A5F] to-[#D97706] transition-all duration-300"
                      style={{ width: `${completeness}%` }}
                    />
                  </div>
                </div>
                {!hasActiveMembership && (
                  <p className="text-xs text-slate-500">
                    Membership {formatMembershipPlan()} · Support:{' '}
                    <a
                      href="tel:+919901077522"
                      className="font-medium text-[#1E3A5F] hover:underline"
                    >
                      +91 99010 77522
                    </a>
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* View Mode: Grouped Cards */}
        {!isEditing && profile ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="font-serif text-lg font-semibold text-[#0F2942]">
                Basic Details
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Core information shown in match cards
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                <DetailItem label="Name" value={profile.name} />
                <DetailItem label="Gender" value={formatGender(profile.gender)} />
                <DetailItem
                  label="Age"
                  value={profile.age != null && String(profile.age) !== '' ? `${profile.age}` : null}
                />
                <DetailItem label="City" value={profile.city} />
                <div className="col-span-2">
                  <DetailItem label="Profession" value={profile.profession} />
                </div>
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="font-serif text-lg font-semibold text-[#0F2942]">
                Community &amp; Kundali
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Used for Ashtakoota &amp; Gotra compatibility rules
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                <DetailItem label="Sub-sect" value={formatSubSect(profile.sub_sect)} />
                <DetailItem label="Gotra" value={profile.gotra} />
                <DetailItem label="Rashi" value={profile.rashi} />
                <DetailItem label="Nakshatra" value={profile.nakshatra} />
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0F2942]">
                    Contact Details
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Protected until mutual acceptance / unlocked membership
                  </p>
                </div>
                <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E3A5F]">
                  Privacy Protected
                </span>
              </div>
              <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
                <DetailItem label="Phone" value={profile.phone} />
                <DetailItem label="Email" value={profile.email || user?.email} />
              </dl>
            </section>
          </div>
        ) : (
          /* Edit / Create Mode */
          <form
            onSubmit={handleSave}
            className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0F2942]">
                {profile ? 'Edit Profile Details' : 'Complete Your Profile'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Keep your community, Kundali, and contact details accurate.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FieldInput
                label="Full Name"
                required
                value={draft.name ?? ''}
                onChange={(v) => updateField('name', v)}
              />

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Gender
                </label>
                <select
                  value={normalizeGenderUpper(draft.gender) || 'MALE'}
                  onChange={(e) => updateField('gender', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                >
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                </select>
              </div>

              <FieldInput
                label="Age"
                type="number"
                min={18}
                max={99}
                value={String(draft.age ?? '')}
                onChange={(v) => updateField('age', v)}
              />

              <FieldInput
                label="City"
                value={draft.city ?? ''}
                onChange={(v) => updateField('city', v)}
              />

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Sub-sect
                </label>
                <select
                  value={draft.sub_sect ?? 'MADHWA'}
                  onChange={(e) => updateField('sub_sect', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                >
                  <option value="MADHWA">Madhwa</option>
                  <option value="SMARTHA">Smartha</option>
                  <option value="SRI_VAISHNAVA">Sri Vaishnava</option>
                </select>
              </div>

              <FieldInput
                label="Gotra"
                value={draft.gotra ?? ''}
                onChange={(v) => updateField('gotra', v)}
              />

              <FieldInput
                label="Rashi"
                value={draft.rashi ?? ''}
                onChange={(v) => updateField('rashi', v)}
              />

              <FieldInput
                label="Nakshatra"
                value={draft.nakshatra ?? ''}
                onChange={(v) => updateField('nakshatra', v)}
              />

              <FieldInput
                label="Profession"
                value={draft.profession ?? ''}
                onChange={(v) => updateField('profession', v)}
              />

              <FieldInput
                label="Phone"
                type="tel"
                required
                minLength={10}
                placeholder="+91 9876543210"
                value={draft.phone ?? ''}
                onChange={(eValue) => updateField('phone', eValue)}
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
              {profile && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#D97706] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

function DetailItem({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  const isEmpty =
    value === null || value === undefined || String(value).trim() === '';
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd
        className={`mt-1 text-sm ${
          isEmpty ? 'italic text-slate-400' : 'font-medium text-[#0F2942]'
        }`}
      >
        {isEmpty ? '—' : value}
      </dd>
    </div>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder,
  min,
  max,
  minLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
  minLength?: number;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
        {label} {required && <span className="text-red-600">*</span>}
      </label>
      <input
        type={type}
        required={required}
        min={min}
        max={max}
        minLength={minLength}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
      />
    </div>
  );
}
