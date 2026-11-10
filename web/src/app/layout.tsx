/**
 * @file layout.tsx
 * @description Root layout for the Gigan Finance Developer / Main Admin Next.js Web Application.
 */

import type { Metadata } from 'next';
import React from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gigan Finance — Developer & Main Admin Console',
  description:
    'Dashboard Developer & Admin Utama Gigan Finance untuk memantau data pengguna, peta sebaran daerah (Maps), dan penindakan pelanggaran akun.',
  icons: {
    icon: '/favicon.png',
    apple: '/logo.png',
  },
};

/**
 * Root HTML layout wrapper for Next.js App Router.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

