'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { describeNew } from './runner';

/** A moment after arriving, so it never competes with the page loading. */
const AFTER_MS = 4000;

/** Has anything added lately described, once per visit. Shows nothing. */
export default function DescribeNew() {
  const visitor = usePathname().startsWith('/s/');
  useEffect(() => {
    if (visitor) return;
    const t = window.setTimeout(() => void describeNew(), AFTER_MS);
    return () => window.clearTimeout(t);
  }, [visitor]);
  return null;
}
