import type { Metadata } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  title: 'অনুশীলন হাব — বাংলা টাইপিং মাস্টার',
  description:
    'ডিক্টেশন, শব্দ, বাক্য, যুক্তাক্ষর এবং ভুল-ভিত্তিক কাস্টম ড্রিল — ধাপে ধাপে বাংলা টাইপিং অনুশীলনের সব টুল এক জায়গায়।',
  alternates: { canonical: `${siteUrl}/practice-hub` },
  openGraph: {
    title: 'অনুশীলন হাব — বাংলা টাইপিং মাস্টার',
    description: 'বাংলা টাইপিং অনুশীলনের সমস্ত টুল ও ড্রিল এক জায়গায়।',
    url: `${siteUrl}/practice-hub`,
    type: 'website',
    locale: 'bn_BD',
    siteName: 'বাংলা টাইপিং মাস্টার',
  },
};

export default function PracticeHubLayout({ children }: { children: React.ReactNode }) {
  return children;
}
