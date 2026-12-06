import 'server-only';
import { createClient } from 'next-sanity';
import { apiVersion, dataset, projectId } from '@/sanity/lib/api';

/**
 * Server-only client for writes (adding, filing, editing items).
 * Uses SANITY_API_WRITE_TOKEN when set, otherwise the read token (which must then
 * have write access, as pins already rely on).
 */
export const writeClient = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: false,
  perspective: 'published',
  token: process.env.SANITY_API_WRITE_TOKEN || process.env.SANITY_API_READ_TOKEN,
});
