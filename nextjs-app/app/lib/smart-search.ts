import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type { LibraryData, LibraryItem } from './library-types';

/**
 * Smart search: Claude reads the library's catalog (titles, notes, filing, makers, links)
 * and picks the items that fit a search in spirit, with a reason for each. It reads text
 * only, not the pictures.
 */

const MODEL = 'claude-opus-5-5';
export const MAX_PICKS = 24;

export type SmartPick = { id: string; reason: string };

export class SmartSearchRefusedError extends Error {}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

export const isSmartSearchConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

const clip = (s: string | null | undefined, max: number) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

function host(url: string | null) {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function catalogLine(it: LibraryItem, names: Map<string, string>) {
  const parts = [
    `id: ${it.id}`,
    `title: ${clip(it.title, 120)}`,
    it.typeId && names.get(it.typeId) && `type: ${names.get(it.typeId)}`,
    it.collectionIds.length > 0 && `collections: ${it.collectionIds.map((id) => names.get(id)).filter(Boolean).join(', ')}`,
    `kind: ${it.kind}`,
    (it.creator?.name || it.creator?.handle) && `by: ${[it.creator?.name, it.creator?.handle].filter(Boolean).join(' ')}`,
    host(it.url) && `site: ${host(it.url)}`,
    it.dateAdded && `added: ${it.dateAdded.slice(0, 10)}`,
    it.caption && `caption: ${clip(it.caption, 240)}`,
    it.claudeNote && `filing note: ${clip(it.claudeNote, 240)}`,
    it.noteText.length > 0 && `owner's notes: ${clip(it.noteText.join(' / '), 500)}`,
  ];
  return parts.filter(Boolean).join(' | ');
}

/** The whole library as one cached block, so repeat searches read it from the cache. */
function system(data: LibraryData) {
  const names = new Map<string, string>();
  data.types.forEach((t) => names.set(t.id, t.name));
  data.collections.forEach((c) => names.set(c.id, c.kind === 'project' ? `${c.name} (project)` : c.name));
  return `You search a private design-inspiration library for its owner, a product designer. Their plain search found too little, so they want you to use context: what the words mean, related ideas, synonyms, the kind of design they are probably after.

Each line below is one item. You only see text: titles, the Type and collections it is filed under, who made it, where it came from, its caption, the note written when it was filed, and the owner's own notes. You can't see the images, so lean on the filing note and the owner's notes for what an item looks like.

Pick the items that genuinely fit the search, best first, up to ${MAX_PICKS}. Fewer is better than padding: an empty list is a fine answer when nothing fits. For each, write one short reason (under 16 words) saying what about it fits, in plain words, without repeating the title. Only use ids from the catalog.

## Catalog

${data.items.map((it) => catalogLine(it, names)).join('\n')}`;
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['picks'],
  properties: {
    picks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'reason'],
        properties: { id: { type: 'string' }, reason: { type: 'string' } },
      },
    },
  },
};

/**
 * `scope` limits picks to these ids (the filters on screen); null means the whole library.
 * `exclude` are ids the plain search already shows. `brief` is what the search is for, when
 * it's part of a Research brief rather than the search field.
 */
export async function smartSearch(
  query: string,
  data: LibraryData,
  scope: Set<string> | null,
  exclude: Set<string>,
  brief?: string,
): Promise<SmartPick[]> {
  const lines = [`Search: ${query}`];
  if (brief) lines.push(`This one is research for a design brief, with no plain search before it, so obvious matches count too. The search is a set of keywords; an item needn't match them all.\n\n${brief}`);
  if (scope) lines.push(`Only pick from these ids (the owner's filters): ${[...scope].join(', ')}`);
  if (exclude.size) lines.push(`Already shown, so leave these out: ${[...exclude].join(', ')}`);

  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    // On a safety decline, re-run on Anthropic's recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: system(data), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: lines.join('\n\n') }],
  });

  if (response.stop_reason === 'refusal') throw new SmartSearchRefusedError('Claude declined this search');
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text;
  if (!text) throw new Error('No results returned');
  const out = JSON.parse(text) as { picks: { id: string; reason: string }[] };

  const known = new Set(data.items.map((it) => it.id));
  const seen = new Set<string>();
  return out.picks
    .filter((p) => known.has(p.id) && (!scope || scope.has(p.id)) && !exclude.has(p.id) && !seen.has(p.id) && seen.add(p.id))
    .slice(0, MAX_PICKS)
    .map((p) => ({ id: p.id, reason: p.reason.trim() }));
}
