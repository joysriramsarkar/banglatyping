import type { Metadata } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  title: 'আমাদের সম্পর্কে — বাংলা টাইপিং মাস্টার',
  description:
    'বাংলা টাইপিং মাস্টার একটি উন্মুক্ত উদ্যোগ — বাংলা টাইপিং শেখা, অনুশীলন ও যাচাইযোগ্য সার্টিফিকেটের মাধ্যমে দক্ষতা গড়ে তুলতে।',
  alternates: { canonical: `${siteUrl}/about` },
  openGraph: {
    title: 'আমাদের সম্পর্কে — বাংলা টাইপিং মাস্টার',
    description: 'বাংলা টাইপিং শেখার জন্য উন্মুক্ত, বিনামূল্যে প্ল্যাটফর্ম।',
    url: `${siteUrl}/about`,
    type: 'website',
    locale: 'bn_BD',
    siteName: 'বাংলা টাইপিং মাস্টার',
  },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
