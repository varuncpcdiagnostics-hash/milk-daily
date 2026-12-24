import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Nila Dairy — Pure Farm-Fresh Morning Milk & Dairy Delivery',
  description: 'Multilingual daily subscription-commerce platform for lab-tested morning milk and dairy distribution in Chennai.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen bg-[#F6FAF3] text-[#1A2D23]">{children}</body>
    </html>
  );
}
