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
    <main className="min-h-[85vh] bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFDF9] px-4 py-12 sm:px-6 lg:py-16">
      <div className="mx-auto grid max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 lg:grid-cols-12">
        {/* Left Brand & Trust Panel */}
        <div className="flex flex-col justify-between bg-[#0F2942] p-8 text-white lg:col-span-5 lg:p-10">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-medium text-blue-200 transition-colors hover:text-amber-300"
            >
              ← Back to Home
            </Link>

            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Brahmin Matrimony
            </div>

            <h2 className="mt-4 font-serif text-3xl font-semibold leading-snug tracking-tight">
              A calm, trustworthy space for families.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-blue-100">
              Built for Madhwa, Smartha, and Sri Vaishnava communities with
              transparent 36-point Ashtakoota matching and privacy-first controls.
            </p>

            <ul className="mt-8 space-y-4 text-sm text-blue-50">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>Self, Parent &amp; Sibling profile onboarding</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>Gotra separation, dosha exceptions &amp; rule audit logs</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>Protected contact details until mutual acceptance</span>
              </li>
            </ul>
          </div>

          <div className="mt-10 border-t border-white/10 pt-5 text-xs text-blue-200">
            Need help signing in?{' '}
            <a
              href="tel:+919901077522"
              className="font-semibold text-amber-300 hover:underline"
            >
              +91 99010 77522
            </a>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center p-8 sm:p-10 lg:col-span-7 lg:p-12">
          {/* Mode Switcher Tabs */}
          <div className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-50 p-1 sm:w-auto sm:self-start">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 rounded-lg px-5 py-2 text-sm font-semibold transition-all sm:flex-none ${
                mode === 'login'
                  ? 'bg-[#1E3A5F] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 rounded-lg px-5 py-2 text-sm font-semibold transition-all sm:flex-none ${
                mode === 'signup'
                  ? 'bg-[#1E3A5F] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#0F2942]'
              }`}
            >
              Create Account
            </button>
          </div>

          <div className="mt-6">
            <h1 className="font-serif text-2xl font-semibold text-[#0F2942] sm:text-3xl">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {mode === 'login'
                ? 'Sign in to access your profile, matches, and unlocked contacts.'
                : 'Register for free browsing and profile setup.'}
            </p>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {message}
            </div>
          )}

          <form
            key={mode}
            onSubmit={handleSubmit}
            autoComplete="off"
            className="mt-6 space-y-5"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Email Address
              </label>
              <input
                type="email"
                required
                autoComplete="off"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Password
                </label>
                {mode === 'login' && (
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-[#D97706] hover:text-[#B45309] hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <input
                type="password"
                required
                minLength={6}
                placeholder={
                  mode === 'login' ? 'Enter your password' : 'Minimum 6 characters'
                }
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#D97706] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] hover:shadow disabled:opacity-60"
            >
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                ? 'Sign In'
                : 'Sign Up Free'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="font-semibold text-[#1E3A5F] hover:text-[#D97706] hover:underline"
              >
                Need an account? Sign up
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-[#1E3A5F] hover:text-[#D97706] hover:underline"
              >
                Already have an account? Sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}