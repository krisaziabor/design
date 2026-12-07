import { writeClient } from '@/sanity/lib/write-client';

/**
 * Delete a document after removing the strong references to it, so Sanity allows it.
 * `paths` gives, per referring document type, the paths to unset there. Any referrer
 * of another type blocks the delete. Returns how many documents were unlinked.
 */
export async function unlinkAndDelete(id: string, paths: Record<string, string[]>) {
  const referrers = await writeClient.fetch<{ _id: string; _type: string }[]>(
    `*[references($id) && !(_id in [$id, $draft])]{ _id, _type }`,
    { id, draft: `drafts.${id}` },
  );
  const blocking = referrers.filter((r) => !paths[r._type]);
  if (blocking.length) {
    const kinds = [...new Set(blocking.map((b) => b._type))].join(', ');
    throw new UnlinkError(`Still referenced by ${blocking.length} other document${blocking.length === 1 ? '' : 's'} (${kinds})`);
  }
  let tx = writeClient.transaction();
  for (const r of referrers) tx = tx.patch(r._id, (p) => p.unset(paths[r._type]));
  tx = tx.delete(id).delete(`drafts.${id}`);
  await tx.commit();
  return referrers.length;
}

export class UnlinkError extends Error {}

/** Sanity ids we accept from the client; existence and _type are checked separately. */
export const DOC_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
