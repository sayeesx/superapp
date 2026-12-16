import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Sutra Operations Console — Admin & Audit',
  description: 'Internal operations, provider integration health, booking reconciliation, and immutable audit console.',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
