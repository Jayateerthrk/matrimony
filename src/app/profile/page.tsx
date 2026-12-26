'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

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
      const amount = orderData.amount ?? orderData.order?.amount ?? 10000;
      const currency = orderData.currency ?? orderData.order?.currency ?? 'INR';

      if (!orderData.keyId || !orderId) {
        throw new Error('Server did not return a valid Razorpay order.');
      }

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount,
        currency,
        name: 'Brahmin Matrimony',
        description: 'Unlock Contacts Membership (₹100)',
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
        theme: { color: '#b45309' },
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

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <p className="text-sm text-neutral-600">Loading your profile...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">My Profile</h1>
          <p className="text-sm text-neutral-600">
            View your matrimony profile details. Click Edit to make changes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {hasActiveMembership ? (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              ✓ Membership Active
            </span>
          ) : (
            <button
              type="button"
              onClick={handleUnlockContacts}
              disabled={unlocking}
              className="rounded-md bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {unlocking ? 'Opening Razorpay...' : 'Unlock Contacts (₹100)'}
            </button>
          )}

          {!isEditing && profile && (
            <button
              type="button"
              onClick={startEdit}
              className="rounded-md border border-neutral-300 bg-white px-4 py-1.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
            >
              Edit Profile
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {!isEditing && profile ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Name
              </dt>
              <dd className="mt-1 text-sm font-medium text-neutral-900">
                {profile.name || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Gender
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.gender || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Age
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.age ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                City
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.city || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Sub-sect
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.sub_sect || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Gotra
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.gotra || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Rashi
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.rashi || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Nakshatra
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.nakshatra || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Profession
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.profession || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Phone
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.phone || '—'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Email
              </dt>
              <dd className="mt-1 text-sm text-neutral-900">
                {profile.email || user?.email || '—'}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Full Name
              </label>
              <input
                type="text"
                required
                value={draft.name ?? ''}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Gender
              </label>
              <select
                value={normalizeGenderUpper(draft.gender) || 'MALE'}
                onChange={(e) => updateField('gender', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Age
              </label>
              <input
                type="number"
                min={18}
                max={99}
                value={draft.age ?? ''}
                onChange={(e) => updateField('age', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                City
              </label>
              <input
                type="text"
                value={draft.city ?? ''}
                onChange={(e) => updateField('city', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Sub-sect
              </label>
              <select
                value={draft.sub_sect ?? 'MADHWA'}
                onChange={(e) => updateField('sub_sect', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              >
                <option value="MADHWA">Madhwa</option>
                <option value="SMARTHA">Smartha</option>
                <option value="SRI_VAISHNAVA">Sri Vaishnava</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Gotra
              </label>
              <input
                type="text"
                value={draft.gotra ?? ''}
                onChange={(e) => updateField('gotra', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Rashi
              </label>
              <input
                type="text"
                value={draft.rashi ?? ''}
                onChange={(e) => updateField('rashi', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Nakshatra
              </label>
              <input
                type="text"
                value={draft.nakshatra ?? ''}
                onChange={(e) => updateField('nakshatra', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Profession
              </label>
              <input
                type="text"
                value={draft.profession ?? ''}
                onChange={(e) => updateField('profession', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Phone <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                required
                minLength={10}
                placeholder="+91 9876543210"
                value={draft.phone ?? ''}
                onChange={(e) => updateField('phone', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {profile && (
              <button
                type="button"
                onClick={cancelEdit}
                disabled={saving}
                className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}