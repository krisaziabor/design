/**
 * The rules this library is built by, in one place. The Design system tab on /colophon
 * renders them, and the same data becomes the Markdown you can copy or download to use in
 * other projects, so the page and the file can't drift apart.
 *
 * When a rule changes in the code (a token, a duration, a pattern), change it here too.
 */

export type Token = {
  name: string;
  /** Light value, then dark when it differs. */
  light: string;
  dark?: string;
  use: string;
  /** CSS color to draw a swatch with (reads the live theme variable when given). */
  swatch?: string;
};

export type Rule = { rule: string; detail?: string };

export type Section = {
  id: string;
  title: string;
  intro?: string;
  tokens?: { caption: string; columns: [string, string, string]; rows: Token[] };
  rules: Rule[];
  /** A block of code shown after the rules (the starter CSS). */
  code?: { lang: string; text: string };
};

/** The font files, downloadable from the Type section (and linked from the Markdown). */
export type FontFile = {
  family: 'Die Grotesk' | 'Lector FSL';
  style: string;
  weight: 400 | 700;
  italic?: boolean;
  /** Same-origin path (signed in only) or an absolute URL. */
  href: string;
  /** The name it's saved under, and what the starter CSS expects in fonts/. */
  file: string;
  use: string;
};

export const FONTS: FontFile[] = [
  { family: 'Die Grotesk', style: 'Regular', weight: 400, href: '/fonts/DieGrotesk-A-Regular.woff2', file: 'DieGrotesk-A-Regular.woff2', use: 'The interface. Nearly everything.' },
  { family: 'Die Grotesk', style: 'Bold', weight: 700, href: '/fonts/DieGrotesk-A-Bold.woff2', file: 'DieGrotesk-A-Bold.woff2', use: 'Kept for completeness; the system uses regular only.' },
  { family: 'Lector FSL', style: 'Regular', weight: 400, href: 'https://framerusercontent.com/assets/vVIFTY2PuwIapN7qdnad4UmbNg.woff2', file: 'LectorFSL-Regular.woff2', use: 'Content: titles, notes, anything Claude wrote.' },
  { family: 'Lector FSL', style: 'Italic', weight: 400, italic: true, href: 'https://framerusercontent.com/assets/gIKaTQlrDZ7Ii4BzPli1xVtOIIE.woff2', file: 'LectorFSL-Italic.woff2', use: 'Section labels and quiet headings.' },
  { family: 'Lector FSL', style: 'Bold', weight: 700, href: 'https://framerusercontent.com/assets/KKTMS6aDxphvlz9vQ9HtZgLlMrk.woff2', file: 'LectorFSL-Bold.woff2', use: 'Rarely; only where a pasted text needs it.' },
];

/**
 * The system as plain CSS, no framework: what to start a new tool from. Keep it in step
 * with globals.css and tailwind.config.ts.
 */
