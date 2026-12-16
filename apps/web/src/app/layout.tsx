import type { Metadata } from 'next';
import { Inter, Noto_Sans_Devanagari, Noto_Sans_Malayalam, Plus_Jakarta_Sans } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import { AppProviders } from '@/lib/app-context';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  weight: ['400', '600', '700'],
  variable: '--font-devanagari',
  display: 'swap',
});

const notoMalayalam = Noto_Sans_Malayalam({
  subsets: ['malayalam'],
  weight: ['400', '600', '700'],
  variable: '--font-malayalam',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Sutra — India Super App for Mobility, Travel, Food & Everyday Bookings',
  description:
    'Discover, compare compliant providers, verify fares before you pay, and manage every Indian booking in one unified platform.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en-IN"
      className={`${plusJakarta.variable} ${inter.variable} ${notoDevanagari.variable} ${notoMalayalam.variable}`}
    >
      <body className="font-sans">
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
