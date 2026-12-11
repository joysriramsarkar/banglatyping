import type { Metadata } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  title: 'টাইপিং গেম ও আর্কেড — বাংলা টাইপিং মাস্টার',
  description:
    'ফলিং ওয়ার্ডস, স্পেস ডিফেন্ডার, স্পিড রেসারসহ বাংলা টাইপিং আর্কেড গেম খেলে খেলে গতি ও নির্ভুলতা বাড়ান।',
  alternates: { canonical: `${siteUrl}/game` },
  openGraph: {
    title: 'টাইপিং গেম ও আর্কেড — বাংলা টাইপিং মাস্টার',
    description: 'খেলার মাধ্যমে বাংলা টাইপিংয়ের গতি ও নির্ভুলতা অনুশীলন করুন।',
    url: `${siteUrl}/game`,
    type: 'website',
    locale: 'bn_BD',
    siteName: 'বাংলা টাইপিং মাস্টার',
  },
};

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return children;
}
