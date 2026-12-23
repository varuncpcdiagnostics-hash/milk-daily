import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nila Dairy (Pilot) — Daily Milk & Dairy Distribution',
  description: 'Multilingual subscription-commerce platform for daily milk and dairy distribution in Chennai.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F7FAF4] text-[#20352B]">{children}</body>
    </html>
  );
}
