import type { CollectionLayout, Intro } from './collection-page';
import type { Creator } from './creator';

export type ItemKind = 'image' | 'video' | 'link' | 'pdf' | 'gif' | 'other';

export type LibraryItem = {
  id: string;
  kind: ItemKind;
  fileType: string;
  title: string;
  url: string | null;
  /** More links beside the source: a case study, the designer's site. */
  links: string[];
  /** Grid image (a /media URL). Resized when `resizable`, otherwise the original file. */
  thumb: string | null;
  resizable: boolean;
  /** Original image (a /media URL, no params) when the item has a Sanity image; add ?w= for sized copies. */
  image: string | null;
  /** Original uploaded file (a /media URL): video, PDF, GIF, SVG, or a still with no image asset. */
  file: string | null;
  caption: string | null;
  /** What Claude wrote when it was added: its filing reasoning, or why a Mobbin screen fits. */
  claudeNote: string | null;
  /** How it looks, in Claude's words, for searching. Null until it's been described. */
  look: string | null;
  /** Who made it: the account behind an X video, a YouTube channel, an article's author. */
  creator: Creator | null;
  /** Playable video file, loaded only on hover. */
  video: string | null;
  /** The saved video is a smaller copy than its source has: its short side in pixels (720 for 720p). */
  reducedTo: number | null;
  /** Chosen for the public sign-in page. */
  onSignIn: boolean;
  /** width / height when known. */
  aspect: number | null;
  /** Library Type (one per item); null for Resources items or anything unfiled. */
  typeId: string | null;
  collectionIds: string[];
  /** The image's main colors (Sanity's palette), as hex. */
  colors: string[];
  /** Colors picked in this item's notes. */
  picked: string[];
  /** How many notes it has, so the panel can hold their place while they load. */
  noteCount: number;
  /** The words of its notes, for search. */
  noteText: string[];
  /** Resources page group, for items in the Resources section. */
  resourceGroup: string | null;
  dateAdded: string | null;
  /** Place in its source's stack, once you've arranged it (0 is the cover). Unset: the order it was saved. */
  stackOrder: number | null;
};

/** A Type with its definition: drives filters, hover cards and the Dictionary. */
export type LibraryTypeDef = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  unit: string | null;
  verb: string | null;
  referenceFor: string | null;
  examples: string[];
  count: number;
};

export type LibraryCollection = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  kind: 'theme' | 'project';
  /** Everything in it, resources included. */
  count: number;
  /** What it says at the top, to the owner and to anyone it's shared with. */
  intro: Intro;
  /** It has a link that works. */
  shared: boolean;
};

/** What the home page needs to find a resource and link to it. */
export type ResourceHit = Pick<LibraryItem, 'id' | 'title' | 'url' | 'caption' | 'look' | 'noteText' | 'resourceGroup' | 'fileType'>;

export type LibraryData = {
  items: LibraryItem[];
  types: LibraryTypeDef[];
  collections: LibraryCollection[];
  /** How every collection page places designs and resources. */
  collectionLayout: CollectionLayout;
};

export const RESOURCE_GROUPS = ['Galleries', 'Tools', 'Reading', 'Learning', 'References', 'Docs'] as const;

export const KIND_LABELS: Record<ItemKind, string> = {
  image: 'Images',
  video: 'Video',
  link: 'Links',
  pdf: 'PDFs',
  gif: 'GIFs',
  other: 'Other',
};
