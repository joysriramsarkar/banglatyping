export default function Loading() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-4"
      role="status"
      aria-live="polite"
    >
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary/20 border-t-primary" aria-hidden="true" />
      <p className="text-sm font-semibold text-muted-foreground">লোড হচ্ছে…</p>
      <span className="sr-only">বিষয়বস্তু লোড হচ্ছে</span>
    </main>
  );
}
