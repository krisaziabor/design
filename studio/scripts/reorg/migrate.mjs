#!/usr/bin/env node
/**
 * Step 3 reorganisation: categories/subcategories/projects → Types, Collections, Resources.
 * Follows scripts/reorg/mapping.csv and the rules in scripts/reorg/TYPES.md.
 *
 * Additive only: writes libraryType / collections / section / resourceGroup on elements and
 * creates the Type and Collection documents. Old fields (mainCategory, subCategories,
 * connectedProjects) and old documents are left untouched, so this is reversible.
 *
 *   node scripts/reorg/migrate.mjs                 # dry run: prints the plan, writes nothing
 *   node scripts/reorg/migrate.mjs --report out.json
 *   node scripts/reorg/migrate.mjs --apply         # write
 *   node scripts/reorg/migrate.mjs --apply --force # also re-file elements that already have a Type
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@sanity/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const FORCE = args.includes('--force');
const reportIdx = args.indexOf('--report');
const REPORT = reportIdx >= 0 ? args[reportIdx + 1] : null;

const client = createClient({
  projectId: process.env.SANITY_STUDIO_PROJECT_ID,
  dataset: process.env.SANITY_STUDIO_DATASET,
  token: process.env.SANITY_API_TOKEN,
  apiVersion: '2024-10-28',
  useCdn: false,
});

// ── Types ──────────────────────────────────────────────────────────────
const TYPES = [
  {
    slug: 'websites',
    name: 'Websites',
    summary: 'A whole site or page: something you visit.',
    unit: 'A whole site, or a whole page of one',
    verb: 'visits it',
    referenceFor: 'Art direction, page structure, navigation, and how a site scrolls and introduces itself',
    examples: ['Portfolios', 'Studio sites', 'Product marketing pages', 'Landing pages', 'Editorial sites'],
  },
  {
    slug: 'interfaces',
    name: 'Interfaces',
    summary: 'A screen, flow or component of a product: something you operate.',
    unit: 'A screen, flow or component of a product',
    verb: 'operates it to get something done',
    referenceFor: 'Layout of controls, states, flows, information density and interaction patterns',
    examples: ['Dashboards', 'Settings', 'Forms', 'Onboarding flows', 'Mobile app screens', 'A site’s navbar or search, as a component'],
  },
  {
    slug: 'graphics-illustration',
    name: 'Graphics & Illustration',
    summary: 'A single image: something you look at.',
    unit: 'A single image or visual',
    verb: 'looks at it',
    referenceFor: 'Illustration style, iconography, rendering, composition, colour and image treatment',
    examples: ['Illustrations', 'Icon sets', '3D renders', 'On-screen posters', 'Diagrams', 'Photo treatments'],
  },
  {
    slug: 'brand-identity',
    name: 'Brand & Identity',
    summary: 'A brand system: marks and how they’re applied.',
    unit: 'A logo, identity, or set of brand applications that belong together',
    verb: 'recognises it',
    referenceFor: 'Marks, systems, guidelines, and how an identity stretches across touchpoints',
    examples: ['Logos', 'Identity systems', 'Brand guidelines', 'Applications shown as a set'],
  },
  {
    slug: 'motion',
    name: 'Motion',
    summary: 'Anything where the movement is the point.',
    unit: 'An animation or clip',
    verb: 'watches it move',
    referenceFor: 'Timing, easing, transitions, choreography and motion character',
    examples: ['Micro-interactions', 'Transitions', 'Motion graphics', 'Title sequences', 'Launch films'],
  },
  {
    slug: 'typography',
    name: 'Typography',
    summary: 'Where type itself is the subject.',
    unit: 'A typeface, specimen or type-led piece',
    verb: 'reads the letters',
    referenceFor: 'Letterforms, pairing, hierarchy, and type as image',
    examples: ['Typefaces', 'Specimens', 'Lettering', 'Type-led layouts'],
  },
  {
    slug: 'editorial-print',
    name: 'Editorial & Print',
    summary: 'Pages and objects made for print or the physical world.',
    unit: 'A spread, publication or physical object',
    verb: 'holds it',
    referenceFor: 'Grids, pacing, paper and production, packaging and objects',
    examples: ['Magazine spreads', 'Books', 'Printed posters', 'Packaging', 'Objects and spaces'],
  },
  {
    slug: 'case-studies',
    name: 'Case Studies',
    summary: 'Someone telling the story of a project.',
    unit: 'A project write-up, deck or process record',
    verb: 'reads it through',
    referenceFor: 'How work is framed, sequenced and presented, and the process behind it',
    examples: ['Project write-ups', 'Process documentation', 'Pitch decks', 'Before and after'],
  },
];
const typeId = (slug) => `libraryType-${slug}`;
const T = Object.fromEntries(TYPES.map((t) => [t.name, typeId(t.slug)]));

// ── Collections ────────────────────────────────────────────────────────
const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const THEMES = [
  ['Portfolios', 'Personal sites of designers and other makers.'],
  ['Studios', 'Sites and work from design studios and agencies.'],
  ['The New Journal', 'Spreads and covers from The New Journal.'],
  ['Student work', 'Projects and case studies by students.'],
  ['Hideout', 'Brand work for Hideout.'],
  ['Logos', 'Logos and marks.'],
  ['Mobile', 'Mobile app screens and patterns.'],
  ['Presentations', 'How work gets shown: launch videos, decks and presentation pages.'],
  ['Diagrams & visualizations', 'Explainers, diagrams and isometric illustrations.'],
  ['Process', 'Glimpses of how other people work.'],
  ['Personal work', 'My own work.'],
  ['Unserious', 'For fun.'],
];
/** Old project name → collection name (projects with items only; empty ones are skipped). */
const PROJECTS = {
  Constellation: 'Constellation',
  Portfolio: 'Portfolio (project)',
  'Bus Stops': 'Bus Stops',
  'Jasmine R Ross Dot Com': 'Jasmine R Ross',
  'Design Library': 'Design Library',
  'Sea12 Technologies': 'Sea12 Technologies',
};
const collectionId = (name) => `collection-${slugify(name)}`;
const COLLECTIONS = [
  ...THEMES.map(([name, description]) => ({ name, description, kind: 'theme' })),
  ...Object.values(PROJECTS).map((name) => ({
    name,
    description: `Saved while working on ${name.replace(' (project)', '')}.`,
    kind: 'project',
  })),
];

