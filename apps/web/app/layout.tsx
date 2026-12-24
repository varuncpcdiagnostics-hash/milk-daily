import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nila Dairy — Pure Farm-Fresh Morning Milk & Dairy Delivery',
  description: 'Multilingual daily subscription-commerce platform for lab-tested morning milk and dairy distribution in Chennai.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F6FAF3] text-[#1A2D23]">{children}</body>
    </html>
  );
}
