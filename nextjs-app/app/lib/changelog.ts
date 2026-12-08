/**
 * What changed on the site, newest first. Written by hand (by whoever ships the change)
 * in the same commit as the change, so the log reads as notes rather than commit
 * messages. Shown on /changelog.
 */

export type ChangelogEntry = {
  /** YYYY-MM-DD, the day it went out. */
  date: string;
  title: string;
  changes: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-08',
    title: 'Search filters, copyable ideas',
    changes: [
      'Search takes filters: project:GS, collection:, type:motion, kind:video, by:@handle and site:mobbin.com, alone or together with plain words. Start typing one and a list of what it can take opens, with counts; ↑ ↓ and ↵ or Tab to pick. Names with spaces go in quotes, like project:"Bus Stops".',
      'Each idea has a copy button that copies it as Markdown, with the full link to the page it was left on, the item that page showed (title, Type, Collections, source) and its id. Copy all copies every open idea.',
      'Leave an idea is gone from the sidebar. Press i anywhere, or + New idea on Ideas.',
      'Pin to top is in the ··· menu on the item preview and the item page, so pinning works on a phone too.',
      'The item preview loads an image sized to how big it’s drawn, up to the full original, instead of a fixed 2000px copy that looked soft on large retina screens.',
      'The old Search and Projects pages from the previous site are gone.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Better on a phone',
    changes: [
      'Research briefs and folders are in the sidebar on a phone, with New brief at the top. Before, there was no way to open an old brief on a small screen.',
      'Tapping a search box or text field on an iPhone no longer zooms the page in.',
      'Buttons that only appeared on hover now show on touch screens: Edit on Creator, Delete on notes, More and Remove on Research searches, and Rename and Delete on brief folders. Tile Pin buttons stay off on touch, so tapping a corner never pins by accident.',
      'Sidebar rows are a little taller and the Ideas tick boxes are easier to hit with a finger.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Sharper tiles',
    changes: [
      'Tiles load an image sized to how big they’re shown, so 1, 2 and 3 columns are sharp instead of blown up from a small thumbnail.',
      'New X posts save the original-size image, new YouTube links save the 1280px cover, and uploaded videos keep a larger cover frame.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Who made it',
    changes: [
      'Saved items now have a Creator: the account behind an X post (or the post it quotes, when that’s where the video is), the YouTube or Vimeo channel, the TikTok account, or the author a web page names.',
      'Creators show on the item page, link to their profile, and can be added or corrected there. Searching the Library matches creator names and handles too.',
    ],
  },
  {
    date: '2026-12-07',
    title: 'Research looks on Are.na too',
    changes: [
      'Mobbin is now Research, at /research (old links still work).',
      'Claude can search Are.na as well as Mobbin, and decides which one fits each part of a brief: Are.na for art, editorial and visual references, Mobbin for product screens. Use the Mobbin and Are.na toggles under the brief to limit it to one.',
      'Are.na searches run straight away. Mobbin searches run once an hour in the cloud, so your computer no longer has to be on.',
      'Under each set of results you can mark them Useful, Mixed or Not useful, and add a note. Claude reads recent feedback when it plans new searches.',
      'Fixed Are.na searches failing on some images, and errors running over the search they belong to. Waiting text is readable in dark mode again.',
    ],
  },
  {
    date: '2026-12-07',
    title: 'Bigger tiles and dark mode',
    changes: [
      'Press 1, 2 or 3 in the Library for that many columns, to see things bigger without opening them. The same number again (or 0) fits the window as before.',
      'Dark mode: Shift+D anywhere, or Dark / Light at the bottom of the sidebar. Until you pick, it follows your computer’s setting.',
    ],
  },
  {
    date: '2026-12-07',
    title: 'Ideas and a changelog',
    changes: [
      'Press i on any page (or use the sidebar) to leave an idea for later. It keeps the page it was written on and is listed under Ideas, where you can tick it off.',
      'This changelog.',
    ],
  },
  {
    date: '2026-12-07',
    title: 'Deleting, filing and Claude’s notes',
    changes: [
      'Delete an element from the ⋯ menu in its view. Uploaded files are kept in Sanity.',
      'Create, edit and delete Types and Collections (themes and projects) on the Dictionary page.',
      'Give any file a source link while editing; the page’s details are fetched and its title offered.',
      'Claude’s reasoning when filing something new, and its notes on Mobbin screens, are saved and shown as “From Claude”.',
      'Dialogs are the site’s own now, not the browser’s.',
    ],
  },
  {
    date: '2026-12-06',
    title: 'Element view and Mobbin research',
    changes: [
      'Items open in a large overlay; Enter opens the full page. Filing is read-only until you press Edit or e.',
      'Video plays with the site’s own controls: play, restart, mute and time.',
      'Mobbin research: describe what you’re designing and Claude plans searches that your Mac runs, filling the thread with screens you can save to the library.',
      'The portfolio’s favicon. DialKit and Agentation only run locally.',
    ],
  },
  {
    date: '2026-12-06',
    title: 'Adding, Types and Resources',
    changes: [
      'Add links and files with Add; Claude suggests a Type, Collections and a title.',
      'Every item has one Type and any number of Collections. The Dictionary defines them.',
      'A Resources page for things you read or use rather than look at.',
    ],
  },
  {
    date: '2026-12-06',
    title: 'A private library, redesigned',
    changes: [
      'Sign in with a password and an authenticator code; nothing is public, and images come through the site rather than from Sanity directly.',
      'A masonry grid that keeps each item’s proportions, filters along the top, a hidden sidebar and ⌘K.',
      'Lector for content and Die Grotesk for the interface, on off-white.',
    ],
  },
];
