import type { Metadata } from "next";
import LayoutsPage from "../dashboard/layouts/page";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://typing.onuron.org";

export const metadata: Metadata = {
  title: "কীবোর্ড লেআউটসমূহ — বাংলা টাইপিং মাস্টার",
  description: "বাংলাওয়ার্ড, ক্ষিপ্র জিরো-শিফট, প্রভাত, বিজয়, অভ্র ও ইউনিজয় কীবোর্ড লেআউট গাইড ও প্রিভিউ।",
  alternates: { canonical: `${siteUrl}/layouts` },
  openGraph: {
    title: "কীবোর্ড লেআউটসমূহ — বাংলা টাইপিং মাস্টার",
    description: "ছয়টি জনপ্রিয় বাংলা কীবোর্ড লেআউটের তুলনা ও প্রিভিউ।",
    url: `${siteUrl}/layouts`,
    type: "website",
    locale: "bn_BD",
    siteName: "বাংলা টাইপিং মাস্টার",
  },
};

export default function PublicLayoutsPage() {
  return <LayoutsPage />;
}
