export type ItemKind = 'image' | 'video' | 'link' | 'pdf' | 'gif' | 'other';

export type LibraryItem = {
  id: string;
  kind: ItemKind;
  fileType: string;
  title: string;
  url: string | null;
  /** Grid image (a /media URL). Resized when `resizable`, otherwise the original file. */
  thumb: string | null;
  resizable: boolean;
  /** Playable video file, loaded only on hover. */
  video: string | null;
  /** width / height when known. */
  aspect: number | null;
  categoryId: string | null;
  subIds: string[];
  projectIds: string[];
  dateAdded: string | null;
};

export type LibraryCategory = { id: string; name: string; description: string | null; count: number };
export type LibrarySubcategory = { id: string; name: string; parentId: string | null; count: number };
export type LibraryProject = { id: string; name: string; count: number };

export type LibraryData = {
  items: LibraryItem[];
  categories: LibraryCategory[];
  subcategories: LibrarySubcategory[];
  projects: LibraryProject[];
};

export const KIND_LABELS: Record<ItemKind, string> = {
  image: 'Images',
  video: 'Video',
  link: 'Links',
  pdf: 'PDFs',
  gif: 'GIFs',
  other: 'Other',
};
