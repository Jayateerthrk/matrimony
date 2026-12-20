'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';

const BASE_NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#benefits', label: 'Benefits' },
  { href: '/matches', label: 'Match Workbench' },
];

export function PortalHeader() {
  const pathname = usePathname();
  const [isSignedIn, setIsSignedIn] = useState<boolean>(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();

    supabase.auth.getUser().then(({ data }) => {
      setIsSignedIn(Boolean(data.user));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(Boolean(session?.user));
    });

    return () => subscription.unsubscribe();
  }, []);

  const navLinks = isSignedIn
    ? [...BASE_NAV_LINKS, { href: '/profile', label: 'My Profile' }]
    : [...BASE_NAV_LINKS, { href: '/onboarding', label: 'Register' }];

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-700 text-sm font-bold text-white">
            VM
          </span>
          <div>
            <div className="text-sm font-bold leading-tight text-stone-900">
              Brahmin Matrimony
            </div>
            <div className="text-[11px] font-medium text-stone-500">
              Deterministic Kundali Portal
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1 sm:gap-2">
          {navLinks.map((link) => {
            const isActive = link.href === pathname;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-amber-50 text-amber-800'
                    : 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {isSignedIn ? (
            <Link
              href="/profile"
              className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-800"
            >
              My Profile
            </Link>
          ) : (
            <Link
              href="/onboarding"
              className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-800"
            >
              Register Free
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}