export const STARTER_CSS = `/* Fonts: download them from the colophon into a fonts/ folder beside this file. */
@font-face { font-family: "Die Grotesk"; src: url("fonts/DieGrotesk-A-Regular.woff2") format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "Lector FSL"; src: url("fonts/LectorFSL-Regular.woff2") format("woff2"); font-weight: 400; font-display: swap; }
@font-face { font-family: "Lector FSL"; src: url("fonts/LectorFSL-Italic.woff2") format("woff2"); font-weight: 400; font-style: italic; font-display: swap; }

/* Theme: RGB channels, so rgb(var(--ink) / .5) works. Dark swaps the values, nothing else. */
:root {
  --bg: 248 248 248;       /* the page, never pure white */
  --bg-2: 236 236 236;     /* hovers, quiet fills */
  --surface: 255 255 255;  /* a raised card or a field */
  --ink: 63 63 63;         /* text, the one primary button */
  --muted: 140 140 140;    /* labels, metadata, quiet buttons */
  --hairline: 228 228 228; /* every border and divider */
  --well: 239 239 239;     /* behind media */
  --tint: 13 14 18;        /* "black" at low opacity: hovers 4%, borders 8%, faint text 30% */

  --font-sans: "Die Grotesk", "Helvetica Neue", Arial, sans-serif;
  --font-serif: "Lector FSL", Georgia, serif;
  --ease-out: cubic-bezier(0.215, 0.61, 0.355, 1);
  --ease-in-out: cubic-bezier(0.645, 0.045, 0.355, 1);
  --fast: 150ms;
  --standard: 220ms;
  --panel: 260ms;
  --radius: 4px;
  --shadow-float: 0 1px 2px rgba(0, 0, 0, 0.04), 0 14px 36px -14px rgba(0, 0, 0, 0.22);
  color-scheme: light;
}
:root.dark {
  --bg: 22 22 23;
  --bg-2: 40 40 42;
  --surface: 33 33 35;
  --ink: 224 224 221;
  --muted: 128 128 128;
  --hairline: 44 44 46;
  --well: 32 32 34;
  --tint: 255 255 255;
  color-scheme: dark;
}

/* Base: one size, regular weight, hierarchy from color and the sans / serif split. */
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0;
  background: rgb(var(--bg));
  color: rgb(var(--ink));
  font: 400 14px/1.4 var(--font-sans);
  letter-spacing: -0.01em;
  font-variant-numeric: lining-nums;
  -webkit-font-smoothing: antialiased;
}
h1, h2, h3, h4 { margin: 0; font: inherit; }
button, input, textarea, select { font: inherit; color: inherit; letter-spacing: inherit; }
::selection { background: rgba(139, 107, 90, 0.2); }
.muted { color: rgb(var(--muted)); }
.label { font-family: var(--font-serif); font-style: italic; color: rgb(var(--muted)); }
.content { font-family: var(--font-serif); }
.reading { font-family: var(--font-serif); font-size: 16px; line-height: 1.6; max-width: 720px; }
.num { font-variant-numeric: tabular-nums; }

/* Layout */
.bar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; height: 56px; padding: 0 16px; background: rgb(var(--bg) / 0.9); backdrop-filter: blur(12px); }
.page { max-width: 880px; margin: 0 auto; padding: 0 16px 96px; }
.row { display: flex; align-items: center; gap: 12px; min-height: 40px; border-bottom: 1px solid rgb(var(--hairline)); }

/* Buttons: quiet by default, one primary per surface. */
.btn { height: 28px; padding: 0 8px; border: 0; border-radius: var(--radius); background: transparent; color: rgb(var(--muted)); cursor: pointer; transition: background-color var(--fast) var(--ease-out), color var(--fast) var(--ease-out); }
.btn:hover { background: rgb(var(--tint) / 0.04); color: rgb(var(--ink)); }
.btn-primary { padding: 0 10px; background: rgb(var(--ink)); color: rgb(var(--bg)); }
.btn-primary:hover { background: rgb(var(--ink) / 0.88); color: rgb(var(--bg)); }
.btn:focus-visible, .pill:focus-visible { outline: 2px solid rgb(var(--ink) / 0.5); outline-offset: 2px; }

/* Filter pills */
.pill { height: 28px; padding: 0 10px; border: 1px solid rgb(var(--tint) / 0.08); border-radius: var(--radius); background: rgb(var(--tint) / 0.012); color: rgb(var(--muted)); cursor: pointer; transition: border-color var(--fast) var(--ease-out), color var(--fast) var(--ease-out), box-shadow var(--fast) var(--ease-out); }
.pill:hover { border-color: rgb(var(--tint) / 0.16); color: rgb(var(--ink)); }
.pill[aria-pressed="true"] { border-color: transparent; box-shadow: inset 0 0 0 1px rgb(var(--ink) / 0.5); color: rgb(var(--ink)); }

/* Fields */
.field { height: 28px; padding: 0 8px; border: 1px solid rgb(var(--hairline)); border-radius: var(--radius); background: rgb(var(--surface)); color: rgb(var(--ink)); outline: none; transition: border-color var(--fast) var(--ease-out); }
.field::placeholder { color: rgb(var(--muted)); }
.field:focus { border-color: rgb(var(--ink) / 0.4); }
@media (pointer: coarse) { .field { font-size: 16px; } } /* stops iOS zooming */

/* Floating cards, menus, the dock */
.float { border: 1px solid rgb(var(--tint) / 0.08); border-radius: 10px; background: rgb(var(--bg) / 0.95); backdrop-filter: blur(12px); box-shadow: var(--shadow-float); }

/* Toast: one inverted pill, bottom center */
.toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; padding: 7px 14px; border-radius: 999px; background: rgb(var(--ink)); color: rgb(var(--bg)); font-size: 13px; line-height: 1.35; }

/* Status dots */
.dot { display: inline-block; width: 7px; height: 7px; border-radius: 999px; background: rgb(var(--muted)); }
.dot.done { background: #3ab564; }
.dot.partial { background: #f9bc15; }
.dot.failed { background: #ef4434; }
.dot.working { animation: pulse 1.2s ease-in-out infinite; }

/* Keys */
kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 24px; height: 24px; padding: 0 6px; border: 1px solid rgb(var(--tint) / 0.1); border-radius: 5px; background: rgb(var(--surface)); box-shadow: 0 1px 0 rgba(0, 0, 0, 0.06); font: 12px var(--font-sans); }

/* Placeholder lines while loading (show after 150ms) */
.placeholder { height: 14px; border-radius: var(--radius); background: rgb(var(--tint) / 0.05); animation: pulse 1.4s ease-in-out infinite; }

/* Motion: settle in, leave quietly. Add .enter to anything that appears. */
@keyframes enter { from { opacity: 0; transform: translateY(6px); filter: blur(2px); } }
@keyframes leave { to { opacity: 0; transform: translateY(-4px); filter: blur(2px); } }
@keyframes pulse { 50% { opacity: 0.4; } }
.enter { animation: enter var(--standard) var(--ease-out) both; }
.leave { animation: leave var(--standard) var(--ease-out) both; }
@media (prefers-reduced-motion: reduce) {
  @keyframes enter { from { opacity: 0; } }
  @keyframes leave { to { opacity: 0; } }
}
`;

