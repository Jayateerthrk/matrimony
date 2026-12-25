'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

export function PortalHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getUser()
      .then(({ data }: { data: { user: User | null } }) => {
        if (active) setUser(data.user ?? null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event: AuthChangeEvent, session: Session | null) => {
        if (active) setUser(session?.user ?? null);
      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-700 text-sm font-bold text-white">
            VM
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-neutral-900">
              Brahmin Matrimony
            </div>
            <div className="text-xs text-neutral-500">
              Deterministic Kundali Portal
            </div>
          </div>
        </Link>

        {/* Navigation */}
        <nav className="hidden items-center gap-1 md:flex">
          <Link
            href="/"
            className={`rounded-md px-3 py-2 text-sm font-medium ${
              pathname === '/'
                ? 'bg-amber-50 text-amber-800'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            Home
          </Link>
          <Link
            href="/#how-it-works"
            className="rounded-md px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            How It Works
          </Link>
          <Link
            href="/#benefits"
            className="rounded-md px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            Benefits
          </Link>
          <Link
            href="/matches"
            className={`rounded-md px-3 py-2 text-sm font-medium ${
              pathname === '/matches'
                ? 'bg-amber-50 text-amber-800'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            Match Workbench
          </Link>
          <Link
            href="/profile"
            className={`rounded-md px-3 py-2 text-sm font-medium ${
              pathname === '/profile'
                ? 'bg-amber-50 text-amber-800'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            My Profile
          </Link>
        </nav>

        {/* Auth Action */}
        <div className="flex items-center gap-3">
          {user ? (
            <>
              <span className="hidden max-w-[160px] truncate text-xs text-neutral-500 lg:inline">
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}