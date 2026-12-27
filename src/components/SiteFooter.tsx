import Link from 'next/link';
import { SITE_CONTENT } from '@/data/site-content';

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-[#0F2942] py-8 text-center text-xs text-slate-300">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
          <span>{SITE_CONTENT.brandName} · {SITE_CONTENT.tagline}</span>
          <span className="hidden text-slate-500 sm:inline">•</span>
          <a href={SITE_CONTENT.contactHref} className="font-medium text-amber-300 hover:underline">
            {SITE_CONTENT.contactLabel}: {SITE_CONTENT.contactPhone}
          </a>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-5">
          {SITE_CONTENT.footerLinks.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-amber-300">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
