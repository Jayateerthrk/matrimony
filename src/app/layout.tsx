import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import SiteHeader from '@/components/SiteHeader';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Brahmin Matrimony | Deterministic Kundali Portal',
  description:
    'Find compatible Brahmin matrimony matches with deterministic Kundali matching, gotra checks, and privacy-first contact sharing.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen bg-stone-50 text-stone-900 antialiased`}>
        <SiteHeader />
        {children}
             </body>
    </html>
  );
}