/** Subcategory name → collection (only where the mapping keeps it). */
const SUB_TO_COLLECTION = {
  Hideout: 'Hideout',
  Logo: 'Logos',
  'College Student': 'Student work',
  'Design Studio': 'Studios',
  Studio: 'Studios',
  Mobile: 'Mobile',
  'The New Journal': 'The New Journal',
  Portfolio: 'Portfolios',
};

// ── Classification ─────────────────────────────────────────────────────
const LINK = new Set(['url', 'youtube']);
const VIDEO = new Set(['mp4', 'mov', 'webm', 'm4v', 'gif']);
function formatOf(fileType) {
  const f = (fileType || '').toLowerCase();
  if (LINK.has(f)) return 'link';
  if (VIDEO.has(f)) return 'video';
  if (f === 'pdf') return 'pdf';
  return 'image';
}

/** Hand-filed items whose old category no longer exists. */
const OVERRIDES = {
  VQbh0p7syA4NzBhiZB9pMg: 'Graphics & Illustration', // Linear sidebar icons
  VQbh0p7syA4NzBhiZB9pS3: 'Interfaces', // Airbnb design system refresh
};

/** Returns { type?, resourceGroup?, collections: string[] } for one element. */
function classify(el) {
  if (OVERRIDES[el._id]) return { type: OVERRIDES[el._id], resourceGroup: null, collections: [] };
  const fmt = formatOf(el.fileType);
  const subs = el.subs || [];
  const cols = new Set();
  const lib = (type) => ({ type, resourceGroup: null });
  const res = (group) => ({ type: null, resourceGroup: group });
  let out;

  switch (el.category) {
    case 'Animations':
    case 'Videos':
      out = lib('Motion');
      break;
    case 'Brands':
      out = lib('Brand & Identity');
      break;
    case 'Case Studies':
      out = lib('Case Studies');
      break;
    case 'Editorial':
    case 'Physicals':
      out = lib('Editorial & Print');
      break;
    case 'Graphics':
      out = lib('Graphics & Illustration');
      break;
    case 'Visualizations':
      out = lib('Graphics & Illustration');
      cols.add('Diagrams & visualizations');
      break;
    case 'Interfaces':
      out = lib('Interfaces');
      break;
    case 'Typography':
      out = lib('Typography');
      break;
    case 'Websites':
      out = lib('Websites');
      break;
    case 'Courses':
    case 'Tutorials':
      out = res('Learning');
      break;
    case 'Documentation':
      out = res('Docs');
      break;
    case 'Resources':
      out = res('References');
      break;
    case 'Practices':
      if (fmt === 'link' || fmt === 'pdf') out = res(subs.includes('Software') ? 'Tools' : 'Reading');
      else {
        out = lib(fmt === 'video' ? 'Motion' : 'Graphics & Illustration');
        cols.add('Process');
      }
      break;
    case 'Products':
      out = fmt === 'link' ? res('Tools') : lib('Interfaces');
      break;
    case 'Repositories':
      out = fmt === 'link' ? res('Galleries') : lib(fmt === 'video' ? 'Motion' : 'Graphics & Illustration');
      break;
    case 'Publications':
      out = fmt === 'link' ? res('Reading') : lib('Editorial & Print');
      break;
    case 'Presentations':
      out = lib(fmt === 'video' ? 'Motion' : 'Case Studies');
      cols.add('Presentations');
      break;
    case 'Personal Work':
      out = lib(fmt === 'link' ? 'Websites' : fmt === 'pdf' ? 'Case Studies' : 'Graphics & Illustration');
      cols.add('Personal work');
      break;
    case 'Unseriousness':
      out = lib(fmt === 'video' ? 'Motion' : fmt === 'link' ? 'Websites' : 'Graphics & Illustration');
      cols.add('Unserious');
      break;
    default:
      out = null; // uncategorised: left for manual filing
  }

  if (out?.type) {
    for (const s of subs) if (SUB_TO_COLLECTION[s]) cols.add(SUB_TO_COLLECTION[s]);
  }
  for (const p of el.projects || []) if (PROJECTS[p]) cols.add(PROJECTS[p]);
  return { ...(out || { type: null, resourceGroup: null }), collections: [...cols] };
}

