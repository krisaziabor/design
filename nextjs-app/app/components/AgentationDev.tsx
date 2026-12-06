'use client';

import { usePathname } from 'next/navigation';
import { Agentation } from 'agentation';

/**
 * Agentation feedback toolbar, on localhost only (never in the deployed app).
 * Annotations copy to the clipboard for pasting into Claude; nothing is sent anywhere.
 * Hidden on the sign-in page.
 */
export default function AgentationDev() {
  const pathname = usePathname();
  if (process.env.NODE_ENV !== 'development' || pathname?.startsWith('/signin')) return null;
  return <Agentation />;
}
