import 'server-only';
import { writeClient } from '@/sanity/lib/write-client';

export type TaxonomyType = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  unit: string | null;
  verb: string | null;
  referenceFor: string | null;
  examples: string[];
};

export type TaxonomyCollection = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  kind: 'theme' | 'project';
};

/** Types and Collections, uncached, for filing new items and validating edits. */
export async function getTaxonomy(): Promise<{ types: TaxonomyType[]; collections: TaxonomyCollection[] }> {
  const raw = await writeClient.fetch(`{
    "types": *[_type == "libraryType"] | order(order asc) {
      "id": _id, name, "slug": slug.current, summary, unit, verb, referenceFor, "examples": coalesce(examples, [])
    },
    "collections": *[_type == "collection"] | order(name asc) {
      "id": _id, name, "slug": slug.current, description, "kind": coalesce(kind, "theme")
    }
  }`);
  return raw;
}
