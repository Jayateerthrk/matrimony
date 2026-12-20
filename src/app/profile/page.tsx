'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  MANGLIK_VALUES,
  NAKSHATRA_VALUES,
  RASHI_VALUES,
  SUB_SECT_VALUES,
} from '@/lib/validation/profile-schema';
import { GOTRA_VALUES } from '@/lib/kundali/gotras';
import {
  EditableProfileData,
  ProfilePhotoRecord,
  deleteProfilePhoto,
  fetchMyProfile,
  fetchProfilePhotos,
  setPrimaryProfilePhoto,
  updateProfile,
  uploadProfilePhoto,
} from '@/lib/supabase/profiles';
import { createSupabaseBrowserClient, signOut } from '@/lib/supabase/browser';

const MAX_PHOTOS = 5;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export default function MyProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<EditableProfileData | null>(null);
  const [photos, setPhotos] = useState<ProfilePhotoRecord[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const [loading, setLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const supabase = createSupabaseBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          setIsSignedIn(false);
          setLoading(false);
          return;
        }

        setIsSignedIn(true);
        const data = await fetchMyProfile();
        setProfile(data);

        if (data) {
          const existingPhotos = await fetchProfilePhotos(data.id);
          setPhotos(existingPhotos);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to load profile.'
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function updateField<K extends keyof EditableProfileData>(
    key: K,
    value: EditableProfileData[K]
  ) {
    setProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    if (!profile) return;
    setPhotoError('');
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    if (photos.length + files.length > MAX_PHOTOS) {
      setPhotoError(`You can upload a maximum of ${MAX_PHOTOS} photos.`);
      return;
    }

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setPhotoError('Only JPEG, PNG, or WebP images are allowed.');
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setPhotoError(`${file.name} exceeds the 5 MB limit.`);
        return;
      }
    }

    setUploadingPhoto(true);
    try {
      const newlyUploaded: ProfilePhotoRecord[] = [];
      for (let i = 0; i < files.length; i++) {
        const isFirst = photos.length === 0 && i === 0;
        const record = await uploadProfilePhoto(profile.id, files[i], isFirst);
        newlyUploaded.push(record);
      }
      setPhotos((prev) => [...prev, ...newlyUploaded]);
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Could not upload photo.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleMakePrimary(photoId: string) {
    if (!profile) return;
    setPhotoError('');
    try {
      await setPrimaryProfilePhoto(profile.id, photoId);
      setPhotos((prev) =>
        prev.map((p) => ({ ...p, is_primary: p.id === photoId }))
      );
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Could not update primary photo.'
      );
    }
  }

  async function handleDeletePhoto(photo: ProfilePhotoRecord) {
    if (!profile) return;
    setPhotoError('');
    try {
      await deleteProfilePhoto(photo);
      const remaining = photos.filter((p) => p.id !== photo.id);

      // Promote first remaining photo if primary was deleted
      if (photo.is_primary && remaining.length > 0) {
        await setPrimaryProfilePhoto(profile.id, remaining[0].id);
        remaining[0] = { ...remaining[0], is_primary: true };
      }

      setPhotos(remaining);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Could not delete photo.'
      );
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;

    setSaving(true);
    setMessage('');
    setError('');

    try {
      const { id, ...rest } = profile;
      await updateProfile(id, rest);
      setMessage('Profile updated successfully.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Could not update profile.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    router.push('/');
    router.refresh();
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-12 text-sm text-stone-600">
        Loading your profile...
      </main>
    );
  }

  if (!isSignedIn) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-900">Sign in required</h1>
        <p className="mt-2 text-sm text-stone-600">
          Please register or sign in to view and edit your profile.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-block rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
        >
          Go to Registration
        </Link>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-900">No profile yet</h1>
        <p className="mt-2 text-sm text-stone-600">
          You are signed in, but haven&apos;t completed your matrimony profile.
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
      <div className="mx-auto max-w-4xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              My Profile
            </p>
            <h1 className="text-2xl font-bold text-stone-900">
              View &amp; Edit Profile
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/matches?seeker=${profile.id}`}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              View My Matches
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100"
            >
              Sign Out
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-xl border border-stone-200 bg-white p-6 shadow-sm"
        >
          {/* Photos Section */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-2">
              <div>
                <h2 className="text-lg font-semibold">
                  Profile Photos ({photos.length}/{MAX_PHOTOS})
                </h2>
                <p className="text-xs text-stone-500">
                  JPEG, PNG, or WebP • Max 5 MB each
                </p>
              </div>
              <label
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  photos.length >= MAX_PHOTOS || uploadingPhoto
                    ? 'cursor-not-allowed bg-stone-400'
                    : 'bg-stone-900 hover:bg-stone-800'
                }`}
              >
                <span>
                  {uploadingPhoto
                    ? 'Uploading...'
                    : photos.length >= MAX_PHOTOS
                      ? 'Max 5 Photos Reached'
                      : '+ Add Photos'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={photos.length >= MAX_PHOTOS || uploadingPhoto}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            {photoError && (
              <p className="text-xs text-rose-600">{photoError}</p>
            )}

            {photos.length === 0 ? (
              <p className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-xs text-stone-500">
                No photos uploaded yet. Click <strong>+ Add Photos</strong> to
                upload up to {MAX_PHOTOS} images.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="overflow-hidden rounded-lg border border-stone-200 bg-stone-100"
                  >
                    <img
                      src={photo.url}
                      alt="Profile photo"
                      className="h-32 w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-1 bg-white px-2 py-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => handleMakePrimary(photo.id)}
                        className={`font-medium ${
                          photo.is_primary
                            ? 'text-amber-700'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        {photo.is_primary ? 'Primary' : 'Make Primary'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePhoto(photo)}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Identity */}
          <section className="space-y-4">
            <h2 className="border-b border-stone-100 pb-2 text-lg font-semibold">
              Identity &amp; Background
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium">Full Name *</label>
                <input
                  type="text"
                  required
                  value={profile.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium">Gender</label>
                  <select
                    value={profile.gender}
                    onChange={(e) =>
                      updateField('gender', e.target.value as 'MALE' | 'FEMALE')
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium">Age *</label>
                  <input
                    type="number"
                    min={18}
                    max={75}
                    required
                    value={profile.age}
                    onChange={(e) => updateField('age', Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium">Current City *</label>
                <input
                  type="text"
                  required
                  value={profile.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">Education *</label>
                <input
                  type="text"
                  required
                  value={profile.education}
                  onChange={(e) => updateField('education', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">Profession *</label>
                <input
                  type="text"
                  required
                  value={profile.profession}
                  onChange={(e) => updateField('profession', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">
                  Photo Visibility
                </label>
                <select
                  value={profile.photoVisibility}
                  onChange={(e) =>
                    updateField('photoVisibility', e.target.value)
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="PUBLIC_IN_APP">
                    Visible to registered members
                  </option>
                  <option value="BLURRED_UNTIL_SHORTLIST">
                    Blurred until shortlisted
                  </option>
                  <option value="MATCH_ONLY">Approved matches only</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">
                  Private Email
                </label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium">
                  Private Phone
                </label>
                <input
                  type="tel"
                  value={profile.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium">Short Bio</label>
              <textarea
                rows={3}
                value={profile.bio}
                onChange={(e) => updateField('bio', e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          </section>

          {/* Lineage & Kundali */}
          <section className="space-y-4">
            <h2 className="border-b border-stone-100 pb-2 text-lg font-semibold">
              Lineage &amp; Kundali Details
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-sm font-medium">Sub-Sect</label>
                <select
                  value={profile.subSect}
                  onChange={(e) => updateField('subSect', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {SUB_SECT_VALUES.map((sect) => (
                    <option key={sect} value={sect}>
                      {sect}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">Gotra</label>
                <select
                  value={
                    (GOTRA_VALUES as readonly string[]).includes(profile.gotra)
                      ? profile.gotra
                      : 'Other'
                  }
                  onChange={(e) => updateField('gotra', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {GOTRA_VALUES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">
                  Manglik Status
                </label>
                <select
                  value={profile.manglikStatus}
                  onChange={(e) => updateField('manglikStatus', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {MANGLIK_VALUES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">Rashi</label>
                <select
                  value={profile.rashi}
                  onChange={(e) => updateField('rashi', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {RASHI_VALUES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">Nakshatra</label>
                <select
                  value={profile.nakshatra}
                  onChange={(e) => updateField('nakshatra', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {NAKSHATRA_VALUES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium">Pada (1–4)</label>
                <select
                  value={String(profile.pada)}
                  onChange={(e) => updateField('pada', Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  {[1, 2, 3, 4].map((p) => (
                    <option key={p} value={String(p)}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {message && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              ✓ {message}
            </p>
          )}
          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <div className="flex justify-end border-t border-stone-100 pt-4">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-700 px-6 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}