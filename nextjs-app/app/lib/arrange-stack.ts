'use client';

import { toast } from '@/app/components/shell/toast';

/** Save a stack's order (every id, cover first). Resolves false, with a message shown, if it didn't save. */
export async function saveStackOrder(ids: string[]): Promise<boolean> {
  try {
    const res = await fetch('/api/stack-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    if (res.ok) return true;
    const j = await res.json().catch(() => ({}));
    toast.error(j.error ?? 'Couldn’t save the order');
  } catch {
    toast.error('Couldn’t save the order');
  }
  return false;
}
