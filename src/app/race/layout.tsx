import type { Metadata } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  title: 'স্পিড রেস — বাংলা টাইপিং মাস্টার',
  description: 'বন্ধু বা অন্য টাইপিস্টের সাথে লাইভ বাংলা টাইপিং রেসে প্রতিদ্বন্দ্বিতা করুন।',
  alternates: { canonical: `${siteUrl}/race` },
  robots: { index: false, follow: true },
};

export default function RaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
