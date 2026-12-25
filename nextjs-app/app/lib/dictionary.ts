/**
 * The rules around the Types. Type definitions themselves live in Sanity (libraryType
 * documents) so they can be edited; the deciding order and tie-breakers live here.
 * Source of truth for wording: studio/scripts/reorg/TYPES.md.
 */

export const DICTIONARY_INTRO =
  'Every item has exactly one Type: what it would be referenced for. Format and source are recorded automatically and never decide the Type. Collections can overlap.';

/** Checked in order; the first that fits wins. Names must match Type names. */
export const DECIDING_ORDER: { question: string; type: string }[] = [
  { question: 'Is it a brand system?', type: 'Brand & Identity' },
  { question: 'Is the movement the point?', type: 'Motion' },
  { question: 'Is type itself the subject?', type: 'Typography' },
  { question: 'Is someone telling the story of a project?', type: 'Case Studies' },
  { question: 'Is it made for print or the physical world?', type: 'Editorial & Print' },
  { question: 'Otherwise, does someone visit it, operate it, or look at it?', type: 'Websites · Interfaces · Graphics & Illustration' },
];

export const TIE_BREAKERS: { case: string; rule: string }[] = [
  { case: 'Marketing site vs. the product', rule: 'The product’s homepage is a Website; screens from inside the product are Interfaces.' },
  {
    case: 'A part of a website',
    rule: 'Clicked or typed into (navbar, search, filters): Interfaces. Only looked at (hero art): Graphics & Illustration. The whole page: Websites.',
  },
  { case: 'Launch or demo video', rule: 'Motion if the motion design is the point; Interfaces if the point is the UI being shown.' },
  { case: 'Diagrams and data', rule: 'Graphics & Illustration. Live, interactive charts inside a product are Interfaces.' },
  { case: 'Icons', rule: 'An icon set is Graphics & Illustration. Icon guidelines and cheatsheets go to Resources › References.' },
  { case: 'Still unsure', rule: 'File it where it would be looked for next time, and add a Collection if it also belongs elsewhere.' },
];

export const RESOURCES_TEST = 'Not a Type: something to read or use, rather than look at for ideas, lives on the Resources page.';

export const RESOURCE_GROUP_DEFS: Record<string, string> = {
  Galleries: 'Inspiration directories and curated collections elsewhere.',
  Tools: 'Apps, libraries and services worth reaching for.',
  Reading: 'Articles, talks, handbooks and essays.',
  Learning: 'Courses and tutorials.',
  References: 'Cheatsheets, guidelines and lookup material.',
  Docs: 'Technical documentation.',
};
