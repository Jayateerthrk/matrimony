import { createSupabaseBrowserClient } from './browser';
import { MockMatrimonyProfile } from '@/data/mock-profiles';
import { ManglikStatus, Nakshatra, Rashi } from '@/lib/kundali/types';

interface ProfileRow {
  id: string;
  owner_id: string;
  name: string;
  gender: 'MALE' | 'FEMALE';
  age: number;
  city: string;
  education: string;
  profession: string;
  bio: string;
  sub_sect: string;
  gotra: string;
  rashi: string;
  nakshatra: string;
  pada: number;
  manglik_status: string;
  moon_longitude_deg: number | null;
  email?: string | null;
  phone?: string | null;
}

async function getAuthenticatedUser(
  supabase: ReturnType<typeof createSupabaseBrowserClient>,
  fallbackMessage: string
) {
  let {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (!user) {
    const { data: refreshed, error: refreshError } =
      await supabase.auth.refreshSession();
    user = refreshed.user ?? null;
    authError = refreshError ?? authError;
  }

  if (!user) {
    const detail = authError?.message ? ` (${authError.message})` : '';
    throw new Error(`${fallbackMessage}${detail}`);
  }

  return user;
}

function normalizeGenderUpper(gender?: string | null): 'MALE' | 'FEMALE' {
  const g = (gender ?? '').trim().toUpperCase();
  return g === 'FEMALE' || g === 'F' || g === 'BRIDE' || g === 'WOMAN'
    ? 'FEMALE'
    : 'MALE';
}

function normalizePhone(raw?: string | null): string {
  const cleaned = (raw ?? '').trim();
  const digits = cleaned.replace(/\D/g, '');
  if (!cleaned || digits.length < 10) {
    throw new Error('A valid phone number (at least 10 digits) is required.');
  }
  return cleaned;
}

function mapRowToProfile(row: ProfileRow): MockMatrimonyProfile {
  return {
    id: row.id,
    name: row.name,
    age: row.age,
    city: row.city,
    education: row.education,
    profession: row.profession,
    bio: row.bio,
    astro: {
      profileId: row.id,
      gender: normalizeGenderUpper(row.gender),
      subSect: row.sub_sect,
      gotra: row.gotra,
      rashi: row.rashi as Rashi,
      nakshatra: row.nakshatra as Nakshatra,
      pada: row.pada as 1 | 2 | 3 | 4,
      manglikStatus: row.manglik_status as ManglikStatus,
      ...(row.moon_longitude_deg !== null
        ? { moonLongitudeDeg: Number(row.moon_longitude_deg) }
        : {}),
    },
  };
}

export async function fetchAllProfiles(): Promise<MockMatrimonyProfile[]> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as ProfileRow[]).map(mapRowToProfile);
}

export async function createProfile(input: {
  profile: Omit<MockMatrimonyProfile, 'id'>;
  email?: string;
  phone?: string;
  photoVisibility: string;
}): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const user = await getAuthenticatedUser(
    supabase,
    'Please sign in before creating a profile.'
  );

  const { profile, email, phone, photoVisibility } = input;
  const cleanedPhone = normalizePhone(phone);
  const cleanedEmail = (email ?? user.email ?? '').trim() || null;
  const normalizedGender = normalizeGenderUpper(profile.astro.gender);

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        owner_id: user.id,
        name: profile.name.trim(),
        gender: normalizedGender,
        age: profile.age,
        city: profile.city.trim(),
        education: profile.education.trim(),
        profession: profile.profession.trim(),
        bio: profile.bio.trim(),
        sub_sect: profile.astro.subSect,
        gotra: profile.astro.gotra.trim(),
        rashi: profile.astro.rashi,
        nakshatra: profile.astro.nakshatra,
        pada: profile.astro.pada,
        manglik_status: profile.astro.manglikStatus,
        moon_longitude_deg: profile.astro.moonLongitudeDeg ?? null,
        photo_visibility: photoVisibility,
        email: cleanedEmail,
        phone: cleanedPhone,
      },
      { onConflict: 'owner_id' }
    )
    .select('id')
    .single();

  if (error) throw error;

  // Keep profile_contacts in sync as well
  const { error: contactError } = await supabase
    .from('profile_contacts')
    .upsert(
      {
        profile_id: data.id,
        owner_id: user.id,
        email: cleanedEmail,
        phone: cleanedPhone,
      },
      { onConflict: 'profile_id' }
    );

  if (contactError) {
    console.warn('profile_contacts sync warning:', contactError.message);
  }

  return data.id as string;
}

