'use client';

import { usePathname } from 'next/navigation';
import { Agentation } from 'agentation';

/**
 * Agentation feedback toolbar, on in every environment while the library is being tuned.
 * Annotations copy to the clipboard for pasting into Claude; nothing is sent anywhere.
 * Hidden on the sign-in page.
 */
export default function AgentationDev() {
  const pathname = usePathname();
  if (pathname?.startsWith('/signin')) return null;
  return <Agentation />;
}
