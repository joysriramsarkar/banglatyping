"use client";

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import PracticeHub from '@/components/game/PracticeHub';

export default function PracticeHubClientPage() {
  const router = useRouter();

  const handleBack = () => {
    // Direct landings have no in-app history to return to.
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/dashboard');
    }
  };

  return (
    <Suspense fallback={<div className="text-center py-12 text-muted-foreground">অনুশীলন হাব লোড হচ্ছে...</div>}>
      <PracticeHub onBackToHub={handleBack} />
    </Suspense>
  );
}
