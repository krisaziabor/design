import { dataset, projectId } from '@/sanity/lib/api';

/** Rewrite any Sanity CDN asset URLs inside a JSON-able value to the gated /media proxy. */
export function rewriteAssetUrls<T>(value: T): T {
  const prefix = `https://cdn.sanity.io/`;
  const json = JSON.stringify(value);
  if (json === undefined || !json.includes(prefix)) return value;
  const rewritten = json
    .split(`${prefix}images/${projectId}/${dataset}/`).join('/media/images/')
    .split(`${prefix}files/${projectId}/${dataset}/`).join('/media/files/');
  return JSON.parse(rewritten) as T;
}
