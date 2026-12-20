import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { PortalHeader } from '@/components/PortalHeader';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Brahmin Matrimony • Deterministic Kundali Portal',
  description:
    'Community matrimony platform with deterministic Ashtakoota matching and transparent rule audit logs.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-stone-50 text-stone-900 antialiased`}>
        <PortalHeader />
        {children}
      </body>
    </html>
  );
}