export const DESIGN_SYSTEM: Section[] = [
  {
    id: 'principles',
    title: 'Principles',
    intro: 'A private tool used every day at work. Speed and findability come first; polish goes into a few moments that earn it.',
    rules: [
      { rule: 'It’s a tool, not a showcase.', detail: 'Every screen should be quick to read and quick to act on. Decoration has to do a job.' },
      { rule: 'One size of type, almost everywhere.', detail: 'Hierarchy comes from color (ink against muted grey) and from the sans / serif split, not from size or weight.' },
      { rule: 'Nothing pure.', detail: 'The page is never pure white and text is never pure black: off-white #F8F8F8 and ink at about 75% black.' },
      { rule: 'Hairlines over shadows.', detail: 'Edges are 1px hairlines. Shadows are kept for things that float above the page.' },
      { rule: 'Motion confirms, it never performs.', detail: 'Short, ease-out, small distances. An animation that gets noticed is too much.' },
      { rule: 'Nothing leaves or disappears without a deliberate step.', detail: 'Composers collect first and only send on Send. Deleting asks first and says what can’t be undone.' },
      { rule: 'Keyboard first, never keyboard only.', detail: 'Everything common has a single key; everything also works with a mouse or a finger.' },
    ],
  },
  {
    id: 'product',
    title: 'Product',
    intro:
      'For the small tools made for work. A tool that disappoints once stops being opened, so each one does less and does it every time. The conversion prompt in ··· walks an assistant through cutting a tool down and restyling it.',
    rules: [
      { rule: 'One job, in one sentence.', detail: 'Say what it’s for the way a colleague would (“see which requests are waiting on me”). Anything that doesn’t serve that sentence goes.' },
      { rule: 'Keep what would be missed in a week.', detail: 'List every feature, screen and setting. Keep the three to five that would be missed after a week of use; the rest go on a Later list, not in the tool.' },
      { rule: 'Small and reliable beats big and nearly there.', detail: 'Every feature is another way to fail. A tool that lets someone down stops being trusted, and then stops being used.' },
      { rule: 'Open straight onto the work.', detail: 'No dashboard, no welcome, no empty home page. The first screen is the main job, with the cursor where typing starts.' },
      { rule: 'Defaults, not settings.', detail: 'Pick the sensible value and build it in. A setting is a decision put off; change the code when the default is wrong.' },
      { rule: 'Faster than the old way, or it loses.', detail: 'If the spreadsheet, the email or the sticky note is quicker, people go back to it. Open in under a second; the main action is one key or one click.' },
      { rule: 'Polish where hands go.', detail: 'The two or three things done every day get the keys, the motion and the care. Rare paths just have to work.' },
      { rule: 'Never lose what someone typed.', detail: 'Save as you go. Keep the data somewhere plain (a file, localStorage, the existing system) and offer a copy or CSV export as the way out.' },
      { rule: 'Add only from use.', detail: 'A feature earns its way in after being reached for three times, not because it’s easy to build.' },
      { rule: 'Build it so a weaker assistant can hold it.', detail: 'One file, or the stack already there; no new dependencies unless they remove code. Ask for one change at a time and run it before the next.' },
    ],
  },
  {
    id: 'color',
    title: 'Color',
    intro:
      'A small set of theme variables, stored as RGB channels so opacity modifiers work (bg-ink/70). Light and dark swap the variables, so components rarely need dark: variants.',
    tokens: {
      caption: 'Theme variables',
      columns: ['Token', 'Light / dark', 'Use'],
      rows: [
        { name: 'bg', light: '#F8F8F8', dark: '#161617', use: 'The page. Never pure white.', swatch: 'rgb(var(--bg))' },
        { name: 'bg-2', light: '#ECECEC', dark: '#28282A', use: 'Hovers and quiet fills.', swatch: 'rgb(var(--bg-2))' },
        { name: 'surface', light: '#FFFFFF', dark: '#212123', use: 'A raised card or a field.', swatch: 'rgb(var(--surface))' },
        { name: 'ink', light: '#3F3F3F', dark: '#E0E0DD', use: 'Text and the one primary button per surface.', swatch: 'rgb(var(--ink))' },
        { name: 'muted', light: '#8C8C8C', dark: '#808080', use: 'Labels, metadata, quiet buttons.', swatch: 'rgb(var(--muted))' },
        { name: 'hairline', light: '#E4E4E4', dark: '#2C2C2E', use: 'Every border and divider.', swatch: 'rgb(var(--hairline))' },
        { name: 'well', light: '#EFEFEF', dark: '#202022', use: 'Behind media, so empty or loading images still have a shape.', swatch: 'rgb(var(--well))' },
        { name: 'tint', light: '#0D0E12', dark: '#FFFFFF', use: 'Mapped to “black”: used at low opacity for hovers (4%), borders (8%) and faint text (30%), and turns white in dark mode.', swatch: 'rgb(var(--tint))' },
      ],
    },
    rules: [
      { rule: 'Status has four colors, shown as 7px dots.', detail: 'Green-500 done, yellow-400 partly done or waiting for review, red-500 failed, grey pulsing while working. The same dots are used in the research pill, the sidebar, Review and toasts.' },
      { rule: 'Yellow marks the landing spot.', detail: 'A heading jumped to flashes yellow-500 for 1.2s; a clip being chosen is a translucent yellow band.' },
      { rule: 'The warm brown accent is only for text selection.', detail: '#8B6B5A at 20%, carried over from krisaziabor.com.' },
      { rule: 'Overlays use a true black scrim (“shade”), whatever the theme.' },
    ],
  },
  {
    id: 'type',
    title: 'Type',
    intro: 'Two faces with separate jobs. The interface speaks in a grotesk; what was saved and what Claude wrote reads in a serif.',
    tokens: {
      caption: 'Sizes',
      columns: ['Size', 'Line height', 'Use'],
      rows: [
        { name: '14px', light: '1.4', use: 'Nearly everything: the interface, lists, metadata.' },
        { name: '16px', light: '1.6', use: 'Reading: Claude’s answers in Research. Also every field on a touch screen, so iOS doesn’t zoom.' },
        { name: '17px', light: '1.5', use: 'A note given its own column beside an enlarged image.' },
        { name: '13px', light: '1.35', use: 'Toasts and other compact floating text.' },
        { name: '11px', light: '1.3', use: 'Tiny badges: a note’s number on an image, the time over a video timeline.' },
      ],
    },
    rules: [
      { rule: 'Die Grotesk for the interface; Lector FSL for content.', detail: 'Content means item titles, notes, idea text and anything Claude wrote. Section labels are Lector italic (“In progress”, “What turned up”).' },
      { rule: 'Regular weight only.', detail: 'Headings are 400 too. Emphasis is color or the serif, never bold.' },
      { rule: 'Letter spacing −0.01em, lining figures, and tabular figures for anything that changes.', detail: 'Counts, times and progress use tabular-nums so they don’t jitter.' },
      { rule: 'Proper punctuation.', detail: 'Curly quotes and apostrophes (’), an en dash for ranges (0:03–0:07), a real ellipsis (…), × for close.' },
    ],
  },
  {
    id: 'shape',
    title: 'Shape and space',
    rules: [
      { rule: 'Boxes are straight with the slightest rounding: 4px.', detail: 'Tiles, buttons, fields and filter pills. Cards that float get 8–10px. Only dots, toasts and small pills are fully round.' },
      { rule: 'A hairline on everything.', detail: '1px in the hairline color, or black at 8% over media.' },
      { rule: 'Floating layers get one soft, long shadow.', detail: '0 1px 2px rgba(0,0,0,.04), 0 14px 36px −14px rgba(0,0,0,.22), on page-colored glass (bg at 95% with a blur).' },
      { rule: 'Text in a picture must read as crisply as text beside it.', detail: 'Originals are saved as they came: never shrunk, recompressed or turned from PNG into JPEG. What’s shown is a copy at least as wide as the screen can use (twice the layout width on retina), at quality 90 in grids and 95 when open.' },
      { rule: 'Media keeps its own shape.', detail: 'The grid is masonry in fixed columns, each item at its original aspect ratio. No badges on tiles.' },
      { rule: 'Reading widths stay narrow.', detail: 'About 720px for text pages; the interface itself can go wide.' },
      { rule: 'Controls are 28px tall (h-7).', detail: 'Rows of controls sit on a 4px grid; spacing steps are 4, 8, 12, 16, 24, 32.' },
    ],
  },
  {
    id: 'motion',
    title: 'Motion',
    tokens: {
      caption: 'Tokens',
      columns: ['Token', 'Value', 'Use'],
      rows: [
        { name: 'ease-out', light: 'cubic-bezier(0.215, 0.61, 0.355, 1)', use: 'Anything entering, leaving or responding. The default.' },
        { name: 'ease-in-out', light: 'cubic-bezier(0.645, 0.045, 0.355, 1)', use: 'Something already on screen moving to a new place.' },
        { name: 'fast', light: '150ms', use: 'Hovers, color changes, small toggles.' },
        { name: 'standard', light: '220ms', use: 'Entrances, exits, content swaps.' },
        { name: 'panel', light: '260ms', use: 'Panels, drawers, a toast changing shape.' },
      ],
    },
    rules: [
      { rule: 'Enter by settling in.', detail: 'Lift 6px and clear a 2px blur, at the standard duration. Leave by fading 4px the other way.' },
      { rule: 'Floating cards rise from where they live.', detail: 'The dock comes up 8px from the bottom-right corner at 98% scale.' },
      { rule: 'Morph instead of replacing.', detail: 'An active filter’s outline slides to the next pill; a toast keeps its pill and swaps the words inside; folding sections animate their height.' },
      { rule: 'No springs that bounce, nothing slower than 260ms, nothing on every keystroke or scroll.', detail: 'Two exceptions. The signature takes about a second to write itself, on the sign-in page and at the foot of the sidebar, on arrival and when pointed at, and never holds anything up. Shuffling the library takes about 700ms.' },
      { rule: 'Jumps on a page glide.', detail: 'Ease-in-out, 280ms for a short hop up to 600ms for a long one, landing just under anything pinned. Scrolling by hand takes over at once.' },
      { rule: 'Shuffling moves what’s on screen.', detail: 'Pictures glide 620ms, ease-in-out, setting off up to 110ms apart. Each heads for another spot in view and turns into the picture that belongs there, because sending a thousand to their real places would only blur. One that’s on screen before and after goes straight to its new place. With reduced motion the two orders crossfade.' },
      { rule: 'The sign-in page opens like a scene.', detail: 'Order and stillness carry it, not bigger movement: designs settle in from the top, 60ms apart, then the welcome line at about a second, then the signature. Each one still takes 220ms. The form is there from the start, and the code step or a failed try skips it all. On a shared collection the button comes last instead, once the signature is written.' },
      { rule: 'Reduced motion means fades only.', detail: 'The whole app sits in MotionConfig reducedMotion="user". Videos on the sign-in page stay on their cover.' },
      { rule: 'Live values update every frame or not at all.', detail: 'A video playhead reads the time each frame rather than stepping four times a second.' },
    ],
  },
  {
    id: 'patterns',
    title: 'Patterns',
    rules: [
      { rule: 'Quiet buttons by default, one primary per surface.', detail: 'Quiet: muted text that turns ink, with a 4% fill on hover. Primary: ink fill, page-colored text.' },
      { rule: 'Filter pills.', detail: '28px, 4px rounding, hairline border and a faint fill. The active one gets an ink outline at 50% that slides between pills.' },
      { rule: 'The dock.', detail: 'Everything that carries over between pages (research status, the research composer, the idea card) stacks in the bottom-right corner, in the floating-card style. On a phone it spans the width.' },
      { rule: 'Peek before sending.', detail: 'Starting research or an idea opens a small composer in the dock with what was picked shown as cards, not Markdown. Nothing is sent until Send is pressed.' },
      { rule: 'Research starts from the thing itself.', detail: 'Anything that can be pointed at can start a brief without being saved first: the open item (the hop icon in its top bar, or f), a marked area (a white Go further pill right under it), or whatever is in the notes box (the same icon beside Save). All of them open the composer with Go further on, and the brief shows the picture above the words. The hop icon, two dots with an arc between them, always means Go further.' },
      { rule: 'Research starts from what’s already saved.', detail: 'A brief looks through the library first, by its pictures as well as its words, and those results lead: a few sentences on what the library covers and lacks, then the items. They open in the library and are never saved twice. The Library pill in the composer leaves it out; Look in the library adds it to a brief that hasn’t.' },
      { rule: 'Ask for feedback where the reading starts.', detail: 'How were these results? sits right under a brief’s summary, in a hairline box, and again after the last result until it’s answered. Then it’s a plain line. Saving a result counts as feedback too.' },
      { rule: 'Going further follows traits.', detail: 'Go further (a pill in the Research composers, a button on a brief) reads the reference as three to five literal traits and plans two searches for each: the trait itself, and a leap, the same move made in another field or century. The plan and the results are grouped under the trait, set as a heading; a leap says so after its source. Each result says what it shares with the reference, not why it’s good.' },
      { rule: 'Toasts are one pill.', detail: 'Inverted (ink background), bottom center, top on a phone so they clear the dock. A new message replaces the last; status shows as a dot. Hover holds it; click or swipe dismisses.' },
      { rule: 'Item and note actions live in a ··· menu.', detail: 'Destructive actions come last, after a divider, and end in “…” when they ask first.' },
      { rule: 'Hold the place while loading.', detail: 'Placeholder lines appear where known content will be (as many as there are), only after 150ms, so fast loads never flash.' },
      { rule: 'Hover-only controls show on touch.', detail: 'Use can-hover: to hide something until hover and touch: to keep it visible where there’s no hover.' },
      { rule: 'Long pages pin their way around.', detail: 'Tabs stay under the top bar; sections are listed beside the content with a marker that follows the scroll (a row of pills on a phone), and links can point straight at a section.' },
      { rule: 'Typed filters show their format.', detail: 'When a search filter needs a shape (added: takes MM-DD-YYYY or MM-YYYY), its suggestions show the template filling in with each keystroke, then what it understood and how many items match. Half-typed values don’t filter yet.' },
      { rule: 'Search results say why they’re there.', detail: 'Searching for words groups results under Lector italic headings, in this order: In the title, In the notes, In a project, In its Type or a collection, By who made it, In the picture, In the details. Each item sits under the first that fits. The grid stays clean: a note, picture or detail match shows its words in the hover label (up to three lines, Lector italic in muted), and under the title in List view.' },
      { rule: 'Claude searches only when asked.', detail: 'Ask Claude (or ⌘↵ in the search field) sends the search to Claude, which reads titles, notes, filing and how each picture looks, and picks what fits, within the filters on screen. Its picks come last, under “Claude also found”; each one’s reason shows on hover, the same way. A grey pulsing dot shows while it looks.' },
      { rule: 'Every picture is put into words once.', detail: 'Claude writes a line or two on how each item looks (a video from a few frames), and every search reads it. New items are described quietly after they’re added. Anything that costs more than a few cents waits in Review with its price beside the button, shows a thin progress bar while it runs, and keeps what’s done when stopped.' },
      { rule: 'File a thing from where it’s listed.', detail: 'A resource opens its source, so filing sits at the end of its row: the first project or theme it’s in, +1 for more, or File… on hover (always there on a touch screen). It opens a card that saves each change, and the list behind waits for the card to close before anything moves. A collection works the other way round: Add resources… lists them all, with a tick by those that are in.' },
      { rule: 'Resources come after the library.', detail: 'A search on the home page lists the resources it also found last, under In Resources, as rows that open at their source. Any filter leaves them out, since filters are the library’s. A collection is the exception: its resources belong to it.' },
      { rule: 'A collection shows everything in it.', detail: 'Its designs in the grid, then its resources as hairline rows under a Lector italic heading. Type and kind belong to designs, so choosing one leaves resources out.' },
      { rule: 'Words lead to a design by a footnote.', detail: 'A collection’s introduction is Die Grotesk at 14px, up to 560px wide, written where it’s read with nothing around it but a faint fill while it’s pointed at or in use. Words that lead to something are followed by a small round number, and the same number sits at the top right of that design (beside a resource’s name). They answer each other: pointing at the words shows the picture with its number, and pointing at the design marks the words. The mark is a tan marker drawn from left to right in 260ms, and the numbers turn solid ink. Nothing else on the page dims. Clicking either opens the design over the page; on a touch screen a tap does. Numbers follow the order things are first mentioned, and a design mentioned twice keeps one. Links always take whole words.' },
      { rule: 'Writing on the page saves itself.', detail: 'The introduction, the welcome and the letter save a moment after the typing stops. A muted Saved shows under the introduction while it’s being written; there’s no Save button.' },
      { rule: 'One source, one stack.', detail: 'Items saved from the same exact source (one post, one case-study page) show as a single tile led by the first one saved, with a frosted count at the top left. Opening it shows a strip of the others under the picture (“2 of 4 from this source”), and ← → walk through them before moving on. In List view the row says how many. Drag the strip to rearrange a stack (the first is the cover); Make cover and ⌥← ⌥→ do the same from the keyboard. A post with several visuals is saved as one item per visual.' },
      { rule: 'Dialogs are an ink bar along the bottom.', detail: 'They rise from the bottom edge, up to 880 px wide, inverted to ink with page-coloured type (so they flip with the theme), over a faint 6% scrim that leaves the page readable. A confirm or a single field is one row: Lector italic title, the field, then Cancel and the action. Longer forms put the buttons beside the title and the fields side by side beneath. Destructive confirms focus Cancel.' },
      { rule: 'Save works like a pin.', detail: 'Save beside the search asks for a name (filled in from the words and pills, so Enter keeps it), then reads Saved (ink outline) while that search is open; clicking it again removes it. Saved searches lead the sidebar, each with a ⋯ menu (Rename…, Remove), and have their own ⌘K group, plus Rename and Remove for the open one. Removing one offers Undo. Leaving one (× in the field, esc, clicking it again in the sidebar) clears its words and pills together; an ordinary search’s × clears only the words.' },
      { rule: 'A website’s screenshot leads to the site.', detail: 'Link items from ordinary sites show the screenshot sharp, with the host in italics and “Open site ↗” on a small frosted chip at the bottom left; hover blurs and dims the screenshot. Posts on media sites (X, Are.na, Vimeo…) show their media plainly.' },
      { rule: 'Keep the whole video; say when it’s a smaller copy.', detail: 'A long video is saved entire, at the sharpest size that fits, never cut short. When the source has a sharper one, a muted line under the controls says so and links there: “Saved at 720p · Full quality on X ↗”. Videos at their best size show nothing.' },
      { rule: '“Add another” keeps a composer open.', detail: 'A small switch in the add tray and the idea card (remembered between visits) keeps it open and focused after saving, for adding things in a run. Off, it closes once it’s done.' },
      { rule: 'Saving says where it went.', detail: 'A toast names what was saved and offers to open it (Open, Open Ideas), so it can be checked without hunting.' },
      { rule: 'What’s saved from Chrome waits for review.', detail: 'Nothing from the extension joins the library until it’s added in Review (/review). Everything waiting fills the page as a wall of pictures, uncropped, with no text on or under them. Pointing at one shows its title and where it’s going in the hover label. Add all takes everything that’s ready. Removing offers Undo. A toast says how many are waiting once per visit, and again when more arrive; after that a count led by a yellow dot stays in the sidebar and beside Add.' },
      { rule: 'When Claude can’t do its part, say why and offer another try.', detail: 'In Review, an item Claude couldn’t file has a red dot and one line in its card: what didn’t happen, the reason in plain words (“the API account is out of credit”), and a quiet Try again. The hover label gives the same reason, and a button led by a red dot in the top bar tries everything that failed. The reason is one of a few set phrases, never the error itself. Filing by hand always works, and trying again leaves anything edited by hand alone.' },
      { rule: 'Details float over a wall, not beside it.', detail: 'In Review, pressing a picture opens its details in a 360px floating card next to it, level with its top and always fully on screen, so the wall keeps the whole page. The card scrolls with the wall and glides to the next picture (j, k or the arrow keys, or after Add and Remove). Pressing the picture again, pressing anywhere else, × or Esc closes it. Under 640px it sits along the bottom of the screen, with its picture kept in view above it.' },
      { rule: 'The extension looks like the library, on anyone’s page.', detail: 'The same type, bar, toast and motion, following the device’s light or dark. Whatever is pointed at gets an ink outline with a light edge, so it reads on any background, and a chip with its name and size. The bar lists every level from the whole page in. It leaves the page as it found it.' },
      { rule: 'A link stands on its own preview.', detail: 'Link only, in the extension’s bar, saves a page’s address and nothing on screen: its picture is the preview image the site gives for sharing. Without one, the tile shows the site’s name.' },
      { rule: 'One button for a state and its undo.', detail: 'Shuffle is a square icon button beside the count. While the library is shuffled, the same spot holds a back arrow with a darker outline. It’s left out where the order means something: search results, colors and the recent reel. The order lives in the address, so Back, a reload and an item’s full page keep it.' },
      { rule: 'Private by default; an item or research is shared with one person, once.', detail: 'A share link, to an item or a research page, shows nothing until the visitor presses View, then that browser alone sees it (no notes, no filing) for 24 hours. Pages outside the library carry none of its chrome: no sidebar, no dock.' },
      { rule: 'A collection has one link, for anyone who has it.', detail: 'It works until it’s turned off, on any device, and shows the collection as it is now, so nothing needs updating. Because of that, a shared collection always says so: a green dot in the sidebar and where things are filed, and Shared in its top bar. Turning it off is immediate, and turning it on again makes a new link. The notes on each design show, exactly as they do in the library: clips loop, areas light up, and clicking a color copies it. So the owner’s Notes heading says “Shared in …” with the same green dot. The description, filing and what Claude wrote never show.' },
      { rule: 'From outside, a link shows the front door.', detail: 'Pasted into a message, any link shows the first nine designs of the sign-in page: whole, in four columns, 10px apart and 10px from the edge, fading out at the bottom as they do there. Every page has one title, Kris’s design library, so a link never says what’s behind it. The icon is a plain #161617 square until there’s a logo.' },
      { rule: 'A shared collection opens like the front door.', detail: 'The sign-in page itself, same wall and signature, with a welcome and Open to view shared collection in place of the form. Then a letter: a few words on a faint warm band across the top, the same for every collection, with the signature (72px wide) writing itself underneath. Everything else is below it: the name, how much there is, the introduction, the filters, the grid and the resources, with no sidebar, search, shuffle or saving. No forms, and no footer.' },
      { rule: 'A shared research page is for reading.', detail: 'It has its own layout, not the thread: a large Lector title, what was found, then the results under their trait or search. The brief’s own words come along only when chosen.' },
      { rule: 'More time is asked for, never assumed.', detail: 'A shared page has a quiet Ask for more time at its foot, and a link that has run out offers the same form: a name, and what it’s for. Each request belongs to the browser it came from. It waits at the top of Review (and in the share dialog, under its link) with Approve and Decline, and says whether it’s the browser that opened the link. Approving gives another 24 hours, which start when View is pressed. Revoking a link ends everything given through it.' },
      { rule: 'The sign-in page shows only what’s been put there.', detail: 'Designs appear on it one by one, by choice (Show on sign-in page… in an item’s ··· menu, which asks first), with no title, notes or source: a small picture, or a video playing silently on a loop once its cover is up (up to 40 MB, otherwise just the cover). With none chosen it’s just the form. The designs sit beside the form from 1024px wide, and above it on anything narrower.' },
      { rule: 'Arrange a page on the page itself.', detail: 'The sign-in wall is arranged on an exact copy of it (/signin/arrange), drawn by the same code. Pick a design up and the others glide aside to show where it lands; arrow keys do the same. Each move saves on its own, with Undo in the small floating bar.' },
      { rule: 'A collection is newest first until it’s arranged.', detail: 'Arrange, beside Share, opens the shared page’s own grid and resource list with a number on each thing. Drag it, press the arrow at its corner to put it first, or use the arrow keys, Home and End. The order holds everywhere the collection is seen: the library, a visitor’s page, and stepping through open items. What’s added later goes at the end, and a collection that’s been arranged isn’t shuffled. Newest first undoes it all.' },
      { rule: 'Read-only until Edit.', detail: 'Filing, titles and settings show as text first; Edit turns them into fields, and each change saves on its own.' },
    ],
  },
  {
    id: 'keyboard',
    title: 'Keyboard',
    tokens: {
      caption: 'Keys (never while typing in a field)',
      columns: ['Key', 'Where', 'Does'],
      rows: [
        { name: '⌘K', light: 'Anywhere', use: 'Command menu.' },
        { name: '[', light: 'Anywhere', use: 'Open or close the sidebar.' },
        { name: 'g then a letter', light: 'Anywhere', use: 'Go to a page: l Library, s Resources, r Research, d Dictionary, v Review, i Ideas, n Changelog, c Colophon. A card lists them while it waits.' },
        { name: 'i', light: 'Anywhere', use: 'Leave an idea about the current page.' },
        { name: '⌘↵', light: 'Library search', use: 'Ask Claude to search for the meaning, not just the words.' },
        { name: 'a', light: 'Library', use: 'Add to the library (or paste, or drop a file anywhere).' },
        { name: 'j / k', light: 'Items, sections', use: 'Next / previous item (the arrow keys too), or section on a long page like this one.' },
        { name: 's / ⇧S', light: 'Library', use: 'Shuffle, or go back to the usual order / shuffle again.' },
        { name: 'f', light: 'Items', use: 'Go further: start research from the item, or from the area marked on it.' },
        { name: 'c', light: 'Items', use: 'Copy the image as a PNG, ready for Figma.' },
        { name: '↵ / ⇧↵', light: 'Review', use: 'Open the picked item’s card, then add it / add everything that’s ready.' },
        { name: 'e / n / x', light: 'Review', use: 'Edit the title / write a note / remove. e and n open the card first.' },
        { name: '⌥⇧L', light: 'Any page in Chrome', use: 'Start saving with the extension. Then ↑ ↓ step out and in, ↵ or a click saves, l saves only the link, Esc stops.' },
        { name: 'Space / m', light: 'Videos', use: 'Play or pause / mute.' },
        { name: '⇧D', light: 'Anywhere', use: 'Switch light and dark.' },
        { name: 'Esc', light: 'Anywhere', use: 'Close the innermost thing, or stop the current tool.' },
      ],
    },
    rules: [
      { rule: 'Single keys, no modifiers, for the things done all day. Getting around is g then a letter, so it never takes a key a page uses.' },
      { rule: 'In a composer: ↵ saves, ⇧↵ is a new line, Esc cancels.' },
      { rule: 'Shortcuts are listed in tooltips beside the label, two spaces apart (“Play / pause  space”).' },
    ],
  },
  {
    id: 'writing',
    title: 'Writing',
    rules: [
      { rule: 'Write for the person using it.', detail: 'Say what can be done or what will change, in plain sentences. Never describe the code.' },
      { rule: 'Instructions are general, never in the second person.', detail: '“Not in the library yet”, not “not in your library yet”. No “you” or “your”: say what a thing is or does, or start with the verb. One sentence is usually enough; leave out steps the interface already shows.' },
      { rule: 'Sentence case, and verbs on buttons.', detail: '“Save to library”, “Research this…”, “Copy as prompt”.' },
      { rule: 'An ellipsis on a label means there’s another step.', detail: '“Delete…” asks first; “Saving…” is still working.' },
      { rule: 'Errors say what didn’t happen.', detail: '“Couldn’t save note”, not “Error 500”.' },
      { rule: 'No exclamation marks, no emoji, no “successfully”.' },
      { rule: 'Counts read like speech.', detail: '“3 of 7 done”, “12 finds · 12 set aside”. Times as 0:03.' },
      { rule: 'Keep a changelog in the same voice.', detail: 'Every change people would notice gets a line on the day it ships.' },
    ],
  },
  {
    id: 'starter',
    title: 'Starter CSS',
    intro:
      'Everything above as plain CSS, with no framework or build step, for starting a new tool or restyling an old one. Put the font files in a fonts folder beside it; add the dark class to <html> for dark mode.',
    rules: [
      { rule: 'Use the variables, never raw hex.', detail: 'rgb(var(--ink)), rgb(var(--tint) / 0.08). That’s what lets dark mode and opacity work.' },
      { rule: 'Classes: bar, page, row, btn, btn-primary, pill, field, float, toast, dot, placeholder, enter, leave, label, content, reading, num.', detail: 'Mark the active pill with aria-pressed="true".' },
    ],
    code: { lang: 'css', text: STARTER_CSS },
  },
];

