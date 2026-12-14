/**
 * Cloudflare Web Analytics beacon (privacy-friendly, no cookies).
 *
 * Inert until NEXT_PUBLIC_CF_BEACON_TOKEN is set at build time
 * (see docs/DEPLOYMENT_ENV.md). The token comes from Cloudflare dashboard
 * → Web Analytics for the onuron.org zone. It reveals visit sources:
 * referrers, countries, top paths — the "where do visitors come from?"
 * data this site previously had no way to see.
 */
export function WebAnalytics() {
  const token = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN?.trim();
  if (!token) return null;

  return (
    <script
      defer
      src="https://static.cloudflareinsights.com/beacon.min.js"
      data-cf-beacon={JSON.stringify({ token })}
    />
  );
}
