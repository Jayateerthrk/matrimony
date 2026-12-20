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
      gender: row.gender,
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Please sign in before creating a profile.');
  }

  const { profile, email, phone, photoVisibility } = input;

  const { data, error } = await supabase
    .from('profiles')
    .insert({
      owner_id: user.id,
      name: profile.name,
      gender: profile.astro.gender,
      age: profile.age,
      city: profile.city,
      education: profile.education,
      profession: profile.profession,
      bio: profile.bio,
      sub_sect: profile.astro.subSect,
      gotra: profile.astro.gotra,
      rashi: profile.astro.rashi,
      nakshatra: profile.astro.nakshatra,
      pada: profile.astro.pada,
      manglik_status: profile.astro.manglikStatus,
      moon_longitude_deg: profile.astro.moonLongitudeDeg ?? null,
      photo_visibility: photoVisibility,
    })
    .select('id')
    .single();

  if (error) throw error;

  if (email || phone) {
    await supabase.from('profile_contacts').upsert({
      profile_id: data.id,
      owner_id: user.id,
      email: email || null,
      phone: phone || null,
    });
  }

  return data.id as string;
}