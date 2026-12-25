'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from '@/app/components/shell/toast';
import { reviewCount } from '@/app/lib/capture-types';
import { refreshReviewCount } from './store';

const SEEN_KEY = 'library:review-told';
/** Coming back to the tab asks again, but not more often than this. */
const ASK_EVERY_MS = 20_000;

/**
 * Says so when the Chrome extension has left something to review: once per visit, and
 * again when more comes in. The count stays in the sidebar and the Library's top bar.
 */
export default function ReviewNotice() {
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    let asked = 0;
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - asked < ASK_EVERY_MS) return;
      asked = Date.now();
      const { count, latest } = await refreshReviewCount();
      if (!count || !latest) return;
      const path = pathRef.current;
      let told: string | null = null;
      try {
        told = sessionStorage.getItem(SEEN_KEY);
        sessionStorage.setItem(SEEN_KEY, latest);
      } catch {}
      if ((told && told >= latest) || path.startsWith('/review') || path.startsWith('/signin')) return;
      toast(reviewCount(count), { duration: 10_000, action: { label: 'Review', onClick: () => router.push('/review') } });
    };
    // The extension had things waiting for you to sign in, and has just sent them.
    const captured = () => {
      asked = 0;
      check();
    };
    check();
    document.addEventListener('library:captured', captured);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      document.removeEventListener('library:captured', captured);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [router]);

  return null;
}
