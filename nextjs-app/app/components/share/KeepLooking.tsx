'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const EVERY_MS = 30_000;

/** While a request waits, looks again now and then, and on coming back to the tab. */
export default function KeepLooking() {
  const router = useRouter();
  useEffect(() => {
    const look = () => document.visibilityState === 'visible' && router.refresh();
    const t = window.setInterval(look, EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', look);
    };
  }, [router]);
  return null;
}
