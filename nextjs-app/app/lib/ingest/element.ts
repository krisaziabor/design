import 'server-only';
import type { Creator } from '@/app/lib/creator';
import type { AssetField } from './media';
import { refArray } from './refs';

/** The Sanity document for a new library item, however it arrived (the Add tray, the review queue). */
export function newElement(e: {
  id: string;
  title: string;
  fileType: string;
  url?: string | null;
  description?: string | null;
  claudeNote?: string | null;
  creator?: Creator | null;
  image?: AssetField | null;
  file?: AssetField | null;
  thumbnail?: AssetField | null;
  reducedTo?: number | null;
  section: 'library' | 'resources';
  typeId?: string | null;
  resourceGroup?: string | null;
  collectionIds: string[];
  /** Your own words, saved as the item's first note. */
  note?: string | null;
  addedAt?: string;
}) {
  const now = e.addedAt ?? new Date().toISOString();
  return {
    _id: e.id,
    _type: 'elements',
    fileName: e.title,
    fileType: e.fileType,
    eagleId: `web-${e.id}`,
    ...(e.url ? { url: e.url } : {}),
    ...(e.description ? { caption: e.description } : {}),
    ...(e.claudeNote ? { claudeNote: e.claudeNote } : {}),
    ...(e.creator ? { creator: { _type: 'creator', ...e.creator } } : {}),
    ...(e.image ? { image: e.image } : {}),
    ...(e.file ? { file: e.file } : {}),
    ...(e.reducedTo ? { reducedTo: e.reducedTo } : {}),
    ...(e.thumbnail ? { thumbnail: e.thumbnail } : {}),
    ...(e.note
      ? {
          comments: [
            {
              _type: 'comment',
              _key: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
              text: e.note,
              dateAdded: now,
              parentElement: { _type: 'reference', _ref: e.id },
            },
          ],
        }
      : {}),
    fileUploaded: true,
    section: e.section,
    ...(e.section === 'library' && e.typeId ? { libraryType: { _type: 'reference', _ref: e.typeId } } : {}),
    ...(e.section === 'resources' && e.resourceGroup ? { resourceGroup: e.resourceGroup } : {}),
    collections: refArray(e.collectionIds),
    dateAdded: now,
    dateUpdated: now,
  };
}
