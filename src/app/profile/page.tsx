'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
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
}

const EMPTY_DRAFT: Partial<ProfileRow> = {
  name: '',
  gender: 'Male',
  age: '',
  city: '',
  sub_sect: 'MADHWA',
  gotra: '',
  rashi: '',
  nakshatra: '',
  profession: '',
  phone: '',
};

export default function ProfilePage() {
  const router = useRouter();
  const supabase = createClient();

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [draft, setDraft] = useState<Partial<ProfileRow>>(EMPTY_DRAFT);
  const [hasActiveMembership, setHasActiveMembership] = useState(false);

  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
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

      // 1. Check active membership
      const { data: payments } = await supabase
        .from('membership_payments')
        .select('id')
        .eq('user_id', currentUser.id)
        .eq('status', 'paid')
        .limit(1);

      setHasActiveMembership(Boolean(payments && payments.length > 0));

      // 2. Load profile by owner_id first, fallback to id
      let foundProfile: ProfileRow | null = null;

      const byOwner = await supabase
        .from('profiles')
        .select('*')
        .eq('owner_id', currentUser.id)
        .maybeSingle();

      if (byOwner.data) {
        foundProfile = byOwner.data as ProfileRow;
      } else {
        const byId = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUser.id)
          .maybeSingle();

        if (byId.data) {
          foundProfile = byId.data as ProfileRow;
        }
      }

      if (foundProfile) {
        setProfile(foundProfile);
        setDraft(foundProfile);
        setIsEditing(false);
      } else {
        // No profile yet: open directly in edit mode so user can create one
        setProfile(null);
        setDraft({ ...EMPTY_DRAFT, email: currentUser.email ?? '' });
        setIsEditing(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function startEdit() {
    setError(null);
    setMessage(null);
    setDraft(profile ? { ...profile } : { ...EMPTY_DRAFT, email: user?.email ?? '' });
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
      const payload = {
        name: (draft.name ?? '').trim(),
        gender: (draft.gender ?? '').trim(),
        age: draft.age === '' || draft.age == null ? null : Number(draft.age),
        city: (draft.city ?? '').trim(),
        sub_sect: (draft.sub_sect ?? '').trim(),
        gotra: (draft.gotra ?? '').trim(),
        rashi: (draft.rashi ?? '').trim(),
        nakshatra: (draft.nakshatra ?? '').trim(),
        profession: (draft.profession ?? '').trim(),
        phone: (draft.phone ?? '').trim() || null,
      };

      if (profile) {
        const { data, error: updateError } = await supabase
          .from('profiles')
          .update(payload)
          .eq('id', profile.id)
          .select('*')
          .single();

        if (updateError) throw updateError;
        setProfile(data as ProfileRow);
        setDraft(data as ProfileRow);
      } else {
        const { data, error: insertError } = await supabase
          .from('profiles')
          .insert({
            ...payload,
            owner_id: user.id,
            email: user.email ?? null,
          })
          .select('*')
          .single();

        if (insertError) throw insertError;
        setProfile(data as ProfileRow);
        setDraft(data as ProfileRow);
      }

      setIsEditing(false);
      setMessage('Profile saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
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
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
              ✓ Membership Active
            </span>
          ) : (
            <Link
              href="/matches"
              className="rounded-md bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
            >
              Unlock Contacts (₹100)
            </Link>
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
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Name</dt>
              <dd className="mt-1 text-sm font-medium text-neutral-900">{profile.name || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Gender</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.gender || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Age</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.age ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">City</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.city || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Sub-sect</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.sub_sect || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Gotra</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.gotra || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Rashi</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.rashi || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Nakshatra</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.nakshatra || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Profession</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.profession || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Phone</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.phone || '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">Email</dt>
              <dd className="mt-1 text-sm text-neutral-900">{profile.email || user?.email || '—'}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm space-y-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={draft.name ?? ''}
                onChange={(e) => updateField('name', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Gender</label>
              <select
                value={draft.gender ?? 'Male'}
                onChange={(e) => updateField('gender', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Age</label>
              <input
                type="number"
                min={18}
                max={99}
                value={draft.age ?? ''}
                onChange={(e) => updateField('age', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">City</label>
              <input
                type="text"
                value={draft.city ?? ''}
                onChange={(e) => updateField('city', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Sub-sect</label>
              <select
                value={draft.sub_sect ?? 'MADHWA'}
                onChange={(e) => updateField('sub_sect', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              >
                <option value="MADHWA">Madhwa</option>
                <option value="SMARTHA">Smartha</option>
                <option value="SRI_VAISHNAVA">Sri Vaishnava</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Gotra</label>
              <input
                type="text"
                value={draft.gotra ?? ''}
                onChange={(e) => updateField('gotra', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Rashi</label>
              <input
                type="text"
                value={draft.rashi ?? ''}
                onChange={(e) => updateField('rashi', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Nakshatra</label>
              <input
                type="text"
                value={draft.nakshatra ?? ''}
                onChange={(e) => updateField('nakshatra', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Profession</label>
              <input
                type="text"
                value={draft.profession ?? ''}
                onChange={(e) => updateField('profession', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Phone</label>
              <input
                type="tel"
                value={draft.phone ?? ''}
                onChange={(e) => updateField('phone', e.target.value)}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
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