const cell = (s: string) => s.replace(/\|/g, '\\|');

/** A font's download link, absolute so it works outside the site. */
const fontUrl = (f: FontFile, origin: string) => (f.href.startsWith('/') ? `${origin}${f.href}` : f.href);

/**
 * The whole system as Markdown, for pasting into another project or a prompt. `origin`
 * makes the site's own font links absolute.
 */
export function designSystemMarkdown(origin = '') {
  const out: string[] = [
    '# Design system',
    '',
    'The rules behind a private design library: a quiet, fast, keyboard-first tool. Use them as a starting point for other projects.',
    '',
  ];
  for (const s of DESIGN_SYSTEM) {
    out.push(`## ${s.title}`, '');
    if (s.intro) out.push(s.intro, '');
    if (s.tokens) {
      const [a, b, c] = s.tokens.columns;
      out.push(`**${s.tokens.caption}**`, '', `| ${a} | ${b} | ${c} |`, '| --- | --- | --- |');
      for (const t of s.tokens.rows) out.push(`| \`${cell(t.name)}\` | ${cell(t.dark ? `${t.light} / ${t.dark}` : t.light)} | ${cell(t.use)} |`);
      out.push('');
    }
    for (const r of s.rules) out.push(`- **${r.rule}**${r.detail ? ` ${r.detail}` : ''}`);
    out.push('');
    if (s.id === 'type') {
      out.push('**Font files** (save each under the name given, in a fonts/ folder; the Die Grotesk links need you signed in to the library)', '');
      for (const f of FONTS) out.push(`- [${f.family} ${f.style}](${fontUrl(f, origin)}) → \`fonts/${f.file}\`: ${f.use}`);
      out.push('', 'If the files aren’t available, fall back to Helvetica Neue / Arial for the interface and Georgia for content.', '');
    }
    if (s.code) out.push('```' + s.code.lang, s.code.text.trimEnd(), '```', '');
  }
  return out.join('\n').trimEnd() + '\n';
}