export interface EditableProfileData {
  id: string;
  name: string;
  gender: 'MALE' | 'FEMALE';
  age: number;
  city: string;
  education: string;
  profession: string;
  bio: string;
  subSect: string;
  gotra: string;
  rashi: string;
  nakshatra: string;
  pada: number;
  manglikStatus: string;
  moonLongitudeDeg: number | null;
  photoVisibility: string;
  email: string;
  phone: string;
}

export async function fetchMyProfile(): Promise<EditableProfileData | null> {
  const supabase = createSupabaseBrowserClient();
  let {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    user = refreshed.user ?? null;
  }

  if (!user) return null;

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (!profile) return null;

  const { data: contact } = await supabase
    .from('profile_contacts')
    .select('email, phone')
    .eq('profile_id', profile.id)
    .maybeSingle();

  return {
    id: profile.id,
    name: profile.name,
    gender: normalizeGenderUpper(profile.gender),
    age: profile.age,
    city: profile.city,
    education: profile.education,
    profession: profile.profession,
    bio: profile.bio ?? '',
    subSect: profile.sub_sect,
    gotra: profile.gotra,
    rashi: profile.rashi,
    nakshatra: profile.nakshatra,
    pada: profile.pada,
    manglikStatus: profile.manglik_status,
    moonLongitudeDeg:
      profile.moon_longitude_deg !== null
        ? Number(profile.moon_longitude_deg)
        : null,
    photoVisibility: profile.photo_visibility ?? 'BLURRED_UNTIL_SHORTLIST',
    email: profile.email ?? contact?.email ?? user.email ?? '',
    phone: profile.phone ?? contact?.phone ?? '',
  };
}

export async function updateProfile(
  profileId: string,
  input: Omit<EditableProfileData, 'id'>
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const user = await getAuthenticatedUser(
    supabase,
    'Please sign in to update your profile.'
  );

  const cleanedPhone = normalizePhone(input.phone);
  const cleanedEmail = input.email.trim() || user.email || null;
  const normalizedGender = normalizeGenderUpper(input.gender);

  const { error } = await supabase
    .from('profiles')
    .update({
      name: input.name.trim(),
      gender: normalizedGender,
      age: input.age,
      city: input.city.trim(),
      education: input.education.trim(),
      profession: input.profession.trim(),
      bio: input.bio.trim(),
      sub_sect: input.subSect,
      gotra: input.gotra.trim(),
      rashi: input.rashi,
      nakshatra: input.nakshatra,
      pada: input.pada,
      manglik_status: input.manglikStatus,
      moon_longitude_deg: input.moonLongitudeDeg,
      photo_visibility: input.photoVisibility,
      email: cleanedEmail,
      phone: cleanedPhone,
    })
    .eq('id', profileId)
    .eq('owner_id', user.id);

  if (error) throw error;

  const { error: contactError } = await supabase
    .from('profile_contacts')
    .upsert(
      {
        profile_id: profileId,
        owner_id: user.id,
        email: cleanedEmail,
        phone: cleanedPhone,
      },
      { onConflict: 'profile_id' }
    );

  if (contactError) throw contactError;
}

export interface ProfilePhotoRecord {
  id: string;
  profile_id: string;
  storage_path: string;
  url: string;
  is_primary: boolean;
}

const PHOTO_BUCKET = 'profile-photos';

export async function fetchProfilePhotos(
  profileId: string
): Promise<ProfilePhotoRecord[]> {
  const supabase = createSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in to view profile photos.');
  const response = await fetch(`/profile/photo?profileId=${encodeURIComponent(profileId)}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Failed to load profile photos.');
  return result as ProfilePhotoRecord[];
}

export async function uploadProfilePhoto(
  profileId: string,
  file: File,
  isPrimary: boolean
): Promise<ProfilePhotoRecord> {
  const supabase = createSupabaseBrowserClient();
  const user = await getAuthenticatedUser(
    supabase,
    'Please sign in to upload photos.'
  );

  const ext = file.name.split('.').pop() || 'jpg';
  const storagePath = `${user.id}/${profileId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const {
    data: { publicUrl },
  } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(storagePath);

  const { data, error: dbError } = await supabase
    .from('profile_photos')
    .insert({
      profile_id: profileId,
      owner_id: user.id,
      storage_path: storagePath,
      url: publicUrl,
      is_primary: isPrimary,
    })
    .select('id, profile_id, storage_path, url, is_primary')
    .single();

  if (dbError) throw dbError;
  return data as ProfilePhotoRecord;
}

export async function deleteProfilePhoto(
  photo: ProfilePhotoRecord
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in to delete profile photos.');
  const response = await fetch('/profile/photo', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ photoId: photo.id }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Failed to delete profile photo.');
}

export async function setPrimaryProfilePhoto(
  profileId: string,
  photoId: string
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in to update profile photos.');
  const response = await fetch('/profile/photo', {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ profileId, photoId }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Failed to set primary photo.');
}
