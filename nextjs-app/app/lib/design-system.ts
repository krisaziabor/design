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
};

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
      { rule: 'Motion confirms, it never performs.', detail: 'Short, ease-out, small distances. If you notice the animation, it’s too much.' },
      { rule: 'Nothing leaves or disappears without a step you take.', detail: 'Composers collect first and send when you press Send. Deleting asks first and says what can’t be undone.' },
      { rule: 'Keyboard first, never keyboard only.', detail: 'Everything common has a single key; everything also works with a mouse or a finger.' },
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
      { rule: 'Status has four colors, shown as 7px dots.', detail: 'Green-500 done, yellow-400 partly done, red-500 failed, grey pulsing while working. The same dots are used in the research pill, the sidebar and toasts.' },
      { rule: 'Yellow marks where you landed.', detail: 'A heading you jumped to flashes yellow-500 for 1.2s; a clip being chosen is a translucent yellow band.' },
      { rule: 'The warm brown accent is only for text selection.', detail: '#8B6B5A at 20%, carried over from krisaziabor.com.' },
      { rule: 'Overlays use a true black scrim (“shade”), whatever the theme.' },
    ],
  },
  {
    id: 'type',
    title: 'Type',
    intro: 'Two faces with separate jobs. The interface speaks in a grotesk; what you saved and what Claude wrote reads in a serif.',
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
      { rule: 'No springs that bounce, nothing slower than 260ms, nothing on every keystroke or scroll.' },
      { rule: 'Jumps on a page glide.', detail: 'Ease-in-out, 280ms for a short hop up to 600ms for a long one, landing just under anything pinned. Scrolling yourself takes over at once.' },
      { rule: 'Reduced motion means fades only.', detail: 'The whole app sits in MotionConfig reducedMotion="user".' },
      { rule: 'Live values update every frame or not at all.', detail: 'A video playhead reads the time each frame rather than stepping four times a second.' },
    ],
  },
  {
    id: 'patterns',
    title: 'Patterns',
    rules: [
      { rule: 'Quiet buttons by default, one primary per surface.', detail: 'Quiet: muted text that turns ink, with a 4% fill on hover. Primary: ink fill, page-colored text.' },
      { rule: 'Filter pills.', detail: '28px, 4px rounding, hairline border and a faint fill. The active one gets an ink outline at 50% that slides between pills.' },
      { rule: 'The dock.', detail: 'Everything that follows you between pages (research status, the research composer, the idea card) stacks in the bottom-right corner, in the floating-card style. On a phone it spans the width.' },
      { rule: 'Peek before sending.', detail: 'Starting research or an idea opens a small composer in the dock with what you picked shown as cards, not Markdown. Nothing is sent until you press Send.' },
      { rule: 'Toasts are one pill.', detail: 'Inverted (ink background), bottom center, top on a phone so they clear the dock. A new message replaces the last; status shows as a dot. Hover holds it; click or swipe dismisses.' },
      { rule: 'Item and note actions live in a ··· menu.', detail: 'Destructive actions come last, after a divider, and end in “…” when they ask first.' },
      { rule: 'Hold the place while loading.', detail: 'Placeholder lines appear where known content will be (as many as there are), only after 150ms, so fast loads never flash.' },
      { rule: 'Hover-only controls show on touch.', detail: 'Use can-hover: to hide something until hover and touch: to keep it visible where there’s no hover.' },
      { rule: 'Long pages pin their way around.', detail: 'Tabs stay under the top bar; sections are listed beside the content with a marker that follows you down (a row of pills on a phone), and links can point straight at a section.' },
      { rule: 'Typed filters show their format.', detail: 'When a search filter needs a shape (added: takes MM-DD-YYYY or MM-YYYY), its suggestions show the template filling in as you type, then what it understood and how many items match. Half-typed values don’t filter yet.' },
      { rule: 'Search results say why they’re there.', detail: 'Searching for words groups results under Lector italic headings, in this order: In the title, In your notes, In a project, In its Type or a collection, By who made it, In the details. Each item sits under the first that fits. The grid stays clean: a note or detail match shows its words in the hover label (up to three lines, Lector italic in muted), and under the title in List view.' },
      { rule: 'Claude searches only when asked.', detail: 'Ask Claude (or ⌘↵ in the search field) sends the search to Claude, which reads titles, notes and filing (not the pictures) and picks what fits, within the filters on screen. Its picks come last, under “Claude also found”; each one’s reason shows on hover, the same way. A grey pulsing dot shows while it looks.' },
      { rule: 'One source, one stack.', detail: 'Items saved from the same exact source (one post, one case-study page) show as a single tile led by the first one saved, with a frosted count at the top left. Opening it shows a strip of the others under the picture (“2 of 4 from this source”), and ← → walk through them before moving on. In List view the row says how many. Drag the strip to rearrange a stack (the first is the cover); Make cover and ⌥← ⌥→ do the same from the keyboard. A post with several visuals is saved as one item per visual.' },
      { rule: 'Dialogs are an ink bar along the bottom.', detail: 'They rise from the bottom edge, up to 880 px wide, inverted to ink with page-coloured type (so they flip with the theme), over a faint 6% scrim that leaves the page readable. A confirm or a single field is one row: Lector italic title, the field, then Cancel and the action. Longer forms put the buttons beside the title and the fields side by side beneath. Destructive confirms focus Cancel.' },
      { rule: 'Save works like a pin.', detail: 'Save beside the search asks for a name (filled in from the words and pills, so Enter keeps it), then reads Saved (ink outline) while you’re on that search; clicking it again removes it. Saved searches lead the sidebar, each with a ⋯ menu (Rename…, Remove), and have their own ⌘K group, plus Rename and Remove for the one you’re on. Removing one offers Undo. Leaving one (× in the field, esc, clicking it again in the sidebar) clears its words and pills together; an ordinary search’s × clears only the words.' },
      { rule: 'A website’s screenshot leads to the site.', detail: 'Link items from ordinary sites show the screenshot sharp, with the host in italics and “Open site ↗” on a small frosted chip at the bottom left; hover blurs and dims the screenshot. Posts on media sites (X, Are.na, Vimeo…) show their media plainly.' },
      { rule: '“Add another” keeps a composer open.', detail: 'A small switch in the add tray and the idea card (remembered between visits) keeps it open and focused after saving, for adding things in a run. Off, it closes once it’s done.' },
      { rule: 'Saving says where it went.', detail: 'A toast names what was saved and offers to open it (Open, Open Ideas), so you can check it without hunting.' },
      { rule: 'Private by default; sharing is one item, one person, once.', detail: 'A share link shows nothing until the visitor presses View, then that browser alone sees the item (no notes, no filing) for 24 hours. Pages outside the library carry none of its chrome: no sidebar, no dock.' },
      { rule: 'Read-only until you choose to edit.', detail: 'Filing, titles and settings show as text first; Edit turns them into fields, and each change saves on its own.' },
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
        { name: 'g then a letter', light: 'Anywhere', use: 'Go to a page: l Library, s Resources, r Research, d Dictionary, i Ideas, n Changelog, c Colophon. A card lists them while it waits.' },
        { name: 'i', light: 'Anywhere', use: 'Leave an idea about the page you’re on.' },
        { name: '⌘↵', light: 'Library search', use: 'Ask Claude to search for what you mean, not just the words.' },
        { name: 'a', light: 'Library', use: 'Add to the library (or paste, or drop a file anywhere).' },
        { name: 'j / k', light: 'Items, sections', use: 'Next / previous item, or section on a long page like this one.' },
        { name: 'c', light: 'Items', use: 'Copy the image as a PNG, ready for Figma.' },
        { name: 'Space / m', light: 'Videos', use: 'Play or pause / mute.' },
        { name: '⇧D', light: 'Anywhere', use: 'Switch light and dark.' },
        { name: 'Esc', light: 'Anywhere', use: 'Close the innermost thing, or stop the current tool.' },
      ],
    },
    rules: [
      { rule: 'Single keys, no modifiers, for the things you do all day. Getting around is g then a letter, so it never takes a key a page uses.' },
      { rule: 'In a composer: ↵ saves, ⇧↵ is a new line, Esc cancels.' },
      { rule: 'Shortcuts are listed in tooltips beside the label, two spaces apart (“Play / pause  space”).' },
    ],
  },
  {
    id: 'writing',
    title: 'Writing',
    rules: [
      { rule: 'Write for the person using it.', detail: 'Say what they can do or will notice, in plain sentences. Never describe the code.' },
      { rule: 'Sentence case, and verbs on buttons.', detail: '“Save to library”, “Research this…”, “Copy as prompt”.' },
      { rule: 'An ellipsis on a label means there’s another step.', detail: '“Delete…” asks first; “Saving…” is still working.' },
      { rule: 'Errors say what didn’t happen.', detail: '“Couldn’t save note”, not “Error 500”.' },
      { rule: 'No exclamation marks, no emoji, no “successfully”.' },
      { rule: 'Counts read like speech.', detail: '“3 of 7 done”, “12 finds · 12 set aside”. Times as 0:03.' },
      { rule: 'Keep a changelog in the same voice.', detail: 'Every change people would notice gets a line on the day it ships.' },
    ],
  },
];

const cell = (s: string) => s.replace(/\|/g, '\\|');

/** The whole system as Markdown, for pasting into another project or a prompt. */
export function designSystemMarkdown() {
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
  }
  return out.join('\n').trimEnd() + '\n';
}
