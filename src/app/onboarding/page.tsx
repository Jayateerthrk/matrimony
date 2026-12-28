'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import ProfileActivationNotice from '@/components/ProfileActivationNotice';
import { formatMembershipPlan, MEMBERSHIP_PLAN } from '@/lib/membership/plan';
import {
  deleteProfilePhoto,
  fetchProfilePhotos,
  setPrimaryProfilePhoto,
  type ProfilePhotoRecord,
} from '@/lib/supabase/profiles';
import { GOTRA_VALUES } from '@/lib/kundali/gotras';
import { RASHI_ORDER, NAKSHATRA_ORDER } from '@/lib/kundali/tables';
import { computeSiderealMoonChart } from '@/lib/kundali/ephemeris';
import indianCities from '@/data/indian-cities.json';

interface ProfileRow {
  id: string;
  owner_id?: string | null;
  name?: string | null;
  gender?: string | null;
  age?: number | string | null;
  city?: string | null;
  education?: string | null;
  profession?: string | null;
  creator_role?: string | null;
  bio?: string | null;
  sub_sect?: string | null;
  gotra?: string | null;
  manglik_status?: string | null;
  rashi?: string | null;
  nakshatra?: string | null;
  pada?: number | string | null;
  moon_longitude_deg?: number | string | null;
  photo_visibility?: string | null;
  email?: string | null;
  phone?: string | null;
  has_active_membership?: boolean | null;
  moderation_status?: 'active' | 'suspended' | null;
  photo_url?: string | null;
  avatar_url?: string | null;
  profile_photo_url?: string | null;
  photo?: string | null;
  image_url?: string | null;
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

const PHOTO_BUCKET = 'profile-photos';
const MAX_PROFILE_PHOTOS = 5;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const EMPTY_DRAFT: Partial<ProfileRow> = {
  name: '',
  gender: 'MALE',
  age: '',
  city: '',
  education: '',
  profession: '',
  creator_role: 'SELF',
  bio: '',
  sub_sect: 'MADHWA',
  gotra: '',
  manglik_status: 'NONE',
  rashi: 'VRISHABHA',
  nakshatra: 'ROHINI',
  pada: '1',
  moon_longitude_deg: '',
  photo_visibility: 'BLURRED_UNTIL_SHORTLIST',
  phone: '',
  photo_url: '',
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

function formatCreatorRole(role?: string | null): string {
  const r = (role ?? '').trim().toUpperCase();
  if (r === 'PARENT') return 'Parent';
  if (r === 'SIBLING') return 'Sibling';
  if (r === 'SELF') return 'Self';
  return role?.trim() || 'Self';
}

function formatVisibility(vis?: string | null): string {
  switch ((vis ?? '').trim().toUpperCase()) {
    case 'PUBLIC_IN_APP':
      return 'Visible to registered members';
    case 'MATCH_ONLY':
      return 'Approved matches only';
    case 'BLURRED_UNTIL_SHORTLIST':
    default:
      return 'Blurred until shortlisted';
  }
}

function getInitials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getRawPhotoValue(row?: Partial<ProfileRow> | null): string {
  if (!row) return '';
  const candidates = [
    row.photo_url,
    row.avatar_url,
    row.profile_photo_url,
    row.photo,
    row.image_url,
  ];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim() !== '') {
      return c.trim();
    }
  }
  return '';
}

