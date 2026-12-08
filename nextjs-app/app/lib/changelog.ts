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
