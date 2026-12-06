import 'server-only';
import { createClient } from 'next-sanity';
import { apiVersion, dataset, projectId } from '@/sanity/lib/api';
import { token } from './token';

/** Server-only, uncached reads (fresh after uploads). Carries the read token so it works with a private dataset. */
export const clientNoCdn = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: false,
  perspective: 'published',
  token,
});
