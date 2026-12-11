import type { Metadata } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  title: 'মূল্য ও প্ল্যান — বাংলা টাইপিং মাস্টার',
  description:
    'বাংলা টাইপিং মাস্টারের ফ্রি, প্রো ও ইনস্টিটিউশন প্ল্যান দেখুন। মূল কোর্স ও অনুশীলন সবসময় বিনামূল্যে।',
  alternates: { canonical: `${siteUrl}/pricing` },
  openGraph: {
    title: 'মূল্য ও প্ল্যান — বাংলা টাইপিং মাস্টার',
    description: 'ফ্রি থেকে ইনস্টিটিউশন — আপনার জন্য উপযোগী প্ল্যান বেছে নিন।',
    url: `${siteUrl}/pricing`,
    type: 'website',
    locale: 'bn_BD',
    siteName: 'বাংলা টাইপিং মাস্টার',
  },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
