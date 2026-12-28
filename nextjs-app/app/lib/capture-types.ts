import type { Creator } from './creator';

/** What was saved: the whole page, part of it, one picture, one video, or only the page's link. */
export type CaptureKind = 'page' | 'section' | 'picture' | 'video' | 'link';
export const CAPTURE_KINDS: CaptureKind[] = ['page', 'section', 'picture', 'video', 'link'];
export const CAPTURE_LABEL: Record<CaptureKind, string> = { page: 'Page', section: 'Part of a page', picture: 'Picture', video: 'Video', link: 'Link' };

/**
 * Why Claude couldn't file something, in words that follow "Claude couldn’t file it: ".
 * Only the kind is stored; what the API said stays in the server log.
 */
export const FILING_FAILURES = {
  credit: 'the API account is out of credit',
  limit: 'the API account reached its spending limit',
  busy: 'it was busy or couldn’t be reached',
  declined: 'it declined this one',
  other: 'something went wrong',
} as const;
export type FilingFailure = keyof typeof FILING_FAILURES;

/** Something saved with the Chrome extension, waiting in Review. Not in the library until it's added. */
export type Capture = {
  id: string;
  kind: CaptureKind;
  /** The page it came from. */
  url: string;
  host: string;
  title: string;
  description: string | null;
  creator: Creator | null;
  /** /media URL of the picture, the screenshot, the video's cover, or a link's preview image, at its own size. */
  image: string | null;
  width: number | null;
  height: number | null;
  /** /media URL of the video, when it could be copied. */
  video: string | null;
  /** The picture or video itself couldn't be copied, so this is what it looked like on screen. */
  missed: boolean;
  /** Still being copied and filed. */
  working: boolean;
  /** When the copying or filing under way began. */
  workingSince: string | null;
  /** Why Claude couldn't file it, the last time it tried. */
  failed: FilingFailure | null;
  capturedAt: string;
  filing: { section: 'library' | 'resources'; typeId: string | null; resourceGroup: string | null; collectionIds: string[] };
  /** Why Claude filed it this way. */
  reason: string | null;
  note: string;
  /** Something with the same link is already in the library. */
  saved: boolean;
};

/** What can be changed in Review, before it's added. */
export type CaptureEdit = Partial<Pick<Capture, 'title' | 'filing' | 'note'>>;

/** Has a Type (or a Resources group), so it can be added. */
export const isFiled = (c: Capture) => Boolean(c.filing.section === 'library' ? c.filing.typeId : c.filing.resourceGroup);

/** Claude couldn't file it and it hasn't been filed by hand since, so it can be tried again. */
export const isFailed = (c: Capture) => !c.working && c.failed !== null && !isFiled(c);

/** "Claude couldn’t file it: the API account is out of credit" */
export const whyFailed = (failed: FilingFailure) => `Claude couldn’t file it: ${FILING_FAILURES[failed]}`;

export type CaptureCount = { count: number; latest: string | null };

/** "1 item from Chrome to review", "2 items from Chrome and 1 access request to review" */
export const reviewCount = (n: number, asks = 0) =>
  `${[n && `${n} ${n === 1 ? 'item' : 'items'} from Chrome`, asks && `${asks} access ${asks === 1 ? 'request' : 'requests'}`].filter(Boolean).join(' and ')} to review`;
