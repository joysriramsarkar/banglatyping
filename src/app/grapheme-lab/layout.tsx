import type { Metadata } from 'next';

// Internal visual-regression tool — useful for maintainers, noise for crawlers.
export const metadata: Metadata = {
  title: 'গ্রাফিম ল্যাব — বাংলা টাইপিং মাস্টার',
  robots: { index: false, follow: false },
};

export default function GraphemeLabLayout({ children }: { children: React.ReactNode }) {
  return children;
}