// ── Run ────────────────────────────────────────────────────────────────
const elements = await client.fetch(`*[_type == "elements"]{
  _id, fileType, "title": coalesce(title, eagleTitle, fileName),
  "category": mainCategory->name,
  "subs": subCategories[]->name,
  "projects": connectedProjects[]->name,
  "hasType": defined(libraryType)
}`);

const plan = [];
const counts = { types: {}, collections: {}, resources: {}, unfiled: 0, skipped: 0 };
for (const el of elements) {
  if (el.hasType && !FORCE) {
    counts.skipped++;
    continue;
  }
  const c = classify(el);
  if (!c.type && !c.resourceGroup) counts.unfiled++;
  if (c.type) counts.types[c.type] = (counts.types[c.type] || 0) + 1;
  if (c.resourceGroup) counts.resources[c.resourceGroup] = (counts.resources[c.resourceGroup] || 0) + 1;
  for (const col of c.collections) counts.collections[col] = (counts.collections[col] || 0) + 1;
  plan.push({ id: el._id, title: el.title, from: el.category, fileType: el.fileType, ...c });
}

const sortDesc = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));
console.log(`${elements.length} elements · ${plan.length} to file · ${counts.skipped} already filed · ${counts.unfiled} with no rule`);
console.log('\nTypes', sortDesc(counts.types));
console.log('\nResources', sortDesc(counts.resources));
console.log('\nCollections', sortDesc(counts.collections));
if (REPORT) {
  fs.writeFileSync(REPORT, JSON.stringify(plan, null, 2));
  console.log(`\nPlan written to ${REPORT}`);
}

if (!APPLY) {
  console.log('\nDry run: nothing written. Re-run with --apply to write.');
  process.exit(0);
}

// Types + collections (idempotent: fixed IDs).
let tx = client.transaction();
TYPES.forEach((t, i) =>
  tx.createOrReplace({ _id: typeId(t.slug), _type: 'libraryType', ...t, slug: { _type: 'slug', current: t.slug }, order: i + 1 }),
);
for (const c of COLLECTIONS) {
  tx.createOrReplace({ _id: collectionId(c.name), _type: 'collection', ...c, slug: { _type: 'slug', current: slugify(c.name) } });
}
await tx.commit();
console.log(`\nWrote ${TYPES.length} types and ${COLLECTIONS.length} collections.`);

// Elements, in batches.
const BATCH = 100;
let written = 0;
for (let i = 0; i < plan.length; i += BATCH) {
  tx = client.transaction();
  for (const p of plan.slice(i, i + BATCH)) {
    const set = {
      section: p.resourceGroup ? 'resources' : 'library',
      collections: p.collections.map((name) => ({ _type: 'reference', _ref: collectionId(name), _key: slugify(name) })),
    };
    const unset = [];
    if (p.type) set.libraryType = { _type: 'reference', _ref: T[p.type] };
    else unset.push('libraryType');
    if (p.resourceGroup) set.resourceGroup = p.resourceGroup;
    else unset.push('resourceGroup');
    tx.patch(p.id, (patch) => patch.set(set).unset(unset));
  }
  await tx.commit({ visibility: 'async' });
  written += Math.min(BATCH, plan.length - i);
  console.log(`  ${written}/${plan.length}`);
}
console.log('Done.');
