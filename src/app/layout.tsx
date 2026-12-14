
import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { cn } from '@/lib/utils';
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/hooks/use-auth";
import { WebAnalytics } from "@/components/analytics/WebAnalytics";

// Subset Bengali UI font (Hind Siliguri woff2 in public/fonts).
// next/font emits preload <link>s + font-display:swap automatically; the
// fallback stack keeps layout stable while the subset downloads. This face
// serves UI text — the locked "BT Grapheme" @font-face in globals.css
// (same files, Bengali-only unicode-range) keeps serving grapheme cells.
const bengaliSubset = localFont({
  src: [
    {
      path: '../../public/fonts/hind-siliguri-bengali-400.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../../public/fonts/hind-siliguri-bengali-700.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  display: 'swap',
  preload: true,
  fallback: ['"Noto Sans Bengali"', '"Nirmala UI"', 'Arial', 'sans-serif'],
  variable: '--font-bengali-subset',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://typing.onuron.org';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    // Short enough to survive Google's ~600px SERP title truncation while
    // keeping both the Bengali brand and the high-intent English query.
    default: 'বাংলা টাইপিং মাস্টার — Bangla Typing Test & Practice',
    template: '%s | বাংলা টাইপিং মাস্টার',
  },
  // SERP descriptions are cut around 155–160 chars; lead with the value and CTA.
  description: 'বিনামূল্যে বাংলা টাইপিং শিখুন ও স্পিড টেস্ট দিন। Avro, Bijoy, BanglaWord লেআউটে ৬১ পাঠ, WPM/GPM ফলাফল ও ভেরিফায়েড সার্টিফিকেট।',
  keywords: [
    'বাংলা টাইপিং',
    'বাংলা টাইপিং টেস্ট',
    'bangla typing',
    'bangla typing test',
    'অনলাইন বাংলা টাইপিং',
    'বাংলা টাইপিং স্পিড টেস্ট',
    'bangla typing speed test',
    'bangla typing master',
    'বাংলা টাইপিং শেখার সহজ উপায়',
    'bengali typing test online',
    'bengali typing practice',
    'avro typing test',
    'অভ্র টাইপিং টেস্ট',
    'bijoy typing test',
    'বিজয় টাইপিং টেস্ট',
    'banglaword typing test',
    'বাংলা টাইপিং সার্টিফিকেট',
    'bangla typing certificate',
    'যুক্তাক্ষর টাইপিং',
    'সরকারি চাকরির টাইপিং পরীক্ষা',
    'govt typing exam bangla',
    'bangla keyboard typing practice',
    'touch typing bengali',
    'free bangla typing tutor',
  ],
  authors: [{ name: 'Bangla Typing Master Team', url: siteUrl }],
  creator: 'Bangla Typing Master',
  publisher: 'Bangla Typing Master',
  applicationName: 'বাংলা টাইপিং মাস্টার',
  category: 'Education',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'বাংলা টাইপিং মাস্টার - সেরা অনলাইন বাংলা টাইপিং টেস্ট ও প্র্যাকটিস | Bangla Typing Master',
    description: 'বিনামূল্যে বাংলা টাইপিং শিখুন ও গতি পরীক্ষা করুন। Avro, Bijoy এবং BanglaWord লেআউটে ১৩ স্তরের কোর্স ও ভেরিফায়েড সার্টিফিকেট।',
    url: siteUrl,
    siteName: 'বাংলা টাইপিং মাস্টার (Bangla Typing Master)',
    locale: 'bn_BD',
    alternateLocale: ['en_US', 'bn_IN'],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'বাংলা টাইপিং মাস্টার - Bangla Typing Test & Practice',
    description: 'অনলাইনে সেরা বাংলা টাইপিং টেস্ট, লেসন ও প্র্যাকটিস প্ল্যাটফর্ম। Avro, Bijoy ও BanglaWord সাপোর্ট।',
  },
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

const jsonLdSchemas = [
  // WebApplication — Google-supported SoftwareApplication subtype
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'বাংলা টাইপিং মাস্টার (Bangla Typing Master)',
    url: siteUrl,
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript. Requires HTML5.',
    description: 'অনলাইনে বাংলা টাইপিং শেখা, অনুশীলন ও গতি পরীক্ষা — এক জায়গায়। Avro, Bijoy এবং BanglaWord লেআউটে ইন্টারঅ্যাক্টিভ লেসন ও লাইভ স্পিড টেস্ট।',
    inLanguage: ['bn', 'en'],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'BDT',
    },
  },
  // WebSite (name only — no SearchAction: /learn is a static topic hub
  // with no ?q search handling, so advertising a SearchAction target
  // would be a misleading schema claim).
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'বাংলা টাইপিং মাস্টার - Bangla Typing Test and Practice',
    url: siteUrl,
  },
  // Organization
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Bangla Typing Master',
    url: siteUrl,
    sameAs: [siteUrl],
  },
  // Course
  {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: 'বাংলা টাইপিং পূর্ণাঙ্গ কোর্স (১৩টি স্তর)',
    description: 'হোম রো, টপ রো, বটম রো, কার, হসন্ত, ফলা, যুক্তাক্ষর এবং সরকারি চাকরির পরীক্ষা উপযোগী বাংলা টাইপিং কোর্স। বিনামূল্যে।',
    url: `${siteUrl}/bangla-typing-course`,
    provider: {
      '@type': 'Organization',
      name: 'Bangla Typing Master',
      sameAs: siteUrl,
    },
    inLanguage: 'bn',
    isAccessibleForFree: true,
    courseMode: 'online',
  },
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" suppressHydrationWarning>
      {/* i18n lang policy: root stays lang="bn". Inline English fragments
          (layout names, metric names, code samples) are wrapped with
          lang="en" at their element — see skip link below and the SEO
          landing pages (avro/bijoy/test/speed-test). */}
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdSchemas) }}
        />
      </head>
      <body className={cn("font-body antialiased", bengaliSubset.variable)}>
        {/* Skip to main content — keyboard accessibility */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:rounded-lg focus:font-bold focus:shadow-lg"
        >
          মূল বিষয়বস্তুতে যান <span lang="en">(Skip to main content)</span>
        </a>
        <AuthProvider>
          {children}
        </AuthProvider>
        <Toaster />
        <WebAnalytics />
      </body>
    </html>
  );
}

    
