import type { Creator } from './creator';

/** What was pointed at: the whole page, part of it, one picture, or one video. */
export type CaptureKind = 'page' | 'section' | 'picture' | 'video';
export const CAPTURE_KINDS: CaptureKind[] = ['page', 'section', 'picture', 'video'];
export const CAPTURE_LABEL: Record<CaptureKind, string> = { page: 'Page', section: 'Part of a page', picture: 'Picture', video: 'Video' };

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
  /** /media URL of the picture, the screenshot, or the video's cover, at its own size. */
  image: string | null;
  width: number | null;
  height: number | null;
  /** /media URL of the video, when it could be copied. */
  video: string | null;
  /** The picture or video itself couldn't be copied, so this is what it looked like on screen. */
  missed: boolean;
  /** Still being copied and filed. */
  working: boolean;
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

export type CaptureCount = { count: number; latest: string | null };

/** "1 item from Chrome to review" */
export const reviewCount = (n: number) => `${n} ${n === 1 ? 'item' : 'items'} from Chrome to review`;
