import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'বাংলা টাইপিং মাস্টার - Bangla Typing Master & Speed Test',
    short_name: 'বাংলা টাইপিং',
    description: 'অনলাইনে সেরা বাংলা টাইপিং টেস্ট ও প্র্যাকটিস প্ল্যাটফর্ম। Avro, Bijoy ও BanglaWord লেআউট সাপোর্ট।',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#059669',
    lang: 'bn',
    dir: 'ltr',
    categories: ['education', 'productivity'],
    // Only reference assets that actually ship. Missing PNG/screenshot files
    // used to produce 404s during PWA install. Both SVGs exist in the repo
    // (`src/app/icon.svg` → /icon.svg and `public/logo.svg` → /logo.svg).
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/logo.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
