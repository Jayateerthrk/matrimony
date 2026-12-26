'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';

export default function ForgotPasswordPage() {
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const redirectTo = `${window.location.origin}/reset-password`;

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        normalizedEmail,
        { redirectTo }
      );

      if (resetError) throw resetError;
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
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
              href="/login"
              className="inline-flex items-center gap-2 text-xs font-medium text-blue-200 transition-colors hover:text-amber-300"
            >
              ← Back to Sign In
            </Link>

            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
              Account Recovery
            </div>

            <h2 className="mt-4 font-serif text-3xl font-semibold leading-snug tracking-tight">
              Regain access to your family account.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-blue-100">
              We&apos;ll send a one-time recovery link to your registered email
              address so you can choose a new password safely.
            </p>

            <ul className="mt-8 space-y-4 text-sm text-blue-50">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>Your profile, shortlisted matches &amp; unlocks stay intact</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706]/20 text-xs font-bold text-amber-300">
                  ✓
                </span>
                <span>Check Spam or Promotions if it doesn&apos;t appear right away</span>
              </li>
            </ul>
          </div>

          <div className="mt-10 border-t border-white/10 pt-5 text-xs text-blue-200">
            Still locked out?{' '}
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
              Forgot Password
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Enter your account email and we will send a password reset link.
            </p>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {sent ? (
            <div className="mt-6 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 text-sm text-emerald-900">
              <p className="leading-relaxed">
                If an account exists for <strong>{email}</strong>, a reset link
                has been sent. Check your inbox (and spam folder).
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setError(null);
                  }}
                  className="rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50"
                >
                  Try another email
                </button>
                <Link
                  href="/login"
                  className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0F2942]"
                >
                  Back to Sign In
                </Link>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              autoComplete="off"
              className="mt-6 space-y-5"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 py-2.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[#1E3A5F] focus:bg-white focus:ring-2 focus:ring-[#1E3A5F]/15"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#D97706] px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] hover:shadow disabled:opacity-60"
              >
                {submitting ? 'Sending...' : 'Send Reset Link'}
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