function calculateCompleteness(profile: ProfileRow | null): number {
  if (!profile) return 0;
  const fields = [
    profile.name,
    profile.gender,
    profile.age,
    profile.city,
    profile.education,
    profile.profession,
    profile.bio,
    profile.sub_sect,
    profile.gotra,
    profile.manglik_status,
    profile.rashi,
    profile.nakshatra,
    profile.pada,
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

function hasEditQueryParam(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('mode') === 'edit';
}

async function readJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    throw new Error(`Server returned an empty ${res.status} response.`);
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    const hint = text.replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(
      `Server returned ${res.status}${res.statusText ? ` ${res.statusText}` : ''}${hint ? `: ${hint}` : '.'}`
    );
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null);
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([]);
  const [profilePhotos, setProfilePhotos] = useState<ProfilePhotoRecord[]>([]);
  const [draft, setDraft] = useState<Partial<ProfileRow>>(EMPTY_DRAFT);
  const [hasActiveMembership, setHasActiveMembership] = useState(false);
  const [membershipExpiresAt, setMembershipExpiresAt] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [astroMode, setAstroMode] = useState<'BIRTH_DETAILS' | 'MANUAL_KUNDALI'>('MANUAL_KUNDALI');
  const [birthDate, setBirthDate] = useState('');
  const [birthTime, setBirthTime] = useState('');
  const [birthCity, setBirthCity] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const resolvePhotoUrl = useCallback(
    async (rawPhoto: string): Promise<string | null> => {
      if (!rawPhoto) return null;
      if (/^(https?:\/\/|data:|blob:|\/)/i.test(rawPhoto)) {
        return rawPhoto;
      }

      const normalizedPath = rawPhoto.replace(/^\/+/, '');
      const bucketCandidates = [PHOTO_BUCKET, 'avatars', 'profiles', 'photos'];

      for (const bucket of bucketCandidates) {
        const objectPath = normalizedPath.startsWith(`${bucket}/`)
          ? normalizedPath.slice(bucket.length + 1)
          : normalizedPath;

        const { data: publicData } = supabase.storage
          .from(bucket)
          .getPublicUrl(objectPath);

        if (publicData?.publicUrl) {
          return publicData.publicUrl;
        }

        const { data: signedData } = await supabase.storage
          .from(bucket)
          .createSignedUrl(objectPath, 3600);

        if (signedData?.signedUrl) {
          return signedData.signedUrl;
        }
      }

      return rawPhoto;
    },
    [supabase]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPhotoFailed(false);

    const forceEdit = hasEditQueryParam();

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

      const { data: payments } = await supabase
        .from('membership_payments')
        .select('id, status, expires_at')
        .eq('user_id', currentUser.id)
        .in('status', ['paid', 'captured', 'completed'])
        .order('expires_at', { ascending: false })
        .limit(1);
      const expiry = payments?.[0]?.expires_at ?? null;
      setMembershipExpiresAt(expiry);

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

      setHasActiveMembership(Boolean(expiry && new Date(expiry).getTime() > Date.now()));

      if (foundProfile) {
        const rawPhoto = getRawPhotoValue(foundProfile);
        const normalized: ProfileRow = {
          ...foundProfile,
          gender: normalizeGenderUpper(foundProfile.gender) || 'MALE',
          education: foundProfile.education ?? '',
          creator_role: String(currentUser.user_metadata?.creator_role ?? 'SELF'),
          bio: foundProfile.bio ?? '',
          manglik_status: foundProfile.manglik_status ?? 'NONE',
          pada: foundProfile.pada != null ? String(foundProfile.pada) : '1',
          moon_longitude_deg:
            foundProfile.moon_longitude_deg != null
              ? String(foundProfile.moon_longitude_deg)
              : '',
          photo_visibility:
            foundProfile.photo_visibility ?? 'BLURRED_UNTIL_SHORTLIST',
          photo_url: rawPhoto,
        };
        setProfile(normalized);
        setDraft(normalized);
        setPhotoSrc(await resolvePhotoUrl(rawPhoto));
        setProfilePhotos(await fetchProfilePhotos(normalized.id));
        setIsEditing(forceEdit);
      } else {
        setProfile(null);
        setDraft({ ...EMPTY_DRAFT, email: currentUser.email ?? '' });
        setPhotoSrc(null);
        setProfilePhotos([]);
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
  }, [resolvePhotoUrl, router, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (hasEditQueryParam()) {
        setIsEditing(true);
      }
      void loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length || !user) return;

    const existingCount = profile ? profilePhotos.length : pendingPhotos.length;
    const remaining = MAX_PROFILE_PHOTOS - existingCount;
    if (remaining <= 0) {
      setError('A profile can have up to 5 photos.');
      e.target.value = '';
      return;
    }
    const selected = files.slice(0, remaining);
    if (files.length > remaining) {
      setMessage(`Only the first ${remaining} new photo(s) can be added (maximum 5).`);
    }

    for (const file of selected) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        setError('Only JPEG, PNG, or WebP images are allowed.');
        e.target.value = '';
        return;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setError('Each image must be 5 MB or smaller.');
        e.target.value = '';
        return;
      }
    }

    setUploadingPhoto(true);
    setError(null);
    setMessage(null);
    setPhotoFailed(false);

    try {
      if (!profile) {
        const combined = [...pendingPhotos, ...selected];
        setPendingPhotos(combined);
        setPendingPhoto(combined[0] ?? null);
        const previewUrl = URL.createObjectURL(combined[0]);
        setDraft((prev) => ({ ...prev, photo_url: previewUrl }));
        setPhotoSrc(previewUrl);
        setMessage('Photos selected. They will upload when you save your profile.');
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Session expired. Please sign in again and retry.');
      }

      let hasPrimary = profilePhotos.some((photo) => photo.is_primary);
      const uploaded: ProfilePhotoRecord[] = [];
      for (const file of selected) {
        const formData = new FormData();
        formData.set('file', file);
        formData.set('profileId', profile.id);
        formData.set('isPrimary', String(!hasPrimary));

        const res = await fetch('/profile/photo', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: formData,
        });
        const data = await readJsonResponse<ProfilePhotoRecord & { error?: string }>(res);
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Failed to upload profile photo.');
        }
        uploaded.push(data);
        if (data.is_primary) {
          setDraft((prev) => ({ ...prev, photo_url: data.url }));
          setProfile((prev) => (prev ? { ...prev, photo_url: data.url } : prev));
          setPhotoSrc(data.url);
        }
        hasPrimary = true;
      }
      setProfilePhotos((prev) => [...prev, ...uploaded]);
      setMessage('Profile photos uploaded successfully.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to upload profile photo.'
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  }

  async function handleSetPrimary(photoId: string) {
    if (!profile) return;
    setError(null);
    try {
      await setPrimaryProfilePhoto(profile.id, photoId);
      const updated = await fetchProfilePhotos(profile.id);
      setProfilePhotos(updated);
      const primary = updated.find((photo) => photo.id === photoId);
      if (primary) {
        setPhotoSrc(primary.url);
        setDraft((prev) => ({ ...prev, photo_url: primary.url }));
        setProfile((prev) => (prev ? { ...prev, photo_url: primary.url } : prev));
      }
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : 'Failed to set primary photo.');
    }
  }

  async function handleDeletePhoto(photo: ProfilePhotoRecord) {
    if (!profile) return;
    setError(null);
    try {
      await deleteProfilePhoto(photo);
      let updated = await fetchProfilePhotos(profile.id);
      if (!updated.some((item) => item.is_primary) && updated[0]) {
        await setPrimaryProfilePhoto(profile.id, updated[0].id);
        updated = await fetchProfilePhotos(profile.id);
      }
      setProfilePhotos(updated);
      const primary = updated.find((item) => item.is_primary) ?? updated[0];
      const primaryUrl = primary?.url ?? '';
      setPhotoSrc(primaryUrl || null);
      setDraft((prev) => ({ ...prev, photo_url: primaryUrl }));
      setProfile((prev) => (prev ? { ...prev, photo_url: primaryUrl || null } : prev));
    } catch (photoError) {
      setError(photoError instanceof Error ? photoError.message : 'Failed to delete photo.');
    }
  }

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
      const orderData = await readJsonResponse<{
        error?: string;
        keyId?: string;
        orderId?: string;
        razorpay_order_id?: string;
        amount?: number;
        currency?: string;
        order?: { id?: string; amount?: number; currency?: string };
      }>(orderRes);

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
            const verifyData = await readJsonResponse<{
              verified?: boolean;
              error?: string;
            }>(verifyRes);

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
    setPhotoFailed(false);
    setDraft(
      profile
        ? {
            ...profile,
            gender: normalizeGenderUpper(profile.gender) || 'MALE',
            education: profile.education ?? '',
            creator_role: profile.creator_role ?? 'SELF',
            bio: profile.bio ?? '',
            manglik_status: profile.manglik_status ?? 'NONE',
            pada: profile.pada != null ? String(profile.pada) : '1',
            moon_longitude_deg:
              profile.moon_longitude_deg != null
                ? String(profile.moon_longitude_deg)
                : '',
            photo_visibility:
              profile.photo_visibility ?? 'BLURRED_UNTIL_SHORTLIST',
            photo_url: getRawPhotoValue(profile),
          }
        : { ...EMPTY_DRAFT, email: user?.email ?? '' }
    );
    setIsEditing(true);
  }

  function cancelEdit() {
    setError(null);
    setMessage(null);
    setPhotoFailed(false);
    if (profile) {
      setDraft({ ...profile, photo_url: getRawPhotoValue(profile) });
      setIsEditing(false);
      if (hasEditQueryParam()) {
        router.replace('/onboarding');
      }
    }
  }

  function updateField(field: keyof ProfileRow, value: string) {
    if (field === 'photo_url') {
      setPhotoFailed(false);
    }
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function calculateBirthChart() {
    setError(null);
    if (!birthDate || !birthTime || !birthCity) {
      setError('Date of birth, birth time, and birth place are required.');
      return;
    }

    const city = indianCities.find((item) => item.id === birthCity);
    if (!city) {
      setError('Please select a valid birth place.');
      return;
    }

    try {
      const chart = computeSiderealMoonChart({
        dob: birthDate,
        birthTime,
        timezone: city.timezone,
        latitude: city.latitude,
        longitude: city.longitude,
      });
      setDraft((prev) => ({
        ...prev,
        rashi: chart.rashi,
        nakshatra: chart.nakshatra,
        pada: String(chart.pada),
        moon_longitude_deg: String(chart.moonLongitudeDeg),
      }));
      setMessage('Kundali details calculated from date, time, and place of birth.');
    } catch {
      setError('Could not calculate Kundali details. Please verify birth details.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;

    setSaving(true);
    setError(null);
    setMessage(null);
    setPhotoFailed(false);

    try {
      const normalizedGender = normalizeGenderUpper(draft.gender);
      if (!normalizedGender) {
        throw new Error('Please select Male or Female.');
      }

      if (!(draft.gotra ?? '').trim()) throw new Error('Please select a Gotra.');

      let resolvedRashi = (draft.rashi ?? '').trim();
      let resolvedNakshatra = (draft.nakshatra ?? '').trim();
      let resolvedMoonLon = String(draft.moon_longitude_deg ?? '').trim();
      let resolvedPadaValue = Number(draft.pada ?? profile?.pada ?? 1);

      if (astroMode === 'BIRTH_DETAILS') {
        if (!birthDate || !birthTime || !birthCity) {
          throw new Error('Date of birth, birth time, and birth place are required.');
        }
        const city = indianCities.find((item) => item.id === birthCity);
        if (!city) throw new Error('Please select a valid birth place.');

        const chart = computeSiderealMoonChart({
          dob: birthDate,
          birthTime,
          timezone: city.timezone,
          latitude: city.latitude,
          longitude: city.longitude,
        });
        resolvedRashi = chart.rashi;
        resolvedNakshatra = chart.nakshatra;
        resolvedMoonLon = String(chart.moonLongitudeDeg);
        resolvedPadaValue = chart.pada;
      }

      if (!resolvedRashi || !resolvedNakshatra) {
        throw new Error('Please calculate or select Rashi and Nakshatra.');
      }

      const cleanedPhone = (draft.phone ?? '').trim();
      const phoneDigits = cleanedPhone.replace(/\D/g, '');
      if (!cleanedPhone || phoneDigits.length < 10) {
        throw new Error('Please enter a valid phone number (at least 10 digits).');
      }

      const cleanedEducation =
        (draft.education ?? '').trim() ||
        (profile?.education ?? '').trim() ||
        'Not specified';

      const resolvedPada =
        resolvedPadaValue >= 1 && resolvedPadaValue <= 4
          ? Math.round(resolvedPadaValue)
          : 1;

      const parsedMoonLon =
        resolvedMoonLon === '' || Number.isNaN(Number(resolvedMoonLon))
          ? null
          : Number(resolvedMoonLon);

      const cleanedPhoto = getRawPhotoValue(draft);

      const payload = {
        owner_id: user.id,
        name: (draft.name ?? '').trim(),
        gender: normalizedGender,
        age: draft.age === '' || draft.age == null ? null : Number(draft.age),
        city: (draft.city ?? '').trim(),
        education: cleanedEducation,
        profession: (draft.profession ?? '').trim(),
        bio: (draft.bio ?? '').trim(),
        sub_sect: (draft.sub_sect ?? 'MADHWA').trim(),
        gotra: (draft.gotra ?? '').trim(),
        manglik_status: (draft.manglik_status ?? 'NONE').trim().toUpperCase(),
        rashi: resolvedRashi,
        nakshatra: resolvedNakshatra,
        pada: resolvedPada,
        moon_longitude_deg: parsedMoonLon,
        photo_visibility: (
          draft.photo_visibility ?? 'BLURRED_UNTIL_SHORTLIST'
        ).trim(),
        phone: cleanedPhone,
        email: profile?.email ?? user.email ?? null,
        photo_url: pendingPhoto
          ? profile?.photo_url ?? null
          : cleanedPhoto || null,
      };

      const query = profile?.id
        ? supabase
            .from('profiles')
            .update(payload)
            .eq('id', profile.id)
            .select('*')
            .single()
        : supabase
            .from('profiles')
            .upsert(payload, { onConflict: 'owner_id' })
            .select('*')
            .single();

      const { data, error: saveError } = await query;

      if (saveError) throw saveError;

      let savedPhoto = getRawPhotoValue(data as ProfileRow) || cleanedPhoto;
      if (pendingPhotos.length > 0) {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (!accessToken) {
          throw new Error('Profile saved, but the photo upload needs you to sign in again.');
        }

        for (const [index, file] of pendingPhotos.entries()) {
          const photoForm = new FormData();
          photoForm.set('file', file);
          photoForm.set('profileId', (data as ProfileRow).id);
          photoForm.set('isPrimary', String(index === 0));
          const photoResponse = await fetch('/profile/photo', {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}` },
            body: photoForm,
          });
          const photoResult = await readJsonResponse<{ url?: string; error?: string }>(photoResponse);
          if (!photoResponse.ok || !photoResult.url) {
            throw new Error(photoResult.error || 'Profile saved, but photo upload failed. Please retry the upload.');
          }
          if (index === 0) savedPhoto = photoResult.url;
        }
        setProfilePhotos(await fetchProfilePhotos((data as ProfileRow).id));
        setPendingPhotos([]);
        setPendingPhoto(null);
      }

      const { error: metadataError } = await supabase.auth.updateUser({
        data: { creator_role: (draft.creator_role ?? 'SELF').trim().toUpperCase() },
      });
      if (metadataError) throw metadataError;

      const saved = data as ProfileRow;
      const normalizedSaved: ProfileRow = {
        ...saved,
        creator_role: (draft.creator_role ?? 'SELF').trim().toUpperCase(),
        pada: saved.pada != null ? String(saved.pada) : String(resolvedPada),
        moon_longitude_deg:
          saved.moon_longitude_deg != null
            ? String(saved.moon_longitude_deg)
            : '',
        photo_url: savedPhoto,
      };
      setProfile(normalizedSaved);
      setDraft(normalizedSaved);
      setPhotoSrc(await resolvePhotoUrl(savedPhoto));
      setIsEditing(false);
      setMessage('Profile saved successfully.');
      if (hasEditQueryParam()) {
        router.replace('/onboarding');
      }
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

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="h-20 bg-gradient-to-r from-[#0F2942] via-[#1E3A5F] to-[#2B527A] sm:h-24" />
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="-mt-10 flex items-end gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-[#EFF6FF] font-serif text-2xl font-semibold text-[#0F2942] shadow-sm">
                  {photoSrc && !photoFailed ? (
                    <img
                      key={photoSrc}
                      src={photoSrc}
                      alt={
                        profile?.name
                          ? `${profile.name} profile photo`
                          : 'Profile photo'
                      }
                      onError={() => setPhotoFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(profile?.name)
                  )}
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#0F2942]">
                    {profile?.name || 'My Profile'}
                  </h1>
                  {hasActiveMembership ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      ✓ Membership active{membershipExpiresAt ? ` until ${new Date(membershipExpiresAt).toLocaleDateString()}` : ''}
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

              <div className="flex flex-wrap items-center gap-2.5">
                {!hasActiveMembership && profile?.moderation_status !== 'suspended' && (
                  <button
                    type="button"
                    onClick={handleUnlockContacts}
                    disabled={unlocking}
                    className="rounded-xl bg-[#D97706] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] disabled:opacity-60 sm:text-sm"
                  >
                    {unlocking ? 'Opening Razorpay...' : `${membershipExpiresAt ? 'Renew membership' : 'Unlock contacts'} · ${formatMembershipPlan()}`}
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

            {profile && (
              <div className="mt-5 border-t border-slate-100 pt-4">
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
              </div>
            )}

            {!isEditing && profilePhotos.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600">Profile Photos</h2>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {profilePhotos.map((photo) => (
                    <div key={photo.id} className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <img src={photo.url} alt={`${profile?.name || 'Profile'}${photo.is_primary ? ' primary' : ''} photo`} className="aspect-square w-full object-cover" />
                      {photo.is_primary && <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 py-1 text-[10px] font-semibold text-[#1E3A5F] shadow-sm">Primary</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {profile?.moderation_status === 'suspended' && <ProfileActivationNotice />}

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
                  value={
                    profile.age != null && String(profile.age) !== ''
                      ? `${profile.age}`
                      : null
                  }
                />
                <DetailItem label="City" value={profile.city} />
                <DetailItem label="Education" value={profile.education} />
                <DetailItem label="Profession" value={profile.profession} />
                <DetailItem
                  label="Created By"
                  value={formatCreatorRole(profile.creator_role)}
                />
                <DetailItem
                  label="Photo Visibility"
                  value={formatVisibility(profile.photo_visibility)}
                />
                <div className="col-span-2">
                  <DetailItem label="Bio" value={profile.bio} />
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
                <DetailItem
                  label="Sub-sect"
                  value={formatSubSect(profile.sub_sect)}
                />
                <DetailItem label="Gotra" value={profile.gotra} />
                <DetailItem label="Manglik Status" value={profile.manglik_status} />
                <DetailItem label="Rashi" value={profile.rashi} />
                <DetailItem label="Nakshatra" value={profile.nakshatra} />
                <DetailItem label="Pada" value={profile.pada} />
                <div className="col-span-2">
                  <DetailItem
                    label="Moon Longitude (°)"
                    value={profile.moon_longitude_deg}
                  />
                </div>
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
          <form
            onSubmit={handleSave}
            className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0F2942]">
                {profile ? 'Edit Profile Details' : 'Complete Your Profile'}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                All onboarding fields are synced here so edits and saves stay
                consistent.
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

              <FieldInput
                label="Education"
                required
                placeholder="e.g., B.E. / M.Tech"
                value={draft.education ?? ''}
                onChange={(v) => updateField('education', v)}
              />

              <FieldInput
                label="Profession"
                value={draft.profession ?? ''}
                onChange={(v) => updateField('profession', v)}
              />

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Profile Created By
                </label>
                <select
                  value={(draft.creator_role ?? 'SELF').toUpperCase()}
                  onChange={(e) => updateField('creator_role', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                >
                  <option value="SELF">Self</option>
                  <option value="PARENT">Parent</option>
                  <option value="SIBLING">Sibling</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Photo Visibility
                </label>
                <select
                  value={draft.photo_visibility ?? 'BLURRED_UNTIL_SHORTLIST'}
                  onChange={(e) => updateField('photo_visibility', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                >
                  <option value="PUBLIC_IN_APP">Visible to registered members</option>
                  <option value="BLURRED_UNTIL_SHORTLIST">
                    Blurred until shortlisted
                  </option>
                  <option value="MATCH_ONLY">Approved matches only</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Short Bio
                </label>
                <textarea
                  rows={3}
                  value={draft.bio ?? ''}
                  onChange={(e) => updateField('bio', e.target.value)}
                  placeholder="Family background, values, interests..."
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                />
              </div>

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

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Gotra <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  value={draft.gotra ?? ''}
                  onChange={(e) => updateField('gotra', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                >
                  <option value="">Select Gotra</option>
                  {draft.gotra && !GOTRA_VALUES.includes(draft.gotra as (typeof GOTRA_VALUES)[number]) && (
                    <option value={draft.gotra}>{draft.gotra}</option>
                  )}
                  {GOTRA_VALUES.map((gotra) => (
                    <option key={gotra} value={gotra}>{gotra}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Manglik Status
                </label>
                <select
                  value={(draft.manglik_status ?? 'NONE').toUpperCase()}
                  onChange={(e) => updateField('manglik_status', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                >
                  <option value="NONE">NONE</option>
                  <option value="PARTIAL">PARTIAL</option>
                  <option value="FULL">FULL</option>
                  <option value="UNKNOWN">UNKNOWN</option>
                </select>
              </div>

              <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <label className="mb-3 block text-xs font-semibold uppercase tracking-wider text-slate-600">Kundali Input</label>
                <div className="mb-4 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setAstroMode('BIRTH_DETAILS')} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${astroMode === 'BIRTH_DETAILS' ? 'border-[#1E3A5F] bg-[#EFF6FF] text-[#1E3A5F]' : 'border-slate-300 bg-white text-slate-600'}`}>From Birth Details</button>
                  <button type="button" onClick={() => setAstroMode('MANUAL_KUNDALI')} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${astroMode === 'MANUAL_KUNDALI' ? 'border-[#1E3A5F] bg-[#EFF6FF] text-[#1E3A5F]' : 'border-slate-300 bg-white text-slate-600'}`}>Enter Manually</button>
                </div>

                {astroMode === 'BIRTH_DETAILS' ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FieldInput label="Date of Birth" type="date" required value={birthDate} onChange={setBirthDate} />
                    <FieldInput label="Time of Birth" type="time" required value={birthTime} onChange={setBirthTime} />
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">Birth Place <span className="text-red-600">*</span></label>
                      <select required value={birthCity} onChange={(e) => setBirthCity(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E3A5F]">
                        <option value="">Select city</option>
                        {indianCities.map((city) => (
                          <option key={city.id} value={city.id}>{city.name}, {city.state || city.country}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <button type="button" onClick={calculateBirthChart} className="rounded-xl bg-[#0F2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3A5F]">Calculate Rashi, Nakshatra & Pada</button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">Rashi <span className="text-red-600">*</span></label>
                      <select required value={draft.rashi ?? ''} onChange={(e) => updateField('rashi', e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E3A5F]">
                        <option value="">Select Rashi</option>
                        {RASHI_ORDER.map((rashi) => (
                          <option key={rashi} value={rashi}>{rashi.charAt(0) + rashi.slice(1).toLowerCase()}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">Nakshatra <span className="text-red-600">*</span></label>
                      <select required value={draft.nakshatra ?? ''} onChange={(e) => updateField('nakshatra', e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E3A5F]">
                        <option value="">Select Nakshatra</option>
                        {NAKSHATRA_ORDER.map((nakshatra) => (
                          <option key={nakshatra} value={nakshatra}>{nakshatra.replace(/_/g, ' ').toLowerCase().replace(/(^|\s)\w/g, (letter) => letter.toUpperCase())}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">Pada (1–4) <span className="text-red-600">*</span></label>
                      <select required value={String(draft.pada ?? '1')} onChange={(e) => updateField('pada', e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#1E3A5F]">
                        <option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option>
                      </select>
                    </div>
                  </div>
                )}

                {draft.rashi && draft.nakshatra && (
                  <p className="mt-3 text-xs font-medium text-slate-600">Calculated / selected: {draft.rashi} · {draft.nakshatra} · Pada {draft.pada ?? '1'} · Moon {draft.moon_longitude_deg || '—'}°</p>
                )}
              </div>

              <FieldInput
                label="Moon Longitude (°)"
                type="number"
                min={0}
                max={360}
                step="any"
                placeholder="e.g., 45.2"
                value={String(draft.moon_longitude_deg ?? '')}
                onChange={(v) => updateField('moon_longitude_deg', v)}
              />

              <FieldInput
                label="Phone"
                type="tel"
                required
                minLength={10}
                placeholder="+91 9876543210"
                value={draft.phone ?? ''}
                onChange={(v) => updateField('phone', v)}
              />

              <div className="space-y-3 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">Profile Photos</label>
                    <p className="mt-1 text-xs text-slate-500">Maximum 5 photos · JPEG, PNG, or WebP · 5 MB each</p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center rounded-xl bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E3A5F]">
                    <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photos'}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handlePhotoUpload} disabled={uploadingPhoto || saving || (profile ? profilePhotos.length >= MAX_PROFILE_PHOTOS : pendingPhotos.length >= MAX_PROFILE_PHOTOS)} className="hidden" />
                  </label>
                </div>
                {profilePhotos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {profilePhotos.map((photo) => (
                      <div key={photo.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                        <img src={photo.url} alt="Profile photo" className="aspect-square w-full object-cover" />
                        <div className="flex gap-1 p-2">
                          <button type="button" onClick={() => handleSetPrimary(photo.id)} className="flex-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[#1E3A5F]">{photo.is_primary ? 'Primary' : 'Set primary'}</button>
                          <button type="button" onClick={() => handleDeletePhoto(photo)} className="rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700">Delete</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {!profile && pendingPhotos.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {pendingPhotos.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                        <img src={URL.createObjectURL(file)} alt="Selected profile photo" className="aspect-square w-full object-cover" />
                        <div className="flex items-center justify-between p-2 text-[11px] font-semibold text-[#1E3A5F]">
                          <span>{index === 0 ? 'Primary' : 'Photo'}</span>
                          <button type="button" onClick={() => {
                            const next = pendingPhotos.filter((_, itemIndex) => itemIndex !== index);
                            setPendingPhotos(next);
                            setPendingPhoto(next[0] ?? null);
                            if (index === 0) {
                              const url = next[0] ? URL.createObjectURL(next[0]) : '';
                              setPhotoSrc(url || null);
                              setDraft((prev) => ({ ...prev, photo_url: url }));
                            }
                          }} className="text-red-700">Remove</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
              {profile && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving || uploadingPhoto}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={saving || uploadingPhoto}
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
  step,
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
  step?: number | 'any';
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
        step={step}
        minLength={minLength}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
      />
    </div>
  );
}
