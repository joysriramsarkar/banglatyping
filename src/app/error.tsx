"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled application error:", error);
  }, [error]);

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-5 px-4 text-center"
    >
      <span className="text-5xl" aria-hidden="true">⌨️</span>
      <h1 className="text-2xl font-extrabold sm:text-3xl">কিছু একটা ভুল হয়েছে</h1>
      <p className="text-sm text-muted-foreground">
        পেইজটি লোড করতে সমস্যা হয়েছে। আপনি আবার চেষ্টা করতে পারেন অথবা হোমপেইজে ফিরে যেতে পারেন।
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>আবার চেষ্টা করুন</Button>
        <Button variant="outline" asChild>
          <Link href="/">হোমপেইজে যান</Link>
        </Button>
      </div>
    </main>
  );
}
