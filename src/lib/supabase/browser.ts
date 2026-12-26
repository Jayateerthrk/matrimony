import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

declare global {
  var __brahminSupabaseBrowserClient: SupabaseClient | undefined;
}

function clearOnboardingStorage() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('onboarding_draft');
  window.sessionStorage.removeItem('onboarding_draft');
  for (const key of Object.keys(window.sessionStorage)) {
    if (key.startsWith('onboarding_draft_')) {
      window.sessionStorage.removeItem(key);
    }
  }
}

export function createSupabaseBrowserClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local'
    );
  }

  if (typeof window !== 'undefined') {
    if (!globalThis.__brahminSupabaseBrowserClient) {
      globalThis.__brahminSupabaseBrowserClient = createBrowserClient(
        url,
        anonKey
      );
    }
    return globalThis.__brahminSupabaseBrowserClient;
  }

  return createBrowserClient(url, anonKey);
}

export async function signUpWithEmail(email: string, password: string) {
  const supabase = createSupabaseBrowserClient();
  const normalizedEmail = email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
  });

  if (error) throw error;
  if (!data.user) {
    throw new Error('Account created. Please check your email to confirm.');
  }
  if (!data.session) {
    throw new Error(
      'Account created. Please confirm your email, then sign in before creating a profile.'
    );
  }

  clearOnboardingStorage();
  return data.user;
}

export async function signInWithEmail(email: string, password: string) {
  const supabase = createSupabaseBrowserClient();
  const normalizedEmail = email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) throw error;
  if (!data.session || !data.user) {
    throw new Error('Could not establish an active sign-in session.');
  }

  clearOnboardingStorage();
  return data.user;
}

export async function signOut() {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  clearOnboardingStorage();
  if (error) throw error;
}