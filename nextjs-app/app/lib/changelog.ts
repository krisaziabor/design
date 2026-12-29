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
    date: '2026-12-29',
    title: 'Resources can be filed, and links have a picture',
    changes: [
      'Every row on the Resources page ends with the projects and themes it’s in. Click them, or File… on a row that’s in none, to change them or its group.',
      'A project or theme has Add resources… next to its resources: a list of every resource, to find and tick. It’s in the ⌘K menu too.',
      'A link pasted into a message shows nine designs from the sign-in page, with “Kris’s design library”. It never says what’s behind the link.',
      'Every browser tab is called Kris’s design library, with a plain off-black square as its icon for now.',
    ],
  },
  {
    date: '2026-12-29',
    title: 'Collections can be shared',
    changes: [
      'Share, at the top of any collection or project, makes one link to it. It works for anyone who has it, on any device, until it’s turned off, and always shows the collection as it is now. A shared collection has a green dot in the sidebar and wherever things are filed.',
      'A visitor arrives at the sign-in page’s own wall with a welcome, then opens a signed letter with the collection and its filters below it. The description and how things are filed stay private.',
      'The notes on each design are part of a shared collection. Visitors can play a note’s clip on a loop, point at a note to see the area it marks, and copy its colors. While an item is in a shared collection, its Notes heading says so.',
      'Arrange, beside Share, sets the order a collection is seen in. Drag designs and resources into place, or press the arrow on one to put it first. Visitors see the same order. Anything added later goes at the end, and Newest first goes back to the usual order.',
      'Collections show their resources as well as their designs, listed underneath.',
      'A collection can open with an introduction, written right on its page. Select a few words and press Link to a design (or ⌘K) to make a footnote: the words and the design get the same number. Pointing at the words shows the picture, pointing at the design marks the words, and clicking either opens it over the page.',
      'See the page, in the share window, shows a collection as a visitor will see it. The welcome and the letter are written there, in place, and save by themselves.',
      'Ask Claude can pick a collection’s resources too.',
    ],
  },
  {
    date: '2026-12-28',
    title: 'Search sees the pictures',
    changes: [
      'Claude can describe how every item looks, so searching “frosted glass” or “pale green” finds things saved as “Image” or a file name. Review shows how many are left and what describing them costs; new items are described as they’re added.',
      'Videos are described from four frames instead of their cover, and a video without a cover gets one along the way.',
      'Searching the library also finds resources, listed at the end. Claude’s search and new research briefs look through them too.',
      'Nine links and YouTube videos from 2025 that never showed up are in the library and Resources now.',
      'Research asks how the results were right under the summary, where it’s easier to see, and results saved to the library now shape later briefs as well.',
      'When Are.na turns the site away, a brief says what to change and stops asking. Retry failed runs a brief’s failed searches again in one press.',
    ],
  },
  {
    date: '2026-12-28',
    title: 'Research pages can be shared',
    changes: [
      'Share… in a brief’s ··· menu makes a one-time link to its results, for someone who can’t sign in. It works like sharing an item: one browser, 24 hours, and it can be revoked at any point.',
      'The shared page has its own look, made for reading: the title, what was found, then every result with why it fits. Pictures enlarge, and the arrow keys step through them.',
      'The brief’s own words stay private unless Include the brief is on. Follow-ups, feedback and how things are filed never show.',
      'Anyone with a share link, to research or an item, can ask for more time: from the page before the 24 hours are up, or by opening the link again afterwards. Requests wait at the top of Review with a name and a reason, and approving one gives another 24 hours through the same link.',
      'Items in GS are no longer held back. They can be shared, and shown on the sign-in page, like anything else.',
    ],
  },
  {
    date: '2026-12-28',
    title: 'Research starts from the library',
    changes: [
      'A new research brief looks through the library first. Claude comes up with keywords, goes by every title, note and picture, so things saved without a proper name turn up too.',
      'What it finds leads the results, with a few sentences on what the library already covers for the brief and what’s missing, and a note on why each one fits. Open item goes to it in the library.',
      'Library is on by default beside Mobbin, Are.na and Museums. Turn it off to look only elsewhere.',
      'Briefs from before today have a Look in the library button beside Go further.',
    ],
  },
  {
    date: '2026-12-25',
    title: 'YouTube videos play again',
    changes: ['YouTube videos play in the library and on shared links, instead of showing “Error 153”.'],
  },
  {
    date: '2026-12-25',
    title: 'Shuffle the library',
    changes: [
      'The shuffle button at the top of the library (or s) puts everything in random order, with the pictures gliding to new places. The same button, now an undo arrow, puts it all back.',
      '⇧S shuffles again. Filters, the arrow keys and stepping through opened items all follow the shuffled order, and a reload keeps it.',
      'The Chrome extension can now save just a page’s link. Link only (or l) skips the screenshot and uses the site’s own preview image. This needs the new version of the extension, from Review.',
      'The sidebar is now signed: the signature from the sign-in page writes itself as the sidebar opens, and again when pointed at.',
    ],
  },
  {
    date: '2026-12-25',
    title: 'When Claude can’t file something',
    changes: [
      'When Claude can’t file something saved from Chrome, Review says so and why: out of credit, busy, or declined, for example. Try again in the item’s card has Claude file it once more, and the button with a red dot at the top tries everything that failed.',
      'Trying again never changes a title or filing edited by hand. Choosing a Type by hand works too, and the item can then be added as usual.',
      'Editing a title while Claude is still filing no longer leaves the item without a Type.',
    ],
  },
  {
    date: '2026-12-24',
    title: 'Save from any page with Chrome',
    changes: [
      'There’s now a Chrome extension. Press its button (or ⌥⇧L) on any page and whatever you point at is outlined. Click to save it: a picture or video is saved as its own file, part of a page as a crop, and the whole page as a screenshot. Get it from Review, in the sidebar.',
      'What you save that way waits on a new page, Review (g then v), instead of going straight in. Claude suggests a title and where each one goes. Change anything, add a note, then add them one by one or press Add all.',
      'When something is waiting, a small notice says so the next time you open the library, and the count stays beside Add and in the sidebar.',
      'If you’re signed out or offline, the extension keeps what you saved and sends it the next time you open the library.',
      'Pages that aren’t on the open web, like a company’s internal sites, can’t be saved with the extension.',
      'When you add a link, you can now swap the page’s picture for a screenshot of your own.',
      'Review now fills the page with pictures only. Pointing at one shows its title and where it’s going, and videos play. Nothing is cropped.',
      'Pressing a picture opens its details in a card floating next to it. The arrow keys (or j and k) move from picture to picture and the card goes along. Enter opens the card, then adds the item. Esc closes it.',
      'When items need a Type, pressing that count at the top of Review opens the next one.',
      'Review has a yellow dot beside its number while something is waiting, in the sidebar and at the top of the library.',
      'Instructions across the site are shorter and no longer say “you” or “your”. The search heading In your notes is now In the notes.',
    ],
  },
  {
    date: '2026-12-23',
    title: 'Arrange the sign-in page',
    changes: [
      'There’s now an exact preview of the sign-in page where you can move the designs around. Open it from the sidebar (Sign-in page) or ⌘K. Drag a design anywhere on the wall, or select it and use the arrow keys. Moves save as you go, and Undo takes back the last one.',
      'Scroll the wall there to reach designs below the fade, and press Replay to watch the opening again.',
      'On tablets and narrow windows (under 1024px wide), the designs now sit above the form instead of squeezing in beside it.',
      'Videos on the sign-in page now play, silently and on a loop. Ones over 40 MB show their cover, and so do all of them if your device is set to reduce motion.',
    ],
  },
  {
    date: '2026-12-23',
    title: 'Sharper pictures',
    changes: [
      'Pictures on the sign-in page are now sized for your screen, so small text in them reads clearly. They were too small before, which made everything look soft.',
      'Pictures in the library, in an open item and on share links are shown with less compression.',
      'The sign-in page opens in sequence: the designs settle in one by one, then the welcome line, then the signature. The wall of designs now fades into the page at the bottom. You can type the whole time.',
      'The signature on the sign-in page is smaller and softer, and writes itself again when you point at it.',
    ],
  },
  {
    date: '2026-12-22',
    title: 'A sign-in page with your designs on it',
    changes: [
      'The sign-in page can show a wall of designs beside the form. You choose each one: open an item, then ··· and Show on sign-in page…. Up to 18 fit, and the same menu takes one off.',
      'The words above the form are now just “Welcome to my design library”, with my signature underneath. It writes itself when you arrive.',
      'Visitors see small pictures only, with no titles, notes or sources. Videos and sites show their cover.',
      'Nothing in GS can appear there, and neither can anything saved from the same source as a GS item. Filing an item in GS later takes it off by itself.',
    ],
  },
  {
    date: '2026-12-22',
    title: 'Long videos from X save as videos',
    changes: [
      'Adding an X post with a long or very high-resolution video now saves the sharpest copy that fits (up to 120 MB). Before, the site only tried the biggest one, and quietly saved a link when it was too large.',
      'If a video still can’t be copied, the message after saving says so.',
      'When the post has a sharper version than the one saved, a line under the video says so (“Saved at 720p · Full quality on X”) and links to it.',
    ],
  },
  {
    date: '2026-12-22',
    title: 'Go further from an item, or any part of it',
    changes: [
      'An open item has a Go further button in its top bar (two dots and a hop between them), or press f. It opens the small research composer with the item’s picture in it, ready to send. In the Library, f also works on the item you’re on without opening it, and it’s in ⌘K.',
      'Mark an area and a Go further button appears right under it, so a detail can start research without being saved as a note first. Words, colors and clips work too: use the same icon beside Save in the notes box.',
      'If the item is already in the composer, marking an area narrows it to that area. Add more items or areas, up to five, to start from them together.',
      'The composer now says what it will do with Go further on and off.',
      'A brief that started from your library shows its pictures above your words in Research. Click one to go back to the item.',
    ],
  },
  {
    date: '2026-12-21',
    title: 'Research that goes further',
    changes: [
      'Go further, in Research and in the small composer that opens from a note, looks past more of the same. Claude picks out three to five specific traits of your reference (say, a white line drawn over a photo), then runs two searches for each: one for the trait itself, and a leap, the same move already made in another field or century.',
      'Results are grouped under the trait they follow, and each one says what it shares with your reference.',
      'Already have a brief? Go further sits beside More results. Press it on its own, or type first to say which way to go. If the brief came from a note, Claude looks at that picture again.',
      'Museums are a new source beside Mobbin and Are.na: the Met, the V&A and the Cleveland Museum of Art, searched together. Results show the maker, date and which museum, and saving one keeps the maker.',
      'Are.na and museum searches now run three at a time, so a long brief finishes sooner.',
    ],
  },
  {
    date: '2026-12-12',
    title: 'Take the design system to other tools',
    changes: [
      'The Type section of the design system now lists the font files, each with a sample and a Download button. Download fonts in the ··· menu saves them all at once.',
      'A new Starter CSS section has the whole system as one plain stylesheet (colors, type, buttons, pills, fields, toasts, motion), ready to copy into a tool that has no framework.',
      'A new Product section sets out how the small tools made for work should behave: one job, only what you’d miss in a week, defaults instead of settings, polish where your hands go.',
      'Copy conversion prompt in the ··· menu gives you a step-by-step prompt for any assistant, Copilot included: it cuts an existing tool down to its one job, agrees the screen with you, then rebuilds it in this design system. The full system and font links come with it.',
      'Copy and Download .md now include the font links and the starter CSS too.',
    ],
  },
  {
    date: '2026-12-10',
    title: 'Posts with several pictures, stacked by source',
    changes: [
      'Adding an X post with several images or videos now makes a card for each one, so every visual is saved and filed on its own.',
      'Items saved from the same source (the same post or page) now show as one stack in the grid, with a count in the corner. Open it to see a strip of the others under the picture; arrow keys step through them before moving on. In List view the row says how many there are.',
      'Arrange a stack: drag the thumbnails in the strip under an open item, and the first one becomes the cover the grid shows. Make cover beside the count puts the one you’re on first, and ⌥← ⌥→ (or ⌘K) move it a place either way. The order is kept for next time.',
      'A post with only text, no pictures, is now always filed under Resources › References.',
    ],
  },
  {
    date: '2026-12-10',
    title: 'Naming saved searches, and new dialogs',
    changes: [
      'Dialogs across the site are now a dark bar that rises from the bottom of the screen, wider and much shorter than the old card, so the page stays visible while you answer. Questions with one field or a yes/no fit on a single line; longer forms put their fields side by side.',
      'Save now asks what to call the search, with a name already filled in from your words and pills. Press Enter to keep it, or type your own.',
      'Point at a saved search in the sidebar for ⋯, which offers Rename… and Remove.',
      'While you’re on a saved search, ⌘K offers to rename it or remove it from your saved searches.',
      'Leave a saved search and get back to the whole library in one step: the × at the end of the search field, Escape in the field, clicking the saved search again in the sidebar, or Leave in ⌘K. Its pills clear with it. On an ordinary search, × just clears the words.',
    ],
  },
  {
    date: '2026-12-09',
    title: 'Saved searches',
    changes: [
      'Save a search with Save beside the search field. It keeps your words and the Type, collection and media pills that were on, and shows as Saved while you’re on it (click again to remove it).',
      'Saved searches are listed at the top of the sidebar and in ⌘K under Saved searches. Opening one puts the search and pills back in one go. Point at one in the sidebar for × to remove it; the message after offers Undo.',
      'If you asked Claude, its picks are saved with the search and come back when you open it, without asking again. Asking Claude later on a saved search updates them.',
    ],
  },
  {
    date: '2026-12-09',
    title: 'Search that reads your notes, and asks Claude',
    changes: [
      'Library search now looks through your notes, the caption, Claude’s filing note and an item’s extra links, as well as its title, filing, maker and source. Resources search reads notes too.',
      'Results come in sections that say why each one is there: In the title, In your notes, In a project, In its Type or a collection, By who made it, In the details. Point at a result found in a note or in the details to see the words it matched, in the label beside the pointer (in List view they sit under the title).',
      'When plain search isn’t enough, press Ask Claude beside the search field (or ⌘↵). Claude reads your library’s titles, notes and filing and adds what fits the idea of your search under “Claude also found”. Point at one to see why Claude picked it. It stays within the filters you have on, and leaves out what the search already shows. It reads words only, not the pictures, and takes a few seconds.',
    ],
  },
  {
    date: '2026-12-09',
    title: 'Getting around, finding things, and more links',
    changes: [
      'Press g, then a letter, to go to a page from anywhere: l Library, s Resources, r Research, d Dictionary, i Ideas, n Changelog, c Colophon. A small card lists them while it waits for the letter.',
      'Ideas and Resources each have a search field across the top of the page. It filters as you type (every word has to appear somewhere), and / jumps to it.',
      'Done ideas are folded away under Done until you open it, so the list starts with what’s left to do. A search opens it so matches there show too.',
      'An item can have more links beside its source, like a case study or the designer’s site. Add them under Links when editing an item; they show as short addresses you can open.',
      'Some sites only let browsers in (thu-le.com is one). Adding one now says so plainly, still suggests a Type, and gives the card a spot to drop or pick a screenshot, which is saved as the link’s picture.',
    ],
  },
  {
    date: '2026-12-09',
    title: 'Adding in a run, and ideas without a page',
    changes: [
      'Each card in the add tray has a note field. Whatever you write is saved as the item’s first note.',
      'Once something’s added, a message names it with an Open button, so you can go straight to it.',
      'An “Add another” switch at the bottom of the add tray keeps it open and ready for the next link after saving. The idea card has the same switch, for writing several ideas in a row. Both remember how you left them.',
      'An idea doesn’t have to be about the page you’re on: × on the page card in the idea card leaves it off, and “+ Save with…” puts it back.',
      'On the Colophon, opening the Design system starts the section marker at the top, and the marker lines up with the section it’s on.',
      'Search by when things were saved: added:12-08-2026 for a day, added:12-2026 for a month, added:2025 for a year, or a range like added:10-2026..12-2026 (leave either end open for “since” or “through”). Typing added: shows the format filling in as you go, what it understood with how many items match, and quick picks like This month and Last 7 days.',
      'The outline on the active filter pill (Library types and media, Resources groups, Colophon tabs) now lines up exactly with its pill, and keeps its thin border and corners while it slides instead of stretching. In a row where nothing was picked, it appears in place rather than sweeping in from the edge.',
      'The not-found page matches the rest of the library: a short note on why you might be there and a way back.',
      'The old font choices are gone from ⌘K, the f shortcut and the layout dials: the library always uses Die Grotesk for the interface and Lector for what you saved. The check beside the current setting in ⌘K is now the same drawn check as the ··· menus.',
      'A website link now shows its screenshot with the site and “Open site ↗” in the bottom-left corner, and the whole picture opens the site. Pointing at it softens the screenshot so the way in comes forward. Posts from X, Are.na, Vimeo and the like still show their media as before.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'One-time share links',
    changes: [
      'Share… in an item’s ··· menu makes a link to show that one item to someone who can’t sign in. It’s copied as soon as it’s made, and only shown that once.',
      'The first person to open the link and press View can see the item for 24 hours in that browser: the image or video, title, caption, creator and source. Your notes and filing stay private, and nobody else can open the link after them.',
      'Pasting the link into Slack or Teams doesn’t use it up, and the preview there shows nothing about the item. Links nobody opens expire after 7 days.',
      'The same dialog lists the links made for an item, whether each has been opened, and lets you revoke one, which ends it at once.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'A colophon, with the design system',
    changes: [
      'A Colophon page (in the sidebar) says how the library is made: its type, what it’s built with, where Claude comes in, and what inspired it.',
      'Its Design system tab sets out the rules the site follows: color and type tokens for light and dark, shape, motion, the patterns that repeat, the keyboard and how things are written. Point at a motion row to watch its timing.',
      'Copy or Download .md takes the whole design system as Markdown, ready to use in another project.',
      'Moving around the Colophon is smoother: the tabs stay pinned as you scroll, picking a section glides to it, and a marker beside the list follows the section you’re reading. On a phone the sections are a row of pills. j and k step through sections, and links can open straight to one, like /colophon?tab=design-system#motion.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Messages in the library’s own style',
    changes: [
      'Messages like “Image copied” have their own look: one small pill in the page’s opposite color at the bottom of the screen (the top, on a phone) with a colored dot for done, failed or working. A new message takes the place of the last instead of piling up, and “Copying image…” turns into the result in place. Point at it to keep it, click or swipe to dismiss.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Notes on a clip of a video',
    changes: [
      'A note can be about a stretch of a video. Press Clip under the note box, drag the two ends on the timeline, and the clip plays on a loop while you write. Saved clips show as a play button on the note; press it to loop that clip again.',
      'The video timeline follows you: drag it to scrub, point at it to see the time there, and the playhead moves smoothly instead of in steps.',
      'Notes that are still loading show grey placeholder lines where they’ll appear, so an item with notes no longer looks empty for a moment.',
      'Copied notes and Research briefs say which part of the video a clip covers.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Research reads like a chat',
    changes: [
      'Each turn of a brief now reads in order: what you asked, the searches Claude planned and their progress, Claude’s answer, then the results for each search.',
      'Click a search in the plan to jump to its results. Each search’s results fold away with the arrow by its name, Collapse all folds them all, and ↑ goes back up to the plan.',
      'Enlarged results give Claude’s note its own column beside the image, in larger type, with the search it came from underneath. On a phone it sits below the image.',
      'The notes under each result are a little larger and show a line more.',
      'The top bar of an enlarged result fits on a phone.',
      'Fixed a crash (“Application error”) when leaving Research or when its list of briefs changed, for example after following an idea’s link to a brief and going back to Ideas.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'A new idea card',
    changes: [
      'Pressing i now opens a card in the bottom right, in the same style as the research composer, instead of a box in the middle of the screen. The page stays as it is behind it.',
      'The card shows what the idea is saved with: the item on screen (thumbnail, title, type and collections), the Research brief you’re reading, or the page.',
      'Pick Feature, Fix or Polish, then press ↵ to save (⇧↵ for a new line), or Esc to cancel. It says Saved to Ideas and closes on its own.',
      'Edit… on Ideas opens the same card.',
      'On Ideas, an idea left on an item shows the item’s title instead of a long link.',
      'Following that link takes the idea with you: it waits in the bottom right of the page it was left on, with Edit, In progress and Done, so there’s no going back and forth. Fold it to a pill with – or Esc, close it with ×. It stays through other pages and a reload until you close it or go back to Ideas.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Notes on areas and colors, color search, research from anywhere',
    changes: [
      'Notes can point at part of an image or video. Mark area, then drag over the media: the note keeps a snapshot of that area and suggests the colors in it. On a video it also keeps the time, and clicking the time jumps back to it.',
      'Pick colors, then click the media to add up to 8 swatches to a note. A loupe shows the color under the cursor. Esc puts the tool away without closing the item.',
      'A note can be just an area or just colors. Text is optional.',
      'Each note’s ··· menu has Copy as prompt, which copies it as Markdown with the item’s title, type, collections, link and the marked area.',
      'Research this… in the same menu opens a small composer in the bottom right with the note as a card. Add more notes from other items, write anything else to look for, then press ↵ to send, or × or Esc to drop it. Nothing goes to Claude until you send.',
      'Research briefs now run from any page. A pill in the bottom right follows them: grey while searching, yellow when some results are in and more are coming (say Are.na is done and Mobbin waits for its hourly run), green when everything is in, red if something failed. Hover it for each source’s progress and an Open button.',
      'Research in the sidebar has the same dot when a brief needs a look. Hover it for the details.',
      'Toasts now appear at the bottom center, out of the way of the research pill.',
      'Search by color with color:#e4f222. Results are ordered by how close they are, and colors you picked in notes count most. Type color: to choose from the colors used across the library. Clicking a swatch on a note searches for it.',
      'Ideas has an In progress section between Open and Done. Move an idea there from its ··· menu.',
    ],
  },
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
