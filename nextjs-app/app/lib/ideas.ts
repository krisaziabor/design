import 'server-only';
import { writeClient } from '@/sanity/lib/write-client';

export type IdeaKind = 'feature' | 'fix' | 'polish';
export type Idea = {
  id: string;
  text: string;
  kind: IdeaKind;
  page: string | null;
  status: 'open' | 'done';
  createdAt: string;
  doneAt: string | null;
};

export const IDEA_KINDS: IdeaKind[] = ['feature', 'fix', 'polish'];

/** Every idea, open ones first, newest first. Uncached: it's a short list you act on. */
export async function getIdeas(): Promise<Idea[]> {
  const rows = await writeClient.fetch<Idea[]>(
    `*[_type == "idea" && !(_id in path("drafts.**"))] | order(createdAt desc) {
      "id": _id, text, "kind": coalesce(kind, "feature"), page, "status": coalesce(status, "open"), createdAt, doneAt
    }`,
  );
  return [...rows.filter((r) => r.status === 'open'), ...rows.filter((r) => r.status !== 'open')];
}
