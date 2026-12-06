import { uuid } from '@sanity/uuid';

/** Sanity reference array with unique keys. */
export function refArray(ids: string[]) {
  return ids.map((id) => ({ _type: 'reference', _ref: id, _key: uuid().replace(/-/g, '').slice(0, 12) }));
}
