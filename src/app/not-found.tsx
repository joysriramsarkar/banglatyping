import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-5 px-4 text-center"
    >
      <p className="text-6xl font-extrabold text-primary" aria-hidden="true">৪০৪</p>
      <h1 className="text-2xl font-extrabold sm:text-3xl">এই পেইজটি পাওয়া যায়নি</h1>
      <p className="text-sm text-muted-foreground">
        হয়তো ঠিকানা ভুল হয়েছে বা পেইজটি সরানো হয়েছে। নিচের লিংকগুলো দিয়ে শুরু করতে পারেন।
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">হোমপেইজে যান</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/learn">টাইপিং শিখুন</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/bangla-typing-test">টাইপিং টেস্ট দিন</Link>
        </Button>
      </div>
    </main>
  );
}