/**
 * A prompt for rebuilding an existing work tool in this system with whatever assistant is
 * at hand (Copilot, ChatGPT) or by hand: first cut it down to its one job, then restyle
 * it. The whole system follows it, so it stands alone.
 */
export function conversionPromptMarkdown(origin = '') {
  const prompt = `# Rebuild a work tool in this design system

Paste this whole file into your assistant, then paste the tool’s code (or describe what it does and who uses it). Work through the steps in order and stop where it says to wait for me.

## Your role

You’re helping me rebuild a small internal productivity tool so it’s calm, fast and reliable enough that I keep using it. I’d rather have a tool that does less and does it every time than one with many features that half work. Cutting comes first; styling comes after. Don’t add anything I didn’t ask for: put ideas on a Later list instead.

## How we work

- One change per reply. Give me the whole file if it’s under about 300 lines, otherwise the exact lines to replace and where.
- After each change, tell me what to check by hand before we go on.
- If something is unclear, ask me one question rather than guessing.
- Prefer the stack the tool already uses. If it’s a fresh start, use a single HTML file with plain JavaScript and the starter CSS below. No new libraries unless they remove more code than they add.
- Keep files small enough to read in one go (under about 300 lines). Split by job, not by type.

## Step 1: Find the one job

Read the tool and tell me:

1. **The job, in one sentence**, the way a colleague would say it (“see which requests are waiting on me”, “log time against a project in five seconds”).
2. **An inventory**: a table of every feature, screen, setting and integration, with columns *What it is* · *How often it’s used (daily / weekly / rarely / never)* · *Would I miss it after a week without it?* · *Keep / Cut / Later*.
3. **The Keep list**: aim for three to five things. If it’s longer, say which are weakest.

Rules of thumb for the inventory:

- Keep what’s done daily and the thing that justifies opening the tool at all.
- Cut settings: pick the sensible default and build it in.
- Cut dashboards, charts and counts that nobody acts on.
- Cut alternative views of the same data; keep the one that matches the job.
- Cut onboarding, empty home pages, roles and permissions in a tool used by one person or one team.
- Replace integrations and exports with a Copy button or a CSV / Markdown download where you can.
- Merge two screens that show the same thing.
- When in doubt, it goes on Later. Later is a list in a text file, not code.

**Stop here and wait for me to agree the Keep list.**

## Step 2: Shape the one screen

Describe the screen before writing code:

- It opens straight onto the job, with focus where I’ll type. No landing page.
- A top bar: the tool’s name on the left, one to three quiet actions on the right.
- The content: a list of rows or a single form, up to 880px wide, reading text up to 720px.
- One primary button on the screen at most. Everything else is a quiet button.
- A key for each Keep-list action (a single letter, never while typing in a field; ↵ saves in a composer, Esc cancels). List them in a table.
- Every state: **empty** (one sentence and the action that fills it), **loading** (placeholder lines, only after 150ms), **error** (says what didn’t happen and offers to try again: “Couldn’t save”, never “Error 500”), **done** (a toast that says what happened and where it went).
- Where the data lives, and how nothing typed is ever lost (save as you go, debounced).

**Stop and wait for me to agree the screen.**

## Step 3: Build it

Build the Keep list only, one piece at a time, in this order: the data, the main list or form, the main action, then the other Keep items. Use the starter CSS from the design system below as-is, and its classes rather than new styles. When you need a style that isn’t there, build it from the variables, never raw colors.

## Step 4: Apply the design system

Go through the design system below and check the tool against it. In particular:

- 14px type almost everywhere, regular weight only. Hierarchy from ink against muted grey and from the sans / serif split, never from bold or size.
- Die Grotesk for the interface, Lector FSL for content people wrote and for italic section labels.
- Never pure white or pure black. Hairline borders, not shadows, except for things that float.
- 4px corners, 28px-tall controls, spacing in steps of 4, 8, 12, 16, 24, 32.
- Dark mode by swapping the variables only.
- Sentence case, verbs on buttons, curly quotes, an ellipsis for “there’s another step”, no exclamation marks, no emoji, no “successfully”.

## Step 5: Polish only the daily path

Pick the two or three things done every day and give each: a key, a hover state, a settle-in entrance (.enter: 6px lift and a 2px blur clearing, 220ms ease-out), and a toast that says where things went. Nothing slower than 260ms, no bounce, nothing that animates on every keystroke or scroll, fades only with reduced motion. Leave everything else still.

## Step 6: Check before calling it done

Go through this with me:

- [ ] It opens onto the job in under a second.
- [ ] Every Keep-list item works, with the keyboard and with the mouse.
- [ ] Nothing from the Cut list crept back in.
- [ ] Empty, loading, error and done all look right.
- [ ] Light and dark both read well; nothing is pure white or black.
- [ ] Refreshing mid-task loses nothing.
- [ ] No errors in the console.

Then give me the Later list, ranked by how often I’d reach for each item.

---

`;
  return prompt + designSystemMarkdown(origin);
}
