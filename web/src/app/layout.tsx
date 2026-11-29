/**
 * @file layout.tsx
 * @description Root layout for the Gigan Finance Web Application.
 */

import type { Metadata } from 'next';
import Script from 'next/script';
import React from 'react';
import { GiganAppProvider } from '../contexts/GiganAppContext';
import './globals.css';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'Gigan Finance — Pencatatan Keuangan Personal & Keluarga',
  description:
    'Aplikasi web pencatatan keuangan personal & keluarga yang cepat, akurat, offline-first, dan menjaga privasi data di Google Spreadsheet milik Anda sendiri.',
  icons: {
    icon: `${basePath}/favicon.png`,
    apple: `${basePath}/logo.png`,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
        <GiganAppProvider>{children}</GiganAppProvider>
      </body>
    </html>
  );
}
