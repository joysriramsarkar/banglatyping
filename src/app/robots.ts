import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://typing.onuron.org';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/_next/',
          // Login/signup/profile already carry `robots: noindex` in their
          // layouts. Letting Google crawl them makes the noindex visible and
          // keeps them out of the noisy "Blocked by robots.txt" bucket.
          // /verify/[id] is a public certificate-verification surface and
          // must stay crawlable so employers can validate a certificate.
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
