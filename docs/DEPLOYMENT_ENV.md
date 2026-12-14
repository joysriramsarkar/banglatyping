# Deployment environment — typing.onuron.org

## কেন সাইটটি ক্র্যাশ করেছিল

`typing.onuron.org` Cloudflare Worker (OpenNext) থেকে serve হয়। Supabase-এর
`NEXT_PUBLIC_*` ভ্যালু **build-time-এ ক্লায়েন্ট বান্ডলে লেখা হয়**। Worker-এ
runtime variable/secret যোগ করলে পুরনো বান্ডল ঠিক হয় না—ফলে ব্রাউজারে
`Supabase credentials are not configured` এররটি uncaught হয়ে পুরো অ্যাপ
`Application error: a client-side exception ...` দেখাচ্ছিল।

এখন `src/lib/db.ts` credentials না থাকলে throw না করে একটি নিরাপদ placeholder
ক্লায়েন্ট দেয়। ফলে public পেইজগুলো সবসময় render হয় (auth/data ফিচার বন্ধ থাকে)।

## Cloudflare Worker deploy

Build-এর **আগে** `.env.production`-এ থাকতে হবে:

```env
NEXT_PUBLIC_SITE_URL=https://typing.onuron.org
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_KEY=<service role key>   # শুধু server-side, secret
```

তারপর:

```bash
npm run build:worker
npm run deploy
```

Dashboard-এ Variable/Secret হিসেবে যোগ করা values গুলো **`wrangler.jsonc` vars-এ**
রাখতে হবে (secret file-এ লিখবেন না):

```jsonc
"vars": {
  "NEXT_PUBLIC_SITE_URL": "https://typing.onuron.org",
  "NEXT_PUBLIC_SUPABASE_URL": "https://<project>.supabase.co"
}
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` dashboard-এ **Secret** হিসেবে রাখুন
(`wrangler secret put NEXT_PUBLIC_SUPABASE_ANON_KEY`)। তবুও build-time env না
দিলে ক্লায়েন্ট বান্ডলে key যাবে না—দুটোই দরকার।

## Traffic source analytics (Cloudflare Web Analytics)

ভিজিটর কোথা থেকে আসছে (referrer, দেশ, কোন পেইজ) জানতে Cloudflare Web
Analytics beacon ব্যবহার হয়। **Zone-level automatic injection ইতিমধ্যে চালু
আছে** (যাচাইকৃত: proxied HTML-এ edge `beacon.min.js` inject করে) — Dashboard →
Web Analytics-এ referrer/host/path breakdown সরাসরি দেখা যায়।

Manual beacon (`src/components/analytics/WebAnalytics.tsx`, root layout-এ
mounted) শুধু তখনই emit হয় যখন build-time env সেট থাকে; automatic injection
চালু থাকলে manual token **দেবেন না** (double-count হবে)। Manual পথ দরকার হলে:

1. Cloudflare Dashboard → `onuron.org` zone → **Web Analytics** → automatic বন্ধ
   করে manual site যোগ করুন, token কপি করুন।
2. `.env.production`-এ যোগ করুন (build-এর **আগে** — NEXT_PUBLIC_* build-time):

   ```env
   NEXT_PUBLIC_CF_BEACON_TOKEN=<token>
   ```

3. `npm run deploy`

Deploy-এর পর যাচাই:

```bash
curl -sI https://typing.onuron.org | grep -i x-opennext
curl -s https://typing.onuron.org/api/lessons | head -c 200
```

## Vercel preview

`banglatyping-git-main-...vercel.app` বর্তমানে **Vercel Deployment Protection
(SSO)**-এর পেছনে আছে, তাই anonymous visitor-এ `/login`-এ redirect হয়। Public
preview চাইলে Vercel Dashboard → Project → Settings → Deployment Protection →
**Vercel Authentication → Disabled** করুন (অথবা preview-এর জন্য allowed domains
সেট করুন)। মূল ডোমেইন Cloudflare-এ থাকায় এটি মূল সাইটকে প্রভাবিত করে না।

Vercel-এ Node Version আপgrade বন্ধ করতে `package.json`-এ `engines.node` কে
`22.x`-এ আটকানো হয়েছে (Project Settings-এর `22.x`-এর সাথে মিলবে)।
