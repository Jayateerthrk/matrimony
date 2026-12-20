import { MOCK_PROFILES, MockMatrimonyProfile } from '@/data/mock-profiles';

const STORAGE_KEY = 'brahmin_matrimony_profiles_v1';

export function loadStoredProfiles(): MockMatrimonyProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function loadAllProfiles(): MockMatrimonyProfile[] {
  return [...loadStoredProfiles(), ...MOCK_PROFILES];
}

export function saveLocalProfile(profile: MockMatrimonyProfile): void {
  if (typeof window === 'undefined') return;
  const existing = loadStoredProfiles().filter((p) => p.id !== profile.id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([profile, ...existing]));
}

export function clearStoredProfiles(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}