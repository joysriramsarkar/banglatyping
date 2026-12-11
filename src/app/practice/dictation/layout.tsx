import type { Metadata } from 'next';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  title: 'বাংলা ডিক্টেশন প্র্যাকটিস — বাংলা টাইপিং মাস্টার',
  description: 'শোনা বা দেখা অনুচ্ছেদ নির্ভুলভাবে টাইপ করে বাংলা টাইপিংয়ের গতি ও নির্ভুলতা বাড়ান।',
  alternates: { canonical: `${siteUrl}/practice/dictation` },
  openGraph: {
    title: 'বাংলা ডিক্টেশন প্র্যাকটিস — বাংলা টাইপিং মাস্টার',
    description: 'ডিক্টেশন অনুশীলনের মাধ্যমে নির্ভুলতা ও রিদম গড়ে তুলুন।',
    url: `${siteUrl}/practice/dictation`,
    type: 'website',
    locale: 'bn_BD',
    siteName: 'বাংলা টাইপিং মাস্টার',
  },
};

export default function DictationLayout({ children }: { children: React.ReactNode }) {
  return children;
}
