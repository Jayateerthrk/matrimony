'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

function clearOnboardingDrafts() {
  if (typeof window === 'undefined') return;

  window.localStorage.removeItem('onboarding_draft');
  window.sessionStorage.removeItem('onboarding_draft');

  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('onboarding_draft')) {
      window.localStorage.removeItem(key);
    }
  }

  for (const key of Object.keys(window.sessionStorage)) {
    if (key.startsWith('onboarding_draft')) {
      window.sessionStorage.removeItem(key);
    }
  }
}

export default function LoginPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function switchMode(nextMode: 'login' | 'signup') {
    setError(null);
    setMessage(null);
    setEmail('');
    setPassword('');
    clearOnboardingDrafts();
    setMode(nextMode);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    const normalizedEmail = email.trim().toLowerCase();

    try {
      if (mode === 'login') {
        clearOnboardingDrafts();

        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
          });

        if (signInError) throw signInError;
        if (!data.session) {
          throw new Error('Could not establish a login session. Please try again.');
        }

        router.replace(`/matches?seeker=${data.session.user.id}`);
        router.refresh();
      } else {
        // Ensure a prior session cannot leak into the new registration
        try {
          await supabase.auth.signOut({ scope: 'local' });
        } catch {
          await supabase.auth.signOut();
        }
        clearOnboardingDrafts();

        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
        });

        if (signUpError) throw signUpError;

        if (data.session) {
          const sessionEmail = data.session.user.email?.toLowerCase();
          if (sessionEmail && sessionEmail !== normalizedEmail) {
            throw new Error(
              `Active session belongs to ${data.session.user.email}, not ${normalizedEmail}. Please log out and try again.`
            );
          }

          setEmail('');
          setPassword('');
          router.replace('/onboarding');
          router.refresh();
        } else {
          setMessage(
            `Account created for ${normalizedEmail}. Check your email to confirm, then sign in.`
          );
          setEmail('');
          setPassword('');
          setMode('login');
          router.refresh();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-6 py-12">
      <div className="w-full rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-neutral-900">
          {mode === 'login' ? 'Sign In' : 'Create Account'}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          {mode === 'login'
            ? 'Sign in to access your profile, matches, and unlocked contacts.'
            : 'Register for free browsing and profile setup.'}
        </p>

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {message}
          </div>
        )}

        <form
          key={mode}
          onSubmit={handleSubmit}
          autoComplete="off"
          className="mt-5 space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-medium text-neutral-700">
                Password
              </label>
              {mode === 'login' && (
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-amber-800 hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
          >
            {submitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
              ? 'Sign In'
              : 'Sign Up'}
          </button>
        </form>

        <div className="mt-4 text-center text-sm text-neutral-600">
          {mode === 'login' ? (
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className="font-medium text-amber-800 underline"
            >
              Need an account? Sign up
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-medium text-amber-800 underline"
            >
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </main>
  );
}