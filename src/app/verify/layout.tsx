import type { Metadata } from 'next';

// Certificate IDs are unique and user-specific; the page must be reachable
// by direct link but should not be crawled as a public indexable page.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
