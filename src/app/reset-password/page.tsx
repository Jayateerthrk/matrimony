'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkRecoverySession() {
      const { data } = await supabase.auth.getSession();
      if (active && data.session) {
        setReady(true);
      }
    }

    checkRecoverySession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' || session) {
        setReady(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) throw updateError;

      setDone(true);
      setTimeout(() => router.replace('/login'), 1500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update password.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-[85vh] bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFDF9] px-4 py-12 sm:px-6 lg:py-16">
      <div className="mx-auto grid max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 lg:grid-cols-12">
        {/* Left Brand & Trust Panel */}
        <div className="flex flex-col justify-between bg-[#0F2942] p-8 text-white lg:col-span-5 lg:p-10">
          <div>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-xs font-medium text-blue-200 transition-colors hover:text-amber-300"
            >
              ← Back to Sign In
            </Link>

            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Account Security
            </div>

            <h2 className="mt-4 font-serif text-3xl font-semibold leading-snug tracking-tight">
              Set a new password for your account.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-blue-100">
              Choose a strong password that you haven&apos;t used elsewhere to
              keep your family&apos;s profile and contact details protected.
            </p>

            <ul className="mt-8 space-y-4 text-sm text-blue-50">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>Minimum 6 characters required</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>All profile data and matches remain unchanged</span>
              </li>
            </ul>
          </div>

          <div className="mt-10 border-t border-white/10 pt-5 text-xs text-blue-200">
            Need help resetting?{' '}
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
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#0F2942] sm:text-3xl">
              Reset Password
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Enter and confirm your new password below.
            </p>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {done ? (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 text-sm text-emerald-900">
              <p className="font-medium">
                Password updated. Redirecting to sign in...
              </p>
            </div>
          ) : !ready ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 text-sm text-slate-600">
              <p className="leading-relaxed">
                Verifying your reset link... If this takes too long,{' '}
                <Link
                  href="/forgot-password"
                  className="font-semibold text-[#D97706] hover:text-[#B45309] hover:underline"
                >
                  request a new link
                </Link>
                .
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleUpdatePassword}
              autoComplete="off"
              className="mt-6 space-y-5"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  New password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Confirm new password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-[#D97706] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] hover:shadow disabled:opacity-60"
              >
                {saving ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            <Link
              href="/login"
              className="font-semibold text-[#1E3A5F] hover:text-[#D97706] hover:underline"
            >
              Back to Sign in
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}