'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

interface NavItem {
  href: string;
  label: string;
  matchPrefix?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Home' },
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#benefits', label: 'Benefits' },
  { href: '/matches', label: 'Match Workbench', matchPrefix: '/matches' },
  { href: '/profile', label: 'My Profile', matchPrefix: '/profile' },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function syncAdminAccess(accessToken: string | undefined) {
      if (!accessToken) {
        if (active) setIsAdmin(false);
        return;
      }
      try {
        const response = await fetch('/api/admin', {
          method: 'HEAD',
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        });
        if (active) setIsAdmin(response.ok);
      } catch {
        if (active) setIsAdmin(false);
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      if (active) setUser(data.session?.user ?? null);
      void syncAdminAccess(data.session?.access_token);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
      }
      void syncAdminAccess(session?.access_token);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);

    try {
      await supabase.auth.signOut();
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('onboarding_draft');
        window.sessionStorage.removeItem('onboarding_draft');
        Object.keys(window.sessionStorage).forEach((key) => {
          if (key.startsWith('onboarding_draft_')) {
            window.sessionStorage.removeItem(key);
          }
        });
      }
      setUser(null);
      router.replace('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  function isNavActive(item: NavItem): boolean {
    if (item.href === '/') {
      return pathname === '/';
    }
    if (item.matchPrefix) {
      return pathname.startsWith(item.matchPrefix);
    }
    return false;
  }

  const visibleNavItems = isAdmin
    ? [...NAV_ITEMS, { href: '/admin', label: 'Admin', matchPrefix: '/admin' }]
    : NAV_ITEMS;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-800 text-sm font-bold text-white shadow-sm">
            VM
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-stone-900">Brahmin Matrimony</p>
            <p className="text-xs text-stone-500">Deterministic Kundali Portal</p>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {visibleNavItems.map((item) => {
            const active = isNavActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-amber-100 text-amber-950'
                    : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <span
                title={user.email ?? undefined}
                className="max-w-[200px] truncate text-xs font-medium text-stone-600"
              >
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
              >
                {signingOut ? 'Signing out...' : 'Logout'}
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-800"
            >
              Login
            </Link>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-lg border border-stone-300 bg-white p-2 text-stone-700 hover:bg-stone-50 md:hidden"
        >
          {mobileMenuOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-stone-200 bg-white px-4 py-3 md:hidden">
          <nav
            aria-label="Mobile navigation"
            className="flex flex-col gap-1"
          >
            {visibleNavItems.map((item) => {
              const active = isNavActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2 text-sm font-medium ${
                    active
                      ? 'bg-amber-100 text-amber-950'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 flex items-center justify-between gap-3 border-t border-stone-100 pt-3">
            {user ? (
              <>
                <span className="truncate text-xs text-stone-600">
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={signingOut}
                  className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60"
                >
                  {signingOut ? 'Signing out...' : 'Logout'}
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="w-full rounded-lg bg-amber-700 px-3.5 py-2 text-center text-xs font-semibold text-white hover:bg-amber